jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

import { cryptoUtils, imageUtils, request } from '../index';

describe('mini program SSE request', () => {
  const originalUni = (globalThis as any).uni;
  const originalWx = (globalThis as any).wx;

  afterEach(() => {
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
  });

  it('buffers split SSE lines and multi-byte UTF-8 chunks via uni.request', async () => {
    let chunkHandler: ((res: { data: ArrayBuffer }) => void) | undefined;
    let capturedOptions: any;
    const mockRequest = jest.fn((options: any) => {
      capturedOptions = options;
      return {
        onChunkReceived: (handler: (res: { data: ArrayBuffer }) => void) => {
          chunkHandler = handler;
        },
        abort: jest.fn()
      };
    });
    (globalThis as any).uni = { request: mockRequest };

    const received: any[] = [];
    const onSuccess = jest.fn();
    const onComplete = jest.fn();
    const onError = jest.fn();

    await request('https://api.example.com/sse', {
      reqType: 'sse',
      reqEnv: 'uni',
      method: 'POST',
      manner: 'json',
      params: { url: 'https://example.com' },
      sseConfig: {
        onUpdate: events => received.push(...events),
        onSuccess,
        onComplete,
        onError
      }
    });

    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(capturedOptions.enableChunked).toBe(true);
    expect(capturedOptions.responseType).toBe('arraybuffer');
    expect(capturedOptions.method).toBe('POST');
    expect(capturedOptions.timeout).toBe(600000);

    const payload = new TextEncoder().encode('data: {"type":"message","content":"你好"}\n\n');
    // 在 "你" 的 UTF-8 多字节序列内部切开（"你" = E4 BD A0）
    const splitIndex = payload.indexOf(0xbd);
    const part1 = payload.slice(0, splitIndex).buffer;
    const part2 = payload.slice(splitIndex).buffer;

    chunkHandler?.({ data: part1 });
    expect(received).toEqual([]);

    chunkHandler?.({ data: part2 });
    expect(received).toEqual([{ type: 'message', content: '你好' }]);

    capturedOptions.success?.({ statusCode: 200 });
    capturedOptions.complete?.({ statusCode: 200 });

    expect(onError).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('falls back to wx.request when uni is undefined', async () => {
    delete (globalThis as any).uni;
    let capturedOptions: any;
    let chunkHandler: ((res: { data: ArrayBuffer }) => void) | undefined;
    const mockWxRequest = jest.fn((options: any) => {
      capturedOptions = options;
      return {
        onChunkReceived: (handler: (res: { data: ArrayBuffer }) => void) => {
          chunkHandler = handler;
        },
        abort: jest.fn()
      };
    });
    (globalThis as any).wx = { request: mockWxRequest };

    const received: any[] = [];
    const onComplete = jest.fn();

    await request('https://api.example.com/sse-wx', {
      reqType: 'sse',
      reqEnv: 'uni',
      method: 'GET',
      sseConfig: {
        onUpdate: events => received.push(...events),
        onComplete
      }
    });

    expect(mockWxRequest).toHaveBeenCalledTimes(1);
    expect(capturedOptions.method).toBe('GET');
    expect(capturedOptions.header['Content-Type']).toBeUndefined();
    expect(capturedOptions.data).toBeUndefined();

    const chunk = new TextEncoder().encode('data: {"type":"tips","content":"ok"}');
    chunkHandler?.({ data: chunk.buffer });
    // 未以换行结尾时应等待 flush
    expect(received).toEqual([]);

    capturedOptions.success?.({ statusCode: 200 });
    capturedOptions.complete?.({ statusCode: 200 });
    expect(received).toEqual([{ type: 'tips', content: 'ok' }]);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('triggers onError and skips onComplete on HTTP >= 400 success response', async () => {
    let capturedOptions: any;
    (globalThis as any).uni = {
      request: jest.fn((options: any) => {
        capturedOptions = options;
        return {
          onChunkReceived: jest.fn(),
          abort: jest.fn()
        };
      })
    };

    const onSuccess = jest.fn();
    const onComplete = jest.fn();
    const onError = jest.fn();

    await request('https://api.example.com/sse-503', {
      reqType: 'sse',
      reqEnv: 'uni',
      method: 'POST',
      manner: 'json',
      sseConfig: {
        onUpdate: jest.fn(),
        onSuccess,
        onComplete,
        onError
      }
    });

    capturedOptions.success?.({ statusCode: 503 });
    capturedOptions.complete?.({ statusCode: 503 });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 503 }));
  });

  it('triggers onError and skips onComplete on fail callback', async () => {
    let capturedOptions: any;
    (globalThis as any).uni = {
      request: jest.fn((options: any) => {
        capturedOptions = options;
        return {
          onChunkReceived: jest.fn(),
          abort: jest.fn()
        };
      })
    };

    const onComplete = jest.fn();
    const onError = jest.fn();

    await request('https://api.example.com/sse-fail', {
      reqType: 'sse',
      reqEnv: 'uni',
      method: 'POST',
      manner: 'json',
      sseConfig: {
        onUpdate: jest.fn(),
        onComplete,
        onError
      }
    });

    const netErr = { errMsg: 'request:fail timeout' };
    capturedOptions.fail?.(netErr);
    capturedOptions.complete?.(netErr);

    expect(onError).toHaveBeenCalledWith(netErr);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('loads imageUtils safely in non-browser environment without throwing', () => {
    const originalWindow = (globalThis as any).window;
    const originalSelf = (globalThis as any).self;
    const originalDocument = (globalThis as any).document;
    try {
      delete (globalThis as any).window;
      delete (globalThis as any).self;
      delete (globalThis as any).document;
      jest.resetModules();
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const isolated = require('../browser/imageUtils').default;
      expect(() => isolated.downloadImage('https://example.com/a.png', 'a.png')).not.toThrow();
      expect(() => imageUtils.downloadImage('https://example.com/a.png', 'a.png')).not.toThrow();
    } finally {
      if (originalWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = originalWindow;
      if (originalSelf === undefined) delete (globalThis as any).self;
      else (globalThis as any).self = originalSelf;
      if (originalDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = originalDocument;
    }
  });

  it('generates valid UUID v4 via cryptoUtils.getUuid when crypto is unavailable', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    try {
      Object.defineProperty(globalThis, 'crypto', {
        value: undefined,
        configurable: true,
        writable: true
      });
      const id = cryptoUtils.getUuid();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    } finally {
      if (descriptor) {
        Object.defineProperty(globalThis, 'crypto', descriptor);
      } else {
        delete (globalThis as any).crypto;
      }
    }
  });
});
