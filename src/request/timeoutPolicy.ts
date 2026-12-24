/** 普通 HTTP 走默认超时；SSE 流式请求不套超时。 */
export const shouldApplyHttpTimeout = (reqType?: string): boolean => reqType !== 'sse';

/** fetch AbortError / axios 取消，均视为超时或主动取消。 */
export const isAbortLikeError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const e = error as { code?: string | number; name?: string };
  return e.code === 'ERR_CANCELED' || e.name === 'CanceledError' || e.name === 'AbortError';
};
