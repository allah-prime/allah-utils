/**
 * 跨端多级请求缓存引擎（Web PC / 移动端 H5 / UniApp / 微信·支付宝·抖音·百度小程序 / React Native / Node）
 *
 * - L1：LRU 内存缓存（Map）
 * - L2：平台持久化存储（Web localStorage/sessionStorage、uni / wx / tt / swan / my、或自定义异步/同步适配器如 AsyncStorage / MMKV）
 * - 并发去重（in-flight dedup）
 * - SWR（Stale-While-Revalidate）后台延迟静默重验
 * - 单调失效版本号防在途竞态覆盖
 * - Web 跨标签页 storage 事件同步失效
 */

export const CACHE_TTL_1M = 60 * 1000;
export const CACHE_TTL_5M = 5 * 60 * 1000;
export const CACHE_TTL_10M = 10 * 60 * 1000;
export const CACHE_TTL_1H = 60 * 60 * 1000;
export const CACHE_TTL_24H = 24 * 60 * 60 * 1000;

export type IRequestCacheMode = 'default' | 'swr' | 'dedup' | 'network-only';
export type IRequestCacheStorage = 'local' | 'session' | 'memory';

export interface IRequestCacheStorageAdapter {
  getItem: (key: string) => string | null | undefined | Promise<string | null | undefined>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
  getAllKeys?: () => string[] | Promise<string[]>;
}

export interface IRequestCacheGlobalConfig {
  /** 隔离维度（如环境域名、租户、用户），避免同源多环境/多账号串缓存 */
  scope?: string | (() => string);
  /** 自定义持久化 L2 适配器（如 React Native AsyncStorage / MMKV） */
  storage?: IRequestCacheStorageAdapter;
  /** L2 存储键前缀，默认 'ah_req_cache:v1:' */
  storagePrefix?: string;
  /** L1 内存 LRU 最大条目数，默认 200 */
  maxMemoryEntries?: number;
  /** L2 单条最大字符长度，默认 512KB（保护小程序 1MB 单键限制与 Web 5MB 配额） */
  maxPersistBytes?: number;
  /** SWR 后台静默重验默认延迟（ms），默认 1200ms，避开首屏并发高峰 */
  revalidateDelay?: number;
  /** 是否在读写 L1 时做深拷贝隔离引用，默认 true */
  cloneData?: boolean;
}

export interface ICachedRequestOptions {
  mode?: IRequestCacheMode;
  ttlMs?: number;
  staleTimeMs?: number;
  storage?: IRequestCacheStorage;
  scope?: string;
  forceRefresh?: boolean;
  revalidateDelay?: number;
  cloneData?: boolean;
}

export interface ICachedFetcherContext {
  background: boolean;
}

interface ICacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
}

interface IInvalidationRecord {
  internalPrefix: string | null;
  seq: number;
}

const DEFAULT_STORAGE_PREFIX = 'ah_req_cache:v1:';
const DEFAULT_MAX_MEMORY_ENTRIES = 200;
const DEFAULT_MAX_PERSIST_BYTES = 512 * 1024;
const DEFAULT_REVALIDATE_DELAY = 1200;
const DEFAULT_TTL_MS = 30_000;
const MAX_INVALIDATION_LOG = 200;

let globalConfig: Required<
  Pick<
    IRequestCacheGlobalConfig,
    'storagePrefix' | 'maxMemoryEntries' | 'maxPersistBytes' | 'revalidateDelay' | 'cloneData'
  >
> &
  Pick<IRequestCacheGlobalConfig, 'scope' | 'storage'> = {
    storagePrefix: DEFAULT_STORAGE_PREFIX,
    maxMemoryEntries: DEFAULT_MAX_MEMORY_ENTRIES,
    maxPersistBytes: DEFAULT_MAX_PERSIST_BYTES,
    revalidateDelay: DEFAULT_REVALIDATE_DELAY,
    cloneData: true
  };

const memoryStore = new Map<string, ICacheEntry<unknown>>();
const inflightStore = new Map<string, Promise<unknown>>();
const backgroundInflightStore = new Map<string, Promise<unknown>>();
const revalidateTimers = new Map<string, ReturnType<typeof setTimeout>>();

let mutationSeq = 0;
let lastClearAllSeq = 0;
const invalidationLog: IInvalidationRecord[] = [];
let storageListenerAttached = false;

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * 纯 ES2020 深拷贝（兼容旧版微信小程序 JSCore / RN Hermes，不依赖 structuredClone）。
 */
export const cloneCacheValue = <T>(value: T, seen = new WeakMap<object, unknown>()): T => {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (seen.has(value as unknown as object)) {
    return seen.get(value as unknown as object) as T;
  }
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    seen.set(value as unknown as object, out);
    for (let i = 0; i < value.length; i += 1) {
      out[i] = cloneCacheValue(value[i], seen);
    }
    return out as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    seen.set(value as unknown as object, out);
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      out[k] = cloneCacheValue(value[k], seen);
    }
    return out as unknown as T;
  }
  return value;
};

const stableSerialize = (value: unknown, seen = new WeakSet<object>()): string => {
  if (value === undefined) {
    return 'undefined';
  }
  if (value === null || typeof value !== 'object') {
    try {
      return JSON.stringify(value) ?? String(value);
    } catch {
      return String(value);
    }
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (seen.has(value)) {
    return '"[Circular]"';
  }
  seen.add(value);
  if (Array.isArray(value)) {
    const parts = value.map(item => stableSerialize(item, seen));
    seen.delete(value);
    return `[${parts.join(',')}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value).sort();
    const parts: string[] = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const v = value[k];
      if (v === undefined) {
        continue;
      }
      parts.push(`${JSON.stringify(k)}:${stableSerialize(v, seen)}`);
    }
    seen.delete(value);
    return `{${parts.join(',')}}`;
  }
  seen.delete(value);
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

/**
 * 构建确定性的默认请求缓存键。
 */
export const buildRequestCacheKey = (
  url: string,
  option: { method?: string; params?: unknown; data?: unknown } = {}
): string => {
  const method = (option.method || 'post').toString().toUpperCase();
  const payload = option.params ?? option.data ?? '';
  return `${method}:${url}:${stableSerialize(payload)}`;
};

const resolveScope = (overrideScope?: string): string => {
  if (overrideScope !== undefined) {
    return overrideScope || '';
  }
  if (typeof globalConfig.scope === 'function') {
    try {
      return globalConfig.scope() || '';
    } catch {
      return '';
    }
  }
  return globalConfig.scope || '';
};

const toInternalKey = (logicalKey: string, overrideScope?: string): string => {
  const scope = resolveScope(overrideScope);
  return scope ? `${scope}::${logicalKey}` : logicalKey;
};

const toStorageKey = (internalKey: string): string => `${globalConfig.storagePrefix}${internalKey}`;

const recordInvalidation = (internalPrefix: string | null): void => {
  mutationSeq += 1;
  if (internalPrefix === null) {
    lastClearAllSeq = mutationSeq;
    invalidationLog.length = 0;
    return;
  }
  invalidationLog.push({ internalPrefix, seq: mutationSeq });
  if (invalidationLog.length > MAX_INVALIDATION_LOG) {
    invalidationLog.splice(0, invalidationLog.length - MAX_INVALIDATION_LOG);
  }
};

const wasInvalidatedSince = (internalKey: string, startSeq: number): boolean => {
  if (lastClearAllSeq > startSeq) {
    return true;
  }
  for (let i = invalidationLog.length - 1; i >= 0; i -= 1) {
    const item = invalidationLog[i];
    if (item.seq <= startSeq) {
      break;
    }
    if (item.internalPrefix === null || internalKey.startsWith(item.internalPrefix)) {
      return true;
    }
  }
  return false;
};

const cancelRevalidateTimer = (internalKey: string): void => {
  const timer = revalidateTimers.get(internalKey);
  if (timer !== undefined) {
    clearTimeout(timer);
    revalidateTimers.delete(internalKey);
  }
};

const setMemoryEntry = <T>(internalKey: string, entry: ICacheEntry<T>): void => {
  if (memoryStore.has(internalKey)) {
    memoryStore.delete(internalKey);
  }
  memoryStore.set(internalKey, entry);
  const max = Math.max(1, globalConfig.maxMemoryEntries);
  while (memoryStore.size > max) {
    const oldestKey = memoryStore.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    memoryStore.delete(oldestKey);
  }
};

const getMemoryEntry = <T>(internalKey: string, now: number): ICacheEntry<T> | undefined => {
  const entry = memoryStore.get(internalKey) as ICacheEntry<T> | undefined;
  if (!entry) {
    return undefined;
  }
  if (now >= entry.expiresAt) {
    memoryStore.delete(internalKey);
    return undefined;
  }
  // 刷新 LRU 顺序
  memoryStore.delete(internalKey);
  memoryStore.set(internalKey, entry);
  return entry;
};

const createWebStorageAdapter = (storage: Storage): IRequestCacheStorageAdapter => ({
  getItem: key => storage.getItem(key),
  setItem: (key, value) => {
    storage.setItem(key, value);
  },
  removeItem: key => {
    storage.removeItem(key);
  },
  getAllKeys: () => {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k !== null) {
        keys.push(k);
      }
    }
    return keys;
  }
});

const tryGetWebStorage = (kind: 'localStorage' | 'sessionStorage'): IRequestCacheStorageAdapter | undefined => {
  try {
    const g = globalThis as any;
    const candidate = (g.window && g.window[kind]) || g[kind];
    if (
      candidate &&
      typeof candidate.getItem === 'function' &&
      typeof candidate.setItem === 'function' &&
      typeof candidate.removeItem === 'function'
    ) {
      return createWebStorageAdapter(candidate as Storage);
    }
  } catch {
    // 严格模式 WebView / 隐私模式可能访问 getter 即抛 SecurityError
  }
  return undefined;
};

const createSyncMiniProgramAdapter = (mp: any): IRequestCacheStorageAdapter => ({
  getItem: key => {
    const val = mp.getStorageSync(key);
    return val === '' || val === undefined || val === null ? null : String(val);
  },
  setItem: (key, value) => {
    mp.setStorageSync(key, value);
  },
  removeItem: key => {
    mp.removeStorageSync(key);
  },
  getAllKeys: () => {
    try {
      const info = typeof mp.getStorageInfoSync === 'function' ? mp.getStorageInfoSync() : undefined;
      return Array.isArray(info?.keys) ? info.keys : [];
    } catch {
      return [];
    }
  }
});

const createAlipayMiniProgramAdapter = (myObj: any): IRequestCacheStorageAdapter => ({
  getItem: key => {
    const res = myObj.getStorageSync({ key });
    const val = res && typeof res === 'object' && 'data' in res ? res.data : res;
    return val === '' || val === undefined || val === null ? null : String(val);
  },
  setItem: (key, value) => {
    myObj.setStorageSync({ key, data: value });
  },
  removeItem: key => {
    myObj.removeStorageSync({ key });
  },
  getAllKeys: () => {
    try {
      const info = typeof myObj.getStorageInfoSync === 'function' ? myObj.getStorageInfoSync() : undefined;
      return Array.isArray(info?.keys) ? info.keys : [];
    } catch {
      return [];
    }
  }
});

const resolvePlatformStorage = (storageType: IRequestCacheStorage): IRequestCacheStorageAdapter | undefined => {
  if (storageType === 'memory') {
    return undefined;
  }
  if (storageType === 'session') {
    return tryGetWebStorage('sessionStorage');
  }
  // 'local'
  if (globalConfig.storage) {
    return globalConfig.storage;
  }
  const webLocal = tryGetWebStorage('localStorage');
  if (webLocal) {
    return webLocal;
  }
  try {
    const g = globalThis as any;
    const syncCandidates = [g.uni, g.wx, g.tt, g.swan];
    for (let i = 0; i < syncCandidates.length; i += 1) {
      const mp = syncCandidates[i];
      if (
        mp &&
        typeof mp.getStorageSync === 'function' &&
        typeof mp.setStorageSync === 'function' &&
        typeof mp.removeStorageSync === 'function'
      ) {
        return createSyncMiniProgramAdapter(mp);
      }
    }
    const myObj = g.my;
    if (
      myObj &&
      typeof myObj.getStorageSync === 'function' &&
      typeof myObj.setStorageSync === 'function' &&
      typeof myObj.removeStorageSync === 'function'
    ) {
      return createAlipayMiniProgramAdapter(myObj);
    }
  } catch {
    // 忽略平台探测异常
  }
  return undefined;
};

const parsePersistedEntry = <T>(raw: string, now: number): { entry?: ICacheEntry<T>; expired: boolean } => {
  try {
    const parsed = JSON.parse(raw) as any;
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.expiresAt === 'number' &&
      'value' in parsed
    ) {
      if (now < parsed.expiresAt) {
        return {
          entry: {
            value: parsed.value as T,
            createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : 0,
            expiresAt: parsed.expiresAt
          },
          expired: false
        };
      }
      return { expired: true };
    }
    // 兼容旧版 sessionStorage 格式：{ data, expires }
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.expires === 'number' &&
      'data' in parsed
    ) {
      if (now < parsed.expires) {
        return {
          entry: {
            value: parsed.data as T,
            createdAt: 0,
            expiresAt: parsed.expires
          },
          expired: false
        };
      }
      return { expired: true };
    }
    return { expired: true };
  } catch {
    return { expired: true };
  }
};

const readPersistedEntry = async <T>(
  storageType: IRequestCacheStorage,
  internalKey: string,
  now: number
): Promise<ICacheEntry<T> | undefined> => {
  const adapter = resolvePlatformStorage(storageType);
  if (!adapter) {
    return undefined;
  }
  const storageKey = toStorageKey(internalKey);
  try {
    const raw = await adapter.getItem(storageKey);
    if (!raw || typeof raw !== 'string') {
      return undefined;
    }
    const { entry, expired } = parsePersistedEntry<T>(raw, now);
    if (expired) {
      Promise.resolve(adapter.removeItem(storageKey)).catch(() => undefined);
      return undefined;
    }
    return entry;
  } catch {
    return undefined;
  }
};

const writePersistedEntry = <T>(
  storageType: IRequestCacheStorage,
  internalKey: string,
  entry: ICacheEntry<T>
): void => {
  const adapter = resolvePlatformStorage(storageType);
  if (!adapter) {
    return;
  }
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > globalConfig.maxPersistBytes) {
      return;
    }
    Promise.resolve(adapter.setItem(toStorageKey(internalKey), serialized)).catch(() => undefined);
  } catch {
    // 忽略配额已满、循环引用或隐私模式异常
  }
};

const attachWebStorageListener = (): void => {
  if (storageListenerAttached) {
    return;
  }
  try {
    const g = globalThis as any;
    const win = g.window;
    if (!win || typeof win.addEventListener !== 'function') {
      return;
    }
    win.addEventListener('storage', (event: any) => {
      if (!event) {
        return;
      }
      if (event.key === null) {
        recordInvalidation(null);
        memoryStore.clear();
        revalidateTimers.forEach(timer => clearTimeout(timer));
        revalidateTimers.clear();
        return;
      }
      const prefix = globalConfig.storagePrefix;
      if (typeof event.key === 'string' && event.key.startsWith(prefix)) {
        const internalKey = event.key.slice(prefix.length);
        recordInvalidation(internalKey);
        cancelRevalidateTimer(internalKey);
        memoryStore.delete(internalKey);
      }
    });
    storageListenerAttached = true;
  } catch {
    // 忽略非浏览器环境异常
  }
};

const scheduleRevalidation = <T>(
  internalKey: string,
  storageType: IRequestCacheStorage,
  ttlMs: number,
  delayMs: number,
  fetcher: (ctx: ICachedFetcherContext) => Promise<T>
): void => {
  if (
    revalidateTimers.has(internalKey) ||
    backgroundInflightStore.has(internalKey) ||
    inflightStore.has(internalKey)
  ) {
    return;
  }
  const timer = setTimeout(() => {
    revalidateTimers.delete(internalKey);
    if (backgroundInflightStore.has(internalKey) || inflightStore.has(internalKey)) {
      return;
    }
    const startSeq = mutationSeq;
    const bgPromise = Promise.resolve()
      .then(() => fetcher({ background: true }))
      .then(value => {
        if (!wasInvalidatedSince(internalKey, startSeq)) {
          const entry: ICacheEntry<T> = {
            value,
            createdAt: Date.now(),
            expiresAt: Date.now() + ttlMs
          };
          setMemoryEntry(internalKey, entry);
          writePersistedEntry(storageType, internalKey, entry);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        backgroundInflightStore.delete(internalKey);
      });
    backgroundInflightStore.set(internalKey, bgPromise);
  }, Math.max(0, delayMs));
  // Node / Jest 环境下避免后台重验定时器阻塞进程退出
  (timer as any)?.unref?.();
  revalidateTimers.set(internalKey, timer);
};

const removeFromAdapterByPrefix = (
  adapter: IRequestCacheStorageAdapter | undefined,
  storagePrefix: string,
  exactStorageKey?: string
): void => {
  if (!adapter) {
    return;
  }
  const safeRemove = (key: string) => {
    try {
      const result = adapter.removeItem(key);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => undefined);
      }
    } catch {
      // ignore
    }
  };
  if (exactStorageKey) {
    safeRemove(exactStorageKey);
  }
  if (typeof adapter.getAllKeys !== 'function') {
    return;
  }
  const removeMatching = (keys: unknown) => {
    if (!Array.isArray(keys)) {
      return;
    }
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (typeof key === 'string' && key.startsWith(storagePrefix)) {
        safeRemove(key);
      }
    }
  };
  try {
    const keysOrPromise = adapter.getAllKeys();
    if (Array.isArray(keysOrPromise)) {
      // Web / 小程序同步适配器立即清理，避免紧随其后的读取命中残留项
      removeMatching(keysOrPromise);
    } else if (keysOrPromise && typeof (keysOrPromise as Promise<string[]>).then === 'function') {
      (keysOrPromise as Promise<string[]>).then(removeMatching).catch(() => undefined);
    }
  } catch {
    // ignore
  }
};

/**
 * 配置全局请求缓存参数（如环境 scope、RN 自定义 AsyncStorage 适配器、容量上限等）。
 */
export const configureRequestCache = (config: IRequestCacheGlobalConfig): void => {
  globalConfig = {
    ...globalConfig,
    ...config
  };
};

/**
 * 获取当前全局请求缓存配置快照。
 */
export const getRequestCacheConfig = (): Readonly<IRequestCacheGlobalConfig> => ({ ...globalConfig });

/**
 * 执行带多级缓存、并发去重与 SWR 的异步请求。
 */
export const cachedRequest = async <T>(
  logicalKey: string,
  fetcher: (ctx: ICachedFetcherContext) => Promise<T>,
  options?: number | ICachedRequestOptions
): Promise<T> => {
  attachWebStorageListener();

  const opts: ICachedRequestOptions =
    typeof options === 'number' ? { ttlMs: options } : options || {};
  const mode: IRequestCacheMode = opts.mode || 'default';
  if (mode === 'network-only') {
    return fetcher({ background: false });
  }

  const shouldClone = opts.cloneData ?? globalConfig.cloneData;
  const output = (value: T): T => (shouldClone ? cloneCacheValue(value) : value);
  const internalKey = toInternalKey(logicalKey, opts.scope);

  if (mode === 'dedup') {
    const existing = inflightStore.get(internalKey) as Promise<T> | undefined;
    if (existing) {
      return existing.then(output);
    }
    const promise = Promise.resolve()
      .then(() => fetcher({ background: false }))
      .finally(() => {
        if (inflightStore.get(internalKey) === promise) {
          inflightStore.delete(internalKey);
        }
      });
    inflightStore.set(internalKey, promise);
    return promise.then(output);
  }

  const storageType: IRequestCacheStorage = opts.storage || (mode === 'swr' ? 'local' : 'session');
  const ttlMs = opts.ttlMs ?? (mode === 'swr' ? CACHE_TTL_24H : DEFAULT_TTL_MS);
  const rawStaleTime = opts.staleTimeMs ?? (mode === 'swr' ? CACHE_TTL_5M : ttlMs);
  const staleTimeMs = Math.min(Math.max(0, rawStaleTime), Math.max(0, ttlMs));
  const revalidateDelay = opts.revalidateDelay ?? globalConfig.revalidateDelay;
  const now = Date.now();

  if (!opts.forceRefresh) {
    let entry = getMemoryEntry<T>(internalKey, now);
    if (!entry && storageType !== 'memory') {
      entry = await readPersistedEntry<T>(storageType, internalKey, now);
      if (entry) {
        setMemoryEntry(internalKey, entry);
      }
    }
    if (entry && now < entry.expiresAt) {
      if (mode === 'swr') {
        const age = entry.createdAt > 0 ? now - entry.createdAt : Number.POSITIVE_INFINITY;
        if (age >= staleTimeMs) {
          scheduleRevalidation(internalKey, storageType, ttlMs, revalidateDelay, fetcher);
        }
      }
      return output(entry.value);
    }
  }

  const existingInflight = inflightStore.get(internalKey) as Promise<T> | undefined;
  if (existingInflight && !opts.forceRefresh) {
    return existingInflight.then(output);
  }

  const startSeq = mutationSeq;
  const promise = Promise.resolve()
    .then(() => fetcher({ background: false }))
    .then(value => {
      if (!wasInvalidatedSince(internalKey, startSeq)) {
        const entry: ICacheEntry<T> = {
          value,
          createdAt: Date.now(),
          expiresAt: Date.now() + ttlMs
        };
        setMemoryEntry(internalKey, entry);
        writePersistedEntry(storageType, internalKey, entry);
      }
      return value;
    })
    .finally(() => {
      if (inflightStore.get(internalKey) === promise) {
        inflightStore.delete(internalKey);
      }
    });

  inflightStore.set(internalKey, promise);
  return promise.then(output);
};

/**
 * 清空全部请求缓存（内存 + 在途表 + SWR 定时器 + 当前前缀下 L2 存储）。
 */
export const clearRequestCache = (): void => {
  recordInvalidation(null);
  memoryStore.clear();
  inflightStore.clear();
  backgroundInflightStore.clear();
  revalidateTimers.forEach(timer => clearTimeout(timer));
  revalidateTimers.clear();

  const prefix = globalConfig.storagePrefix;
  removeFromAdapterByPrefix(resolvePlatformStorage('local'), prefix);
  removeFromAdapterByPrefix(resolvePlatformStorage('session'), prefix);
};

/**
 * 按前缀或完整键失效请求缓存；不传参则等价于 clearRequestCache()。
 */
export const invalidateRequestCache = (prefixOrKey?: string, scopeOverride?: string): void => {
  if (!prefixOrKey) {
    clearRequestCache();
    return;
  }
  const internalPrefix = toInternalKey(prefixOrKey, scopeOverride);
  recordInvalidation(internalPrefix);

  for (const key of Array.from(memoryStore.keys())) {
    if (key.startsWith(internalPrefix)) {
      memoryStore.delete(key);
    }
  }
  for (const key of Array.from(inflightStore.keys())) {
    if (key.startsWith(internalPrefix)) {
      inflightStore.delete(key);
    }
  }
  for (const key of Array.from(backgroundInflightStore.keys())) {
    if (key.startsWith(internalPrefix)) {
      backgroundInflightStore.delete(key);
    }
  }
  for (const key of Array.from(revalidateTimers.keys())) {
    if (key.startsWith(internalPrefix)) {
      cancelRevalidateTimer(key);
    }
  }

  const storagePrefix = `${globalConfig.storagePrefix}${internalPrefix}`;
  removeFromAdapterByPrefix(resolvePlatformStorage('local'), storagePrefix, storagePrefix);
  removeFromAdapterByPrefix(resolvePlatformStorage('session'), storagePrefix, storagePrefix);
};
