import axios from 'axios';
import { codeMessage, defOption } from './httpCode';
import { ICacheData, ICallBack, IRequestOption, ISseConfig } from './typings';
import { isAbortLikeError, shouldApplyHttpTimeout } from './timeoutPolicy';
import { sseDefaultFormat } from './sseUtils';
export type { IRequestOption, ICacheData, ICallBack, ISseConfig };
export { codeMessage, defOption, isAbortLikeError, shouldApplyHttpTimeout, sseDefaultFormat };
export { default as uniRequest, sanitizeUniHeaders, getUniSseReq } from './uniRequest';
export { default as ReqQueue } from './ReqQueue';
export * from './requestCache';
export { handleReqListParams, requestErrorIntercept, responseErrorIntercept } from './httpUtils';
import { generateFetchRequest, getRequestUtils, requestErrorIntercept, responseErrorIntercept } from './httpUtils';
import { buildRequestCacheKey, cachedRequest, invalidateRequestCache } from './requestCache';
import ReqQueue from './ReqQueue';
import cryptoUtils from '../core/cryptoUtils';

declare const uni: any;
declare const wx: any;

/**
 * 解析 fetch 响应 JSON，识别 HTML 回退页或非法 JSON 并给出友好错误。
 */
export const parseFetchJson = async (response: Response): Promise<any> => {
  if (typeof (response as any).text !== 'function') {
    return (response as any).json();
  }
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    const isHtml = /^\s*</.test(text);
    const message = isHtml
      ? '接口返回了 HTML 页面，请检查请求地址或网络代理配置'
      : `响应不是合法 JSON: ${text.slice(0, 120)}`;
    return Promise.reject({
      msg: message,
      message,
      url: response.url,
      status: response.status,
      code: response.status,
      statusText: codeMessage[response.status],
      response
    });
  }
};

/**
 * 状态码检测
 * @param response 返回值
 * @param opt 请求配置
 * @return {*}
 */
const checkStatus = async (response: any, opt: IRequestOption) => {
  if (opt.cacheLog && !opt.isFile) {
    // 存储下日志
    await ReqQueue.addReqQueue(response, opt.reqUuid);
  }
  if (response.status >= 200 && response.status < 300) {
    // 如果是 fetch 或 rn，使用 parseFetchJson 安全解析 JSON
    if (opt.reqEnv === 'fetch' || opt.reqEnv === 'rn') {
      return parseFetchJson(response);
    }
    return response.data;
  }
  // 请求异常
  const msg = response.data?.msg || codeMessage[response.status];
  const errorData = {
    msg: msg,
    message: msg,
    url: response.url,
    status: response.status,
    code: response.status,
    statusText: codeMessage[response.status],
    response
  };
  return Promise.reject(errorData);
};

export type IResponse = {
  code: number;
  msg: string;
  message: string;
  result: any;
  url: string;
  status: number;
  statusText: string;
};

const binRequest = async (
  url: string,
  option: IRequestOption = {},
  errorHandler?: (error: IResponse, opt: IRequestOption) => void,
  callback?: ICallBack
): Promise<any> => {
  // 判断是否开启了日志
  if (option.cacheLog) {
    option.reqUuid = await cryptoUtils.uuid();
    ReqQueue.init({
      cacheMethod: option.cacheMethod,
      maxQueueLength: option.maxCacheLog
    });
    await ReqQueue.addReqQueue(url, option.reqUuid);
    // 存储下日志
    await ReqQueue.addReqQueue(option, option.reqUuid);
  }
  // 地址拦截
  if (url.length === 0) {
    return Promise.reject(new Error('无效的请求地址'));
  }

  const runInvalidate = () => {
    const targets = option.invalidateCache;
    if (!targets) {
      return;
    }
    const list = Array.isArray(targets) ? targets : [targets];
    for (let i = 0; i < list.length; i += 1) {
      if (list[i]) {
        invalidateRequestCache(list[i], option.cacheScope);
      }
    }
  };

  const executeNetworkRequest = async (isBackground = false): Promise<any> => {
    const requestUtil: any = getRequestUtils(option);
    // 判断是否外部接口
    if (option.isExternal) {
      return requestUtil(url, option as any).then((resJson: any) => {
        runInvalidate();
        if (callback) {
          return callback(resJson);
        }
        return resJson;
      });
    }
    // 检查参数
    const newOptions = requestErrorIntercept(url, option);
    (newOptions as any).__managedByRequestCache = true;
    let abortTimer: ReturnType<typeof setTimeout> | undefined;
    let requestController: AbortController | undefined;
    const clearAbortTimer = () => {
      if (abortTimer) {
        clearTimeout(abortTimer);
        abortTimer = undefined;
      }
    };
    if (typeof AbortController !== 'undefined') {
      requestController = new AbortController();
      newOptions.signal = requestController.signal;
      const upstreamSignal = option.signal as AbortSignal | undefined;
      if (upstreamSignal?.aborted) {
        requestController.abort();
      } else {
        upstreamSignal?.addEventListener('abort', () => requestController?.abort(), { once: true });
      }
      // SSE 流可能持续数分钟，不能套普通 HTTP 默认超时；取消只走调用方 signal
      if (option.reqEnv !== 'rn' && shouldApplyHttpTimeout(option.reqType) && newOptions.timeout) {
        abortTimer = setTimeout(() => {
          requestController?.abort();
        }, newOptions.timeout);
      }
    }
    if (option.reqType === 'sse') {
      try {
        const requestUrl = newOptions.url || url;
        if (!requestUrl) {
          return Promise.reject(new Error('无效的请求地址'));
        }

        const sseHeaders: Record<string, string> = {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json;charset=utf-8'
        };
        const rawHeaders = (newOptions.headers || {}) as Record<string, any>;
        Object.keys(rawHeaders).forEach(key => {
          const val = rawHeaders[key];
          if (typeof val === 'string' && val) {
            sseHeaders[key] = val;
          }
        });
        const ctKey = Object.keys(sseHeaders).find(k => k.toLowerCase() === 'content-type');
        if (!ctKey) {
          sseHeaders['Content-Type'] = 'application/json;charset=utf-8';
        }

        const formatFun = newOptions.sseConfig?.format || sseDefaultFormat;
        const sseMethod = (newOptions.method || 'POST').toString().toUpperCase();
        const sseIsGet = sseMethod === 'GET' || sseMethod === 'HEAD';
        const sseFetchInit = (): RequestInit => {
          const headers = { ...sseHeaders };
          if (sseIsGet) {
            const contentTypeKey = Object.keys(headers).find(key => key.toLowerCase() === 'content-type');
            if (contentTypeKey) delete headers[contentTypeKey];
          }
          return {
            method: sseMethod,
            headers,
            signal: newOptions.signal,
            ...(sseIsGet ? {} : { body: JSON.stringify(newOptions.data ?? {}) })
          };
        };

        // App 的 uni.request 无 onChunkReceived，走 plus.net.XMLHttpRequest
        const PlusXHR = (globalThis as any).plus?.net?.XMLHttpRequest as (new () => any) | undefined;
        if (typeof PlusXHR === 'function') {
          const xhr = new PlusXHR();
          let lastLength = 0;
          let finished = false;
          const pushDelta = () => {
            const text = typeof xhr.responseText === 'string' ? xhr.responseText : '';
            if (text.length <= lastLength) return;
            const chunk = text.slice(lastLength);
            lastLength = text.length;
            if (chunk) {
              newOptions.sseConfig?.onUpdate?.(formatFun(chunk));
            }
          };
          const finish = (ok: boolean, status?: number) => {
            if (finished) return;
            finished = true;
            if (ok) {
              newOptions.sseConfig?.onSuccess?.(xhr);
              newOptions.sseConfig?.onComplete?.(xhr);
            } else {
              newOptions.sseConfig?.onError?.({
                status,
                msg: `SSE 请求失败: ${status ?? 'network'}`
              });
            }
          };
          xhr.onreadystatechange = () => {
            if (xhr.readyState === 3 || xhr.readyState === 4) {
              pushDelta();
            }
            if (xhr.readyState === 4) {
              const status = Number(xhr.status) || 0;
              finish(status >= 200 && status < 300, status);
            }
          };
          xhr.onerror = () => finish(false, Number(xhr.status) || 0);
          const abort = () => {
            try {
              xhr.abort();
            } catch {
              // ignore
            }
          };
          try {
            xhr.open(sseMethod, requestUrl);
            Object.keys(sseHeaders).forEach(key => {
              try {
                xhr.setRequestHeader(key, sseHeaders[key]);
              } catch {
                // ignore invalid header
              }
            });
            newOptions.signal?.addEventListener?.('abort', abort, { once: true });
            xhr.send(sseIsGet ? null : JSON.stringify(newOptions.data ?? {}));
          } catch (err) {
            finish(false);
            newOptions.sseConfig?.onError?.(err);
          }
          return { abort };
        }

        const originalFetch = generateFetchRequest();
        const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
        if ((isBrowser || option.reqEnv === 'fetch') && originalFetch) {
          const useCallbackMode = typeof newOptions.sseConfig?.onUpdate === 'function';
          if (useCallbackMode) {
            (async () => {
              try {
                const response = await originalFetch(requestUrl, sseFetchInit());
                if (!response.ok) {
                  newOptions.sseConfig?.onError?.({
                    status: response.status,
                    msg: `SSE 请求失败: ${response.status}`
                  });
                  return;
                }
                newOptions.sseConfig?.onSuccess?.(response);
                if (response.status === 204 || !response.body) {
                  newOptions.sseConfig?.onComplete?.(response);
                  return;
                }
                const reader = response.body.getReader();
                const decoder = new TextDecoder('utf-8');
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  const text = decoder.decode(value, { stream: true });
                  if (text) {
                    newOptions.sseConfig?.onUpdate?.(formatFun(text));
                  }
                }
                newOptions.sseConfig?.onComplete?.(response);
              } catch (e) {
                newOptions.sseConfig?.onError?.(e);
              }
            })();
            return {
              abort: () => requestController?.abort()
            };
          }

          const response = await originalFetch(requestUrl, sseFetchInit());
          if (!response?.ok) {
            let errorMessage = `SSE 请求失败: HTTP ${response?.status ?? 'unknown'}`;
            try {
              const rawText = (await response.text()).trim();
              if (rawText) {
                try {
                  const parsed = JSON.parse(rawText);
                  errorMessage =
                    parsed?.message || parsed?.msg || parsed?.detail || parsed?.error || rawText;
                } catch {
                  errorMessage = rawText;
                }
              }
            } catch {
              // ignore body read errors
            }
            return Promise.reject({
              msg: errorMessage,
              message: errorMessage,
              url: requestUrl,
              status: response?.status,
              code: response?.status,
              statusText: codeMessage[response?.status] || response?.statusText,
              response
            });
          }
          return response;
        }

        // 小程序：优先读取裸 uni/wx 标识符（uni-app 编译时会替换裸 uni，不会替换 globalThis.uni）
        const uniObj =
          typeof uni !== 'undefined' && typeof uni?.request === 'function'
            ? uni
            : typeof (globalThis as any).uni !== 'undefined' && typeof (globalThis as any).uni?.request === 'function'
              ? (globalThis as any).uni
              : typeof wx !== 'undefined' && typeof wx?.request === 'function'
                ? wx
                : typeof (globalThis as any).wx !== 'undefined' && typeof (globalThis as any).wx?.request === 'function'
                  ? (globalThis as any).wx
                  : undefined;
        if (uniObj) {
          const mpHeaders = { ...sseHeaders };
          if (sseIsGet) {
            const contentTypeKey = Object.keys(mpHeaders).find(key => key.toLowerCase() === 'content-type');
            if (contentTypeKey) delete mpHeaders[contentTypeKey];
          }
          // 不能读取 newOptions.timeout（requestErrorIntercept 已混入普通请求默认的 6500ms）
          const mpTimeout =
            typeof option.timeout === 'number' && option.timeout > 0 ? option.timeout : 600000;
          const decoder = new TextDecoder('utf-8');
          let sseBuffer = '';
          let flushed = false;
          let hadError = false;
          const emitChunk = (chunkText: string) => {
            if (!chunkText.trim()) return;
            try {
              const formatted = formatFun(chunkText);
              newOptions.sseConfig?.onUpdate?.(formatted);
            } catch (parseErr) {
              console.warn('[SSE] 解析分片失败', parseErr);
            }
          };
          const flushBuffer = () => {
            if (flushed) return;
            flushed = true;
            const tail = decoder.decode();
            if (tail) sseBuffer += tail;
            const remaining = sseBuffer;
            sseBuffer = '';
            if (remaining) {
              emitChunk(remaining);
            }
          };
          const requestTask = uniObj.request({
            url: requestUrl,
            method: sseMethod,
            header: mpHeaders,
            ...(sseIsGet ? {} : { data: newOptions.data }),
            enableChunked: true,
            responseType: 'arraybuffer',
            timeout: mpTimeout,
            success: (res: any) => {
              if (typeof res?.statusCode === 'number' && res.statusCode >= 400) {
                hadError = true;
                newOptions.sseConfig?.onError?.({
                  status: res.statusCode,
                  msg: `SSE 请求失败: ${res.statusCode}`,
                  res
                });
                return;
              }
              flushBuffer();
              newOptions.sseConfig?.onSuccess?.(res);
            },
            fail: (error: any) => {
              hadError = true;
              newOptions.sseConfig?.onError?.(error);
            },
            complete: (complete: any) => {
              if (!hadError) {
                flushBuffer();
                newOptions.sseConfig?.onComplete?.(complete);
              }
            }
          });
          if (typeof requestTask?.onChunkReceived === 'function') {
            requestTask.onChunkReceived((res: any) => {
              const rawData = res?.data;
              const uint8Array =
                rawData instanceof Uint8Array
                  ? rawData
                  : rawData instanceof ArrayBuffer
                    ? new Uint8Array(rawData)
                    : ArrayBuffer.isView(rawData)
                      ? new Uint8Array(rawData.buffer, rawData.byteOffset, rawData.byteLength)
                      : undefined;
              if (!uint8Array || uint8Array.byteLength === 0) return;
              const decoded = decoder.decode(uint8Array, { stream: true });
              if (!decoded) return;
              sseBuffer += decoded;
              const lines = sseBuffer.split(/\r?\n/);
              sseBuffer = lines.pop() ?? '';
              const completeText = lines.join('\n');
              if (completeText) {
                emitChunk(completeText);
              }
            });
            return requestTask;
          }
          try {
            requestTask?.abort?.();
          } catch {
            // ignore
          }
          hadError = true;
          newOptions.sseConfig?.onError?.({ msg: '当前环境不支持流式接收' });
          return { abort: () => undefined };
        }

        return Promise.reject(new Error('当前环境不支持 SSE'));
      } catch (e) {
        clearAbortTimer();
        console.log('e', e);
        return Promise.reject(e);
      }
    }
    let requestPromise: Promise<any>;
    try {
      requestPromise = requestUtil(newOptions.url!, newOptions as any);
    } catch (syncErr) {
      clearAbortTimer();
      return Promise.reject(syncErr);
    }
    return requestPromise
      // 先对请求状态码进行检查
      .then(async (res: any) => await checkStatus(res, newOptions))
      // 检查响应数据
      .then((resJson: any) => responseErrorIntercept(resJson, newOptions, url, callback))
      .then((result: any) => {
        runInvalidate();
        return result;
      })
      .catch((e: any) => {
        const isCanceled = axios.isCancel(e) || isAbortLikeError(e);
        if (e?.code === 'ECONNABORTED' || e?.code === 20 || isCanceled) {
          e = {
            ...e,
            code: isCanceled ? 'ERR_CANCELED' : 20,
            meg: isCanceled ? codeMessage.ERR_CANCELED : codeMessage[20],
            message: isCanceled ? codeMessage.ERR_CANCELED : codeMessage[20]
          };
        }
        if (e?.code === 'transitional' || e?.message === 'Failed to fetch') {
          e = {
            ...e,
            code: 'transitional',
            meg: codeMessage['transitional'],
            message: codeMessage['transitional']
          };
        }
        if (option.cacheLog) {
          // 存储下日志
          ReqQueue.addReqQueue(e, option.reqUuid);
        }
        // SWR 后台静默重验失败时不能触发全局错误弹窗
        if (!isBackground && errorHandler) {
          errorHandler(e, newOptions);
          if (!newOptions.errorContinue) {
            return Promise.reject(e);
          }
          return { code: 0 };
        }
        return Promise.reject(e);
      })
      .finally(clearAbortTimer);
  };

  const isCacheable =
    !option.isFile &&
    option.manner !== 'file' &&
    option.reqType !== 'sse' &&
    option.cacheMode !== 'network-only' &&
    Boolean(option.cacheData || option.cacheMode);

  if (isCacheable) {
    const mode = option.cacheMode || 'default';
    const logicalKey = option.cacheKey || buildRequestCacheKey(url, option);
    return cachedRequest(logicalKey, ({ background }) => executeNetworkRequest(background), {
      mode,
      ttlMs: option.cacheControl,
      staleTimeMs: option.cacheStaleTime,
      storage: option.cacheStorage,
      scope: option.cacheScope,
      forceRefresh: option.forceRefresh
    });
  }

  return executeNetworkRequest(false);
};

export default binRequest;
