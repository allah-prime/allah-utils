jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

import {
  CACHE_TTL_24H,
  buildRequestCacheKey,
  cachedRequest,
  clearRequestCache,
  cloneCacheValue,
  configureRequestCache,
  invalidateRequestCache,
  request
} from '../index';

const createMemoryStorage = (): Storage => {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? (map.get(key) as string) : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    }
  };
};

const flushMicrotasks = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
};

describe('multi-platform requestCache', () => {
  const originalWindow = (globalThis as any).window;
  const originalUni = (globalThis as any).uni;
  const originalWx = (globalThis as any).wx;
  const originalMy = (globalThis as any).my;
  const originalLocalStorage = (globalThis as any).localStorage;
  const originalSessionStorage = (globalThis as any).sessionStorage;
  const originalFetch = (globalThis as any).fetch;

  const restoreGlobals = () => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
    if (originalUni === undefined) {
      delete (globalThis as any).uni;
    } else {
      (globalThis as any).uni = originalUni;
    }
    if (originalWx === undefined) {
      delete (globalThis as any).wx;
    } else {
      (globalThis as any).wx = originalWx;
    }
    if (originalMy === undefined) {
      delete (globalThis as any).my;
    } else {
      (globalThis as any).my = originalMy;
    }
    if (originalLocalStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = originalLocalStorage;
    }
    if (originalSessionStorage === undefined) {
      delete (globalThis as any).sessionStorage;
    } else {
      (globalThis as any).sessionStorage = originalSessionStorage;
    }
    if (originalFetch === undefined) {
      delete (globalThis as any).fetch;
    } else {
      (globalThis as any).fetch = originalFetch;
    }
  };

  beforeEach(() => {
    jest.useRealTimers();
    configureRequestCache({
      scope: '',
      storage: undefined,
      storagePrefix: 'ah_req_cache:v1:',
      maxMemoryEntries: 200,
      maxPersistBytes: 512 * 1024,
      revalidateDelay: 50,
      cloneData: true
    });
    clearRequestCache();
  });

  afterEach(() => {
    clearRequestCache();
    configureRequestCache({
      scope: '',
      storage: undefined,
      storagePrefix: 'ah_req_cache:v1:',
      maxMemoryEntries: 200,
      maxPersistBytes: 512 * 1024,
      revalidateDelay: 1200,
      cloneData: true
    });
    restoreGlobals();
    jest.useRealTimers();
  });

  it('caches in L1 + Web localStorage/sessionStorage and evicts on cross-tab storage event', async () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const listeners: Record<string, Array<(e: any) => void>> = {};
    const mockWin = {
      localStorage: local,
      sessionStorage: session,
      addEventListener: (type: string, cb: (e: any) => void) => {
        listeners[type] = listeners[type] || [];
        listeners[type].push(cb);
      }
    };
    (globalThis as any).window = mockWin;
    (globalThis as any).localStorage = local;
    (globalThis as any).sessionStorage = session;

    let count = 0;
    const fetcher = jest.fn(async () => ({ count: (count += 1), items: ['a'] }));

    const r1 = await cachedRequest('dict:a', fetcher, {
      mode: 'default',
      storage: 'local',
      ttlMs: CACHE_TTL_24H
    });
    expect(r1.count).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(local.getItem('ah_req_cache:v1:dict:a')).toBeTruthy();

    // 命中 L1
    const r2 = await cachedRequest('dict:a', fetcher, {
      mode: 'default',
      storage: 'local',
      ttlMs: CACHE_TTL_24H
    });
    expect(r2.count).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 模拟跨标签页删除该 key
    local.removeItem('ah_req_cache:v1:dict:a');
    (listeners.storage || []).forEach(fn => fn({ key: 'ah_req_cache:v1:dict:a' }));

    const r3 = await cachedRequest('dict:a', fetcher, {
      mode: 'default',
      storage: 'local',
      ttlMs: CACHE_TTL_24H
    });
    expect(r3.count).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('gracefully falls back to L1 memory when localStorage getter throws SecurityError', async () => {
    const mockWin: Record<string, unknown> = {};
    Object.defineProperty(mockWin, 'localStorage', {
      get() {
        throw new Error('SecurityError');
      }
    });
    (globalThis as any).window = mockWin;
    delete (globalThis as any).localStorage;
    delete (globalThis as any).uni;
    delete (globalThis as any).wx;
    delete (globalThis as any).my;

    const fetcher = jest.fn(async () => ({ ok: true }));
    const a = await cachedRequest('sec:1', fetcher, { storage: 'local', ttlMs: 60_000 });
    const b = await cachedRequest('sec:1', fetcher, { storage: 'local', ttlMs: 60_000 });
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('supports Mini-Program uni/wx sync storage, falls back session to memory, and enforces maxPersistBytes', async () => {
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
    delete (globalThis as any).sessionStorage;

    const mpStore = new Map<string, string>();
    (globalThis as any).uni = {
      getStorageSync: (k: string) => mpStore.get(k) ?? '',
      setStorageSync: (k: string, v: string) => mpStore.set(k, v),
      removeStorageSync: (k: string) => mpStore.delete(k),
      getStorageInfoSync: () => ({ keys: Array.from(mpStore.keys()) })
    };

    configureRequestCache({ maxPersistBytes: 120 });

    const smallFetcher = jest.fn(async () => ({ ok: 1 }));
    await cachedRequest('mp:small', smallFetcher, { storage: 'local', ttlMs: 60_000 });
    expect(mpStore.has('ah_req_cache:v1:mp:small')).toBe(true);

    // 超大条目仅保留 L1 内存，不写入小程序 Storage
    const bigFetcher = jest.fn(async () => ({ text: 'x'.repeat(200) }));
    await cachedRequest('mp:big', bigFetcher, { storage: 'local', ttlMs: 60_000 });
    expect(mpStore.has('ah_req_cache:v1:mp:big')).toBe(false);
    await cachedRequest('mp:big', bigFetcher, { storage: 'local', ttlMs: 60_000 });
    expect(bigFetcher).toHaveBeenCalledTimes(1);

    // 小程序无 sessionStorage，自动降级为 L1 内存
    const sessionFetcher = jest.fn(async () => ({ s: true }));
    await cachedRequest('mp:sess', sessionFetcher, { storage: 'session', ttlMs: 60_000 });
    await cachedRequest('mp:sess', sessionFetcher, { storage: 'session', ttlMs: 60_000 });
    expect(sessionFetcher).toHaveBeenCalledTimes(1);

    // 按前缀失效同步清理小程序 Storage
    invalidateRequestCache('mp:');
    expect(mpStore.has('ah_req_cache:v1:mp:small')).toBe(false);
  });

  it('supports React Native async AsyncStorage-like adapter without Web Storage', async () => {
    // RN 通常存在 window polyfill 但无 localStorage
    (globalThis as any).window = {};
    delete (globalThis as any).localStorage;
    delete (globalThis as any).sessionStorage;
    delete (globalThis as any).uni;
    delete (globalThis as any).wx;

    const asyncMap = new Map<string, string>();
    const asyncAdapter = {
      getItem: jest.fn(async (k: string) => asyncMap.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        asyncMap.set(k, v);
      }),
      removeItem: jest.fn(async (k: string) => {
        asyncMap.delete(k);
      }),
      getAllKeys: jest.fn(async () => Array.from(asyncMap.keys()))
    };
    configureRequestCache({ storage: asyncAdapter, scope: 'rn-prod' });

    const fetcher = jest.fn(async () => ({ list: [1, 2, 3] }));
    const res1 = await cachedRequest('rn:users', fetcher, { storage: 'local', ttlMs: CACHE_TTL_24H });
    expect(res1).toEqual({ list: [1, 2, 3] });
    expect(asyncAdapter.setItem).toHaveBeenCalled();

    // 模拟冷启动：直接预写持久化存储后清空 L1（用新 scope 读取或重新测）
    asyncMap.set(
      'ah_req_cache:v1:rn-cold::rn:users',
      JSON.stringify({ value: { list: [9] }, createdAt: Date.now(), expiresAt: Date.now() + 60_000 })
    );
    const res2 = await cachedRequest('rn:users', fetcher, {
      storage: 'local',
      scope: 'rn-cold',
      ttlMs: CACHE_TTL_24H
    });
    expect(res2).toEqual({ list: [9] });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent in-flight requests, isolates scopes, and clones returned objects', async () => {
    let calls = 0;
    const fetcher = jest.fn(async () => {
      calls += 1;
      await Promise.resolve();
      return [{ id: calls }];
    });

    const [a, b] = await Promise.all([
      cachedRequest('dedup:key', fetcher, { mode: 'dedup' }),
      cachedRequest('dedup:key', fetcher, { mode: 'dedup' })
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a).toEqual([{ id: 1 }]);
    expect(b).toEqual([{ id: 1 }]);

    // 修改返回值不会污染缓存
    a.push({ id: 999 });
    expect(b).toEqual([{ id: 1 }]);

    // default 模式验证 cloneData 与 scope 隔离
    const envFetcher = jest.fn(async () => [{ v: 'x' }]);
    const prodRes = await cachedRequest('shared:dict', envFetcher, {
      scope: 'https://prod.example.com',
      storage: 'memory',
      ttlMs: 60_000
    });
    prodRes.push({ v: 'mutated' });
    const prodRes2 = await cachedRequest('shared:dict', envFetcher, {
      scope: 'https://prod.example.com',
      storage: 'memory',
      ttlMs: 60_000
    });
    expect(prodRes2).toEqual([{ v: 'x' }]);
    expect(envFetcher).toHaveBeenCalledTimes(1);

    await cachedRequest('shared:dict', envFetcher, {
      scope: 'https://dev.example.com',
      storage: 'memory',
      ttlMs: 60_000
    });
    expect(envFetcher).toHaveBeenCalledTimes(2);
    expect(cloneCacheValue(new Date('2026-01-01T00:00:00Z')).toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('supports SWR fresh, stale (silent delayed background refresh), and expired windows', async () => {
    jest.useFakeTimers();
    let seq = 0;
    const fetcher = jest.fn(async () => ({ version: (seq += 1) }));

    // 1. 冷启动 -> 前台请求
    const r1 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r1.version).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 2. 新鲜期内 -> 零请求
    jest.advanceTimersByTime(500);
    const r2 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r2.version).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 3. 过期但未超 maxAge -> 秒返旧值 + 延迟后台重验
    jest.advanceTimersByTime(1000);
    const r3 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r3.version).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(250);
    await flushMicrotasks();
    expect(fetcher).toHaveBeenCalledTimes(2);

    // 后台刷新后下次命中新值
    const r4 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r4.version).toBe(2);

    // 4. 后台失败静默忽略，不污染已有缓存
    fetcher.mockRejectedValueOnce(new Error('bg fail'));
    jest.advanceTimersByTime(1500);
    const r5 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r5.version).toBe(2);
    jest.advanceTimersByTime(250);
    await flushMicrotasks();
    expect(fetcher).toHaveBeenCalledTimes(3);

    const r6 = await cachedRequest('swr:users', fetcher, {
      mode: 'swr',
      storage: 'memory',
      staleTimeMs: 1000,
      ttlMs: 10_000,
      revalidateDelay: 200
    });
    expect(r6.version).toBe(2);
  });

  it('prevents stale in-flight responses from overwriting invalidated cache and supports request invalidateCache', async () => {
    let resolveStale: (val: string) => void = () => undefined;
    const stalePromise = new Promise<string>(resolve => {
      resolveStale = resolve;
    });

    const p1 = cachedRequest('race:k', () => stalePromise, {
      storage: 'memory',
      ttlMs: 60_000
    });
    await Promise.resolve();

    // 在途期间发生写操作触发失效
    invalidateRequestCache('race:');

    // 旧请求晚于失效返回，不能写入缓存
    resolveStale('stale');
    expect(await p1).toBe('stale');

    const freshRes = await cachedRequest('race:k', async () => 'fresh', {
      storage: 'memory',
      ttlMs: 60_000
    });
    expect(freshRes).toBe('fresh');

    // 验证 buildRequestCacheKey 按键排序确定性
    expect(buildRequestCacheKey('/a', { method: 'post', params: { b: 2, a: 1 } })).toBe(
      buildRequestCacheKey('/a', { method: 'POST', params: { a: 1, b: 2 } })
    );

    // 验证 request() 集成 invalidateCache
    let fetchCount = 0;
    (globalThis as any).fetch = jest.fn(async (url: string) => {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        url,
        text: async () => JSON.stringify({ code: 0, msg: 'ok', result: { n: fetchCount } })
      };
    });

    const get1 = await request('https://api.example.com/list', {
      reqEnv: 'fetch',
      method: 'get',
      cacheKey: 'api:list',
      cacheData: true,
      cacheStorage: 'memory',
      cacheControl: 60_000
    });
    expect(get1).toEqual({ n: 1 });

    await request('https://api.example.com/save', {
      reqEnv: 'fetch',
      method: 'post',
      manner: 'json',
      params: { name: 'x' },
      invalidateCache: 'api:list'
    });

    const get2 = await request('https://api.example.com/list', {
      reqEnv: 'fetch',
      method: 'get',
      cacheKey: 'api:list',
      cacheData: true,
      cacheStorage: 'memory',
      cacheControl: 60_000
    });
    expect(get2).toEqual({ n: 3 });
  });
});
