---
title: 请求类型定义
description: 请求模块相关的类型定义
group:
  title: Request
---

# 请求类型定义

## 请求类型定义

### 业务场景与意图
定义请求模块通用的接口和类型（`IRequestOption`、`ISseConfig`、`ICacheData` 等）。

### 新增缓存相关选项（`IRequestOption`）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `cacheMode` | `'default' \| 'swr' \| 'dedup' \| 'network-only'` | 缓存策略模式；默认开启 `cacheData` 时按 `'default'` 处理 |
| `cacheStorage` | `'local' \| 'session' \| 'memory'` | 缓存介质；`swr` 模式默认 `'local'`，其余默认 `'session'`（无 `sessionStorage` 环境自动降级为内存） |
| `cacheStaleTime` | `number` | SWR 模式下的数据新鲜时长（ms），超过后先返旧值并在后台静默重验 |
| `cacheControl` | `number` | 缓存最大有效期（ms）；`swr` 模式默认 24h，其余默认 30s |
| `cacheScope` | `string` | 单次请求的缓存隔离作用域，覆盖全局 `configureRequestCache({ scope })` |
| `forceRefresh` | `boolean` | 为 `true` 时跳过缓存读并强制发起请求，成功后回写缓存 |
| `invalidateCache` | `string \| string[]` | 当前请求成功后自动失效的缓存键或前缀 |

详见 [跨端请求缓存（requestCache）](../requestCache/index.md)。

### 代码演示
<code src="./index.ts"></code>


