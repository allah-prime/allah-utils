jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

import { request, uniRequest } from '../index';

describe('uniRequest signature compatibility', () => {
  const originalUni = (globalThis as any).uni;
  let mockUniRequest: jest.Mock;

  beforeEach(() => {
    mockUniRequest = jest.fn((options: any) => {
      options.complete?.({
        statusCode: 200,
        data: { code: 0, msg: 'ok', result: { echoedUrl: options.url, method: options.method, data: options.data } },
        errMsg: 'request:ok',
        header: { 'content-type': 'application/json' }
      });
    });
    (globalThis as any).uni = { request: mockUniRequest };
  });

  afterEach(() => {
    if (originalUni === undefined) {
      delete (globalThis as any).uni;
    } else {
      (globalThis as any).uni = originalUni;
    }
  });

  it('supports single-arg uniRequest(config)', async () => {
    const res = await uniRequest({
      url: 'https://api.example.com/single',
      method: 'post',
      headers: { Authorization: 'Bearer abc', Empty: '' },
      data: { id: 1 }
    });

    expect(mockUniRequest).toHaveBeenCalledTimes(1);
    const callArg = mockUniRequest.mock.calls[0][0];
    expect(callArg.url).toBe('https://api.example.com/single');
    expect(callArg.method).toBe('POST');
    expect(callArg.header).toEqual({ Authorization: 'Bearer abc' });
    expect(callArg.data).toEqual({ id: 1 });
    expect(res.status).toBe(200);
    expect(res.data.code).toBe(0);
  });

  it('supports two-arg uniRequest(url, config) and prefers arg1 url', async () => {
    const res = await uniRequest('https://api.example.com/primary', {
      url: 'https://api.example.com/should-be-overridden',
      method: 'post',
      headers: { 'X-Test': '1' },
      data: { hello: 'world' }
    });

    expect(mockUniRequest).toHaveBeenCalledTimes(1);
    const callArg = mockUniRequest.mock.calls[0][0];
    expect(callArg.url).toBe('https://api.example.com/primary');
    expect(callArg.method).toBe('POST');
    expect(callArg.header).toEqual({ 'X-Test': '1' });
    expect(callArg.data).toEqual({ hello: 'world' });
    expect(res.status).toBe(200);
    expect(res.data.result.echoedUrl).toBe('https://api.example.com/primary');
  });

  it('supports url-only uniRequest(url) with default GET', async () => {
    const res = await uniRequest('https://api.example.com/only-url');

    expect(mockUniRequest).toHaveBeenCalledTimes(1);
    const callArg = mockUniRequest.mock.calls[0][0];
    expect(callArg.url).toBe('https://api.example.com/only-url');
    expect(callArg.method).toBe('GET');
    expect(res.status).toBe(200);
  });

  it('rejects with ERR_BAD_REQUEST when url is missing', async () => {
    await expect(uniRequest()).rejects.toMatchObject({
      message: '无效的请求地址',
      code: 'ERR_BAD_REQUEST'
    });
    await expect(uniRequest({})).rejects.toMatchObject({
      message: '无效的请求地址',
      code: 'ERR_BAD_REQUEST'
    });
    await expect(uniRequest('')).rejects.toMatchObject({
      message: '无效的请求地址',
      code: 'ERR_BAD_REQUEST'
    });
    expect(mockUniRequest).not.toHaveBeenCalled();
  });

  it('works end-to-end via request(url, { reqEnv: "uni" })', async () => {
    const result = await request('https://api.example.com/e2e', {
      reqEnv: 'uni',
      method: 'post',
      manner: 'json',
      params: { a: 1 }
    });

    expect(mockUniRequest).toHaveBeenCalledTimes(1);
    const callArg = mockUniRequest.mock.calls[0][0];
    expect(callArg.url).toBe('https://api.example.com/e2e');
    expect(callArg.method).toBe('POST');
    expect(callArg.data).toEqual({ a: 1 });
    expect(result).toEqual({
      echoedUrl: 'https://api.example.com/e2e',
      method: 'POST',
      data: { a: 1 }
    });
  });
});
