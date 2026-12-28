import { IRequestOption } from '../typings';

declare const uni: any;

/**
 * 把 headers 转成 uni.request 需要的纯对象，剔除 undefined/null 和空串。
 * 避免 uni-h5 normalizeContentType 对 undefined 做 indexOf 时崩溃。
 */
export const sanitizeUniHeaders = (headers: any): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (typeof headers.forEach === 'function') {
    try {
      headers.forEach((val: any, key: string) => {
        if (val !== undefined && val !== null && val !== '') {
          out[key] = String(val);
        }
      });
      if (Object.keys(out).length) return out;
    } catch {
      // ignore, fallback
    }
  }
  try {
    Object.keys(headers).forEach(key => {
      const val = headers[key];
      if (val !== undefined && val !== null && val !== '') {
        out[key] = String(val);
      }
    });
  } catch {
    // ignore
  }
  return out;
};

/**
 * 兼容 SSE 的 uni.request 直接封装
 */
export const getUniSseReq = (
  url: string,
  config: {
    data: any;
    header: any;
  },
  event?: IRequestOption['sseConfig']
) => {
  return uni.request({
    url,
    method: 'POST',
    header: {
      Accept: 'text/event-stream',
      ...(config.header || {})
    },
    data: config.data,
    enableChunked: true,
    responseType: 'arraybuffer',
    ...(event as any),
    timeout: 0
  });
};

/**
 * 纯 uni.request Promise wrapper（不依赖 axios）。
 * 支持两种调用签名：
 * - `uniRequest(config)`：输入类 axios config `{ url, method, headers, data, responseType, timeout, withCredentials }`
 * - `uniRequest(url, config)`：兼容 `request/index.ts` 双参数调用（以首个字符串 `url` 为准）
 * 输出类 axios response：{ data, status, statusText, headers, config, request }
 */
function uniRequest(config?: any): Promise<any>;
function uniRequest(url: string, config?: any): Promise<any>;
function uniRequest(urlOrConfig: any = {}, maybeConfig?: any): Promise<any> {
  const config: any =
    typeof urlOrConfig === 'string'
      ? { ...(maybeConfig || {}), url: urlOrConfig || maybeConfig?.url }
      : (urlOrConfig || {});
  return new Promise((resolve, reject) => {
    const url: string = config.url;
    if (!url) {
      const err: any = new Error('无效的请求地址');
      err.code = 'ERR_BAD_REQUEST';
      err.config = config;
      reject(err);
      return;
    }
    if (typeof uni === 'undefined' || typeof uni.request !== 'function') {
      const err: any = new Error('当前环境不支持 uni.request');
      err.code = 'ERR_NOT_SUPPORT';
      err.config = config;
      reject(err);
      return;
    }
    uni.request({
      method: (config.method || 'get').toString().toUpperCase(),
      url,
      header: sanitizeUniHeaders(config.headers),
      data: config.data,
      responseType: config.responseType,
      timeout: config.timeout,
      withCredentials: !!config.withCredentials,
      complete: (response: any) => {
        const status = response.statusCode;
        const res: any = {
          data: response.data,
          status,
          statusText: response.errMsg,
          headers: response.header,
          config,
          request: response
        };
        if (typeof status === 'number' && status >= 200 && status < 300) {
          resolve(res);
        } else {
          const err: any = new Error(response.errMsg || `Request failed with status code ${status}`);
          err.code = status ? 'ERR_BAD_RESPONSE' : 'ERR_NETWORK';
          err.config = config;
          err.response = res;
          reject(err);
        }
      },
      fail: (err: any) => {
        const e: any = new Error(err && err.errMsg ? err.errMsg : '网络请求失败');
        e.code = 'ERR_NETWORK';
        e.config = config;
        e.request = err;
        reject(e);
      }
    });
  });
}

export default uniRequest;
