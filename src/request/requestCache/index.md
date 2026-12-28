---
title: 跨端请求缓存
description: 跨端多级请求缓存引擎（Web / H5 / UniApp / 小程序 / React Native / Node），支持 SWR、并发去重与环境隔离
group:
  title: Request
---

# 跨端请求缓存（requestCache）

## 业务场景与意图

提供零外部依赖、全平台兼容的多级请求缓存能力，避免业务项目自行实现不可复用的缓存代码：

- **L1 内存 LRU 缓存**：基于 `Map` 实现，默认上限 200 条，读写默认做纯 ES2020 深拷贝（不依赖 `structuredClone`），防止调用方 `.sort()` / `.push()` 污染缓存。
- **L2 平台持久化存储**：自动适配浏览器 `localStorage` / `sessionStorage`、UniApp `uni`、微信/抖音/百度/支付宝小程序，以及 React Native 自定义异步/同步适配器（`AsyncStorage` / `MMKV`）。
- **并发去重（In-Flight Dedup）**：同一时刻多处并发请求同一 key 只发 1 次网络请求，共享同一个 Promise；失败结果不写入缓存。
- **SWR（Stale-While-Revalidate）**：新鲜期内零请求；过期但未超 `ttlMs` 时**立即返回旧缓存**，并延迟（默认 `1200ms`）在后台静默重验，避开首屏并发高峰且失败不弹全局错误。
- **防竞态与多端同步**：内置单调失效版本号，阻止在途旧请求晚于 `invalidateRequestCache` 返回时覆盖缓存；Web 端监听 `storage` 事件自动同步多标签页失效。

## 平台兼容性

| 运行平台 | `storage: 'local'` | `storage: 'session'` | 跨 Tab 同步 | 兜底策略 |
| --- | --- | --- | --- | --- |
| Web PC / 移动端 H5 | `localStorage` | `sessionStorage` | `window` `storage` 事件 | 隐私模式/`SecurityError` 自动降级 L1 内存 |
| UniApp（App / H5 / 小程序） | `uni.getStorageSync` 等 | 自动降级 L1 内存 | — | 超 `maxPersistBytes`（默认 512 KB）仅留 L1 内存 |
| 微信 / 抖音 / 百度小程序 | `wx` / `tt` / `swan` `*StorageSync` | 自动降级 L1 内存 | — | 超 512 KB 仅留 L1 内存（防 1 MB 单键限制） |
| 支付宝小程序 | `my.getStorageSync({ key })` 等 | 自动降级 L1 内存 | — | 超 512 KB 仅留 L1 内存 |
| React Native | 需通过 `configureRequestCache({ storage })` 接入 `AsyncStorage` / `MMKV` | 自动降级 L1 内存 | — | 未配置适配器时优雅降级 L1 内存 |
| Node / SSR | 内存或自定义适配器 | 自动降级 L1 内存 | — | 后台定时器自动 `unref()`，不阻塞进程退出 |

## 全局配置与登出清理

在应用启动入口配置环境/租户隔离作用域（避免同源切换 `dev` / `prod` 串缓存）：

```typescript
import { configureRequestCache, clearRequestCache } from '@allahjs/utils';

// Web / H5 示例：按后端地址隔离
configureRequestCache({
  scope: () => currentApiBaseUrl,
  maxMemoryEntries: 200,
  maxPersistBytes: 512 * 1024,
  revalidateDelay: 1200,
  cloneData: true
});

// React Native 示例：接入 AsyncStorage（也兼容同步 MMKV 适配器）
import AsyncStorage from '@react-native-async-storage/async-storage';

configureRequestCache({
  storage: AsyncStorage,
  scope: () => currentApiBaseUrl
});

// 登出或切换账号时清理全部缓存
clearRequestCache();
```

## 声明式用法（推荐，配合 `request`）

通过 `IRequestOption` 直接开启分层缓存与写后自动失效：

```typescript
import {
  request,
  CACHE_TTL_1M,
  CACHE_TTL_5M,
  CACHE_TTL_1H,
  CACHE_TTL_24H
} from '@allahjs/utils';

// 1. 静态字典：1h 新鲜 / 24h 持久化 SWR
const categories = await request('/sys/localWorkItem/categories', {
  method: 'get',
  cacheKey: 'issue:localCategories',
  cacheMode: 'swr',
  cacheStorage: 'local',
  cacheStaleTime: CACHE_TTL_1H,
  cacheControl: CACHE_TTL_24H
});

// 2. 低频可变主数据：5m 新鲜 / 24h 持久化 SWR + 写后自动失效
const users = await request('/sys/issueList/userList', {
  cacheKey: 'issue:userList:true',
  cacheMode: 'swr',
  cacheStorage: 'local',
  cacheStaleTime: CACHE_TTL_5M,
  cacheControl: CACHE_TTL_24H
});

await request('/dingding/user/insertOrUpdate', {
  method: 'post',
  manner: 'json',
  params: userPayload,
  invalidateCache: 'issue:userList:' // 支持 string 或 string[]
});

// 3. 大体积列表（如 1000+ 条标签）：仅内存 SWR，避免撑爆 localStorage / 小程序存储
const labels = await request('/sys/lwAgile/labels', {
  method: 'get',
  cacheKey: 'agile:labels',
  cacheMode: 'swr',
  cacheStorage: 'memory',
  cacheStaleTime: CACHE_TTL_5M,
  cacheControl: CACHE_TTL_24H
});

// 4. 短周期动态汇总：1m 内存缓存
const releases = await request('/sys/lwAgile/releases', {
  method: 'get',
  cacheKey: 'agile:releases:ALL',
  cacheData: true,
  cacheStorage: 'memory',
  cacheControl: CACHE_TTL_1M
});

// 5. 仅并发去重（不读写缓存）
const detail = await request('/sys/issue/info', {
  params: { id: 1 },
  cacheMode: 'dedup'
});
```

## 独立函数用法（非 `request` 异步调用）

```typescript
import {
  cachedRequest,
  invalidateRequestCache,
  CACHE_TTL_5M,
  CACHE_TTL_24H
} from '@allahjs/utils';

const data = await cachedRequest(
  'dict:regions',
  async ({ background }) => fetchRegions({ silent: background }),
  {
    mode: 'swr',
    storage: 'local',
    staleTimeMs: CACHE_TTL_5M,
    ttlMs: CACHE_TTL_24H
  }
);

// 按前缀失效（对 Web/小程序同步存储立即生效；对 RN AsyncStorage 异步清理）
invalidateRequestCache('dict:regions');
```

## API 参考

### 常量

| 常量 | 值 | 说明 |
| --- | --- | --- |
| `CACHE_TTL_1M` | `60_000` | 1 分钟 |
| `CACHE_TTL_5M` | `300_000` | 5 分钟 |
| `CACHE_TTL_10M` | `600_000` | 10 分钟 |
| `CACHE_TTL_1H` | `3_600_000` | 1 小时 |
| `CACHE_TTL_24H` | `86_400_000` | 24 小时 |

### 函数

| 函数 | 说明 |
| --- | --- |
| `configureRequestCache(config)` | 设置全局 `scope`、自定义 `storage` 适配器、`storagePrefix`、`maxMemoryEntries`、`maxPersistBytes`、`revalidateDelay`、`cloneData` |
| `getRequestCacheConfig()` | 返回当前全局缓存配置快照 |
| `cachedRequest(key, fetcher, options?)` | 执行带 L1/L2 缓存、并发去重与 SWR 的异步请求 |
| `invalidateRequestCache(prefixOrKey?, scopeOverride?)` | 按前缀或完整键失效内存、在途表、SWR 定时器及 L2 存储；不传则清空全部 |
| `clearRequestCache()` | 清空当前前缀下的全部内存与 L2 缓存 |
| `buildRequestCacheKey(url, option?)` | 按 `method + url + 键排序后的 params/data` 生成确定性缓存键 |
| `cloneCacheValue(value)` | 纯 ES2020 深拷贝（支持数组、普通对象、`Date` 与循环引用） |

### 缓存策略（`mode` / `cacheMode`）

| 值 | 行为 |
| --- | --- |
| `'default'` | 命中且未超 `ttlMs` 直接返回；未命中时并发去重并回写 L1/L2 |
| `'swr'` | 命中且未超 `staleTimeMs` 零请求；超 `staleTimeMs` 未超 `ttlMs` 时立即返回旧值并延迟后台静默重验 |
| `'dedup'` | 仅合并同一时刻的并发在途请求，不读写 L1/L2 缓存 |
| `'network-only'` | 完全跳过缓存与去重，直发网络请求 |
