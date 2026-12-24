jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

import {
  AhPermissionEnum,
  colorList,
  colorUtils,
  CycmEnumFileType,
  diffUtils,
  downloadBlob,
  downloadFileUtil,
  EPermissionEnum,
  fileMIME,
  fileUpload2Usage,
  getColorByString,
  getFileSuffix,
  getRandomColor,
  isAbortLikeError,
  parseFetchJson,
  request,
  shouldApplyHttpTimeout,
  type IFileObjVoBase
} from '../index';
import { requestErrorIntercept } from '../request/httpUtils';
import {
  canShowPlaceholder,
  canValidateLengthType,
  defaultFormValue,
  digitOptions,
  executeComparison,
  formRuleObj,
  selectRuleOptions,
  switchOptions,
  useCustomRenderTypeList,
  useDicGroupKeyList,
  useDigitTypeList,
  useSwitchTypeList,
  useTextTypeList,
  validateRulesOptions,
  validateRulesText,
  validateType
} from '../form/ruleUtils';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

describe('common fixes in @allahjs/utils', () => {
  const origSessionStorage = (globalThis as any).sessionStorage;
  const origLocalStorage = (globalThis as any).localStorage;
  const origDocument = (globalThis as any).document;
  const origWindow = (globalThis as any).window;

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
    if (origSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = origSessionStorage;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
  });

  describe('requestErrorIntercept tokenUrl & PATCH', () => {
    it('does not attach Authorization when tokenUrl is empty', () => {
      const ss = createMemoryStorage();
      const ls = createMemoryStorage();
      ss.setItem('jwtToken', 'Bearer secret');
      (globalThis as any).sessionStorage = ss;
      (globalThis as any).localStorage = ls;

      const opt = requestErrorIntercept('https://api.example.com/public', {
        method: 'get'
      });
      expect(opt.headers?.Authorization).toBeUndefined();
    });

    it('attaches Authorization and unwraps JSON storage values when tokenUrl matches', () => {
      const ss = createMemoryStorage();
      const ls = createMemoryStorage();
      ss.setItem('tokenUrl', JSON.stringify({ type: 'string', data: 'api.example.com' }));
      ls.setItem('jwtToken', JSON.stringify({ type: 'string', data: 'Bearer unwrapped' }));
      (globalThis as any).sessionStorage = ss;
      (globalThis as any).localStorage = ls;

      const opt = requestErrorIntercept('https://api.example.com/private', {
        method: 'get'
      });
      expect(opt.headers?.Authorization).toBe('Bearer unwrapped');
    });

    it('does not throw in else branch when headers is undefined', () => {
      const ss = createMemoryStorage();
      ss.setItem('tokenUrl', 'api.internal.local');
      (globalThis as any).sessionStorage = ss;

      expect(() =>
        requestErrorIntercept('https://other.example.com/data', {
          method: 'get',
          headers: undefined
        })
      ).not.toThrow();
    });

    it('supports PATCH method with manner=json', () => {
      const opt = requestErrorIntercept('https://api.example.com/items/1', {
        method: 'PATCH',
        manner: 'json',
        params: { name: 'updated' }
      });
      expect(opt.method).toBe('patch');
      expect(opt.data).toEqual({ name: 'updated' });
      expect(opt.headers?.['Content-Type']).toContain('application/json');
    });
  });

  describe('timeoutPolicy, AbortSignal, timer cleanup, ERR_CANCELED', () => {
    it('applies timeout only for non-SSE requests', () => {
      expect(shouldApplyHttpTimeout('xhr')).toBe(true);
      expect(shouldApplyHttpTimeout(undefined)).toBe(true);
      expect(shouldApplyHttpTimeout('sse')).toBe(false);
    });

    it('detects abort-like errors', () => {
      expect(isAbortLikeError({ code: 'ERR_CANCELED' })).toBe(true);
      expect(isAbortLikeError({ name: 'CanceledError' })).toBe(true);
      expect(isAbortLikeError({ name: 'AbortError' })).toBe(true);
      expect(isAbortLikeError({ code: 'ECONNABORTED' })).toBe(false);
      expect(isAbortLikeError(null)).toBe(false);
    });

    it('clears timeout timer on resolve and honors upstream AbortSignal', async () => {
      jest.useFakeTimers();
      const clearSpy = jest.spyOn(globalThis, 'clearTimeout');
      let capturedSignal: AbortSignal | undefined;

      // Use reqEnv: 'fetch' to test binRequest cleanly
      const origFetch = globalThis.fetch;
      (globalThis as any).fetch = jest.fn((_url: string, config: any) => {
        capturedSignal = config.signal;
        return Promise.resolve({
          status: 200,
          url: 'https://api.example.com/ok',
          text: () => Promise.resolve(JSON.stringify({ code: 0, result: 'ok' }))
        });
      });

      const upstream = new AbortController();
      const result = await request('https://api.example.com/ok', {
        reqEnv: 'fetch',
        signal: upstream.signal,
        timeout: 5000
      });
      expect(result).toBe('ok');
      expect(capturedSignal).toBeDefined();
      expect(clearSpy).toHaveBeenCalled();

      upstream.abort();
      expect(capturedSignal?.aborted).toBe(true);

      // Verify cancel/abort normalization
      (globalThis as any).fetch = jest.fn(() => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        return Promise.reject(err);
      });
      await expect(
        request('https://api.example.com/cancel', { reqEnv: 'fetch', timeout: 5000 })
      ).rejects.toMatchObject({ code: 'ERR_CANCELED' });

      globalThis.fetch = origFetch;
    });
  });

  describe('parseFetchJson', () => {
    it('parses valid JSON and returns null on empty body', async () => {
      const okRes = {
        status: 200,
        url: 'https://example.com/a',
        text: () => Promise.resolve('{"code":0,"result":123}')
      } as unknown as Response;
      await expect(parseFetchJson(okRes)).resolves.toEqual({ code: 0, result: 123 });

      const emptyRes = {
        status: 204,
        url: 'https://example.com/empty',
        text: () => Promise.resolve('')
      } as unknown as Response;
      await expect(parseFetchJson(emptyRes)).resolves.toBeNull();
    });

    it('rejects HTML fallback and invalid JSON with descriptive message', async () => {
      const htmlRes = {
        status: 200,
        url: 'https://example.com/html',
        text: () => Promise.resolve('<!doctype html><html></html>')
      } as unknown as Response;
      await expect(parseFetchJson(htmlRes)).rejects.toMatchObject({
        message: '接口返回了 HTML 页面，请检查请求地址或网络代理配置'
      });

      const badRes = {
        status: 200,
        url: 'https://example.com/bad',
        text: () => Promise.resolve('not-json-body')
      } as unknown as Response;
      await expect(parseFetchJson(badRes)).rejects.toMatchObject({
        message: '响应不是合法 JSON: not-json-body'
      });
    });
  });

  describe('diffUtils.buildSplitDiffRows', () => {
    it('aligns same, changed, removed, and added lines with 1-based line numbers', () => {
      const rows = diffUtils.buildSplitDiffRows('a\nb\nc\n', 'a\nB\nc\nd\n');
      expect(rows).toEqual([
        { type: 'same', oldLine: 'a', newLine: 'a', oldNo: 1, newNo: 1 },
        { type: 'changed', oldLine: 'b', newLine: 'B', oldNo: 2, newNo: 2 },
        { type: 'same', oldLine: 'c', newLine: 'c', oldNo: 3, newNo: 3 },
        { type: 'added', oldLine: undefined, newLine: 'd', oldNo: undefined, newNo: 4 }
      ]);

      const removedRows = diffUtils.buildSplitDiffRows('x\ny\n', 'x\n');
      expect(removedRows).toEqual([
        { type: 'same', oldLine: 'x', newLine: 'x', oldNo: 1, newNo: 1 },
        { type: 'removed', oldLine: 'y', newLine: undefined, oldNo: 2, newNo: undefined }
      ]);
    });
  });

  describe('form ruleUtils exports', () => {
    it('exports option arrays, constants, and validator helpers', () => {
      expect(selectRuleOptions.length).toBeGreaterThan(0);
      expect(digitOptions.length).toBeGreaterThan(0);
      expect(switchOptions.length).toBeGreaterThan(0);
      expect(formRuleObj.select).toBe(selectRuleOptions);
      expect(canValidateLengthType).toContain('text');
      expect(validateType.digit).toBe('number');
      expect(defaultFormValue[0].event).toBe('show');
      expect(useDicGroupKeyList).toContain('select');
      expect(useDigitTypeList).toContain('digit');
      expect(useSwitchTypeList).toContain('switch');
      expect(useTextTypeList).toContain('textarea');
      expect(useCustomRenderTypeList).toContain('customRender');
      expect(canShowPlaceholder).toContain('select');

      expect(executeComparison('gte', 5, 5)).toBe(true);
      expect(
        validateRulesText({ fact: 'name', operator: 'in', value: 'hello world', type: 'text' }, 'world')
      ).toBe(true);
      expect(
        validateRulesOptions({ fact: 'tags', operator: 'in', value: ['1', '2'], type: 'select' }, ['2'])
      ).toBe(true);
    });
  });

  describe('fileUtils MIME & download helpers', () => {
    it('resolves MIME types and reverse suffix lookup', () => {
      expect(fileMIME('pdf')).toBe('application/pdf');
      expect(fileMIME('.PDF')).toBe('application/pdf');
      expect(fileMIME('json')).toBe('application/json');
      expect(fileMIME('unknown_ext')).toBe('');
      expect(getFileSuffix('application/pdf')).toBe('pdf');
    });

    it('downloadBlob is SSR safe and triggers anchor click in browser', async () => {
      expect(() => downloadBlob(new Blob(['hi']), 'test.txt')).not.toThrow();

      const click = jest.fn();
      const appendChild = jest.fn();
      const removeChild = jest.fn();
      const createObjectURL = jest.fn(() => 'blob:mock-url');
      const revokeObjectURL = jest.fn();
      const link: any = { href: '', download: '', style: {}, click };

      (globalThis as any).document = {
        createElement: jest.fn(() => link),
        body: { appendChild, removeChild }
      };
      (globalThis as any).window = {
        URL: { createObjectURL, revokeObjectURL }
      };

      const downloader = jest.fn(() => Promise.resolve('data'));
      await downloadFileUtil(downloader, 'f1', 'report', 'pdf', 'v1');
      expect(downloader).toHaveBeenCalledWith({ fileid: 'f1' });
      expect(link.download).toBe('report_v1');
      expect(click).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    });
  });

  describe('colorUtils, SmartEvidenceVideo, and permission enum dedup', () => {
    it('provides 32-color list, deterministic getColorByString, and getRandomColor', () => {
      expect(colorList).toHaveLength(32);
      expect(getColorByString('')).toBe(colorList[0]);
      expect(getColorByString('Alice')).toBe(getColorByString('Andy'));
      expect(colorUtils.getColorByString('张三')).toBe(getColorByString('张三'));
      expect(colorList).toContain(getRandomColor());
    });

    it('includes CycmEnumFileType.SmartEvidenceVideo = 34', () => {
      expect(CycmEnumFileType.SmartEvidenceVideo).toBe(34);
      expect(fileUpload2Usage.SmartEvidenceVideo).toBe(34);
    });

    it('deduplicates EPermissionEnum as alias of AhPermissionEnum', () => {
      expect(EPermissionEnum).toBe(AhPermissionEnum);
      expect(AhPermissionEnum.PUBLIC).toBe(0);
      expect(AhPermissionEnum.DEPT).toBe(3);

      const fileObj: Partial<IFileObjVoBase> = {
        permission: EPermissionEnum.LOGIN
      };
      expect(fileObj.permission).toBe(AhPermissionEnum.LOGIN);
    });
  });
});
