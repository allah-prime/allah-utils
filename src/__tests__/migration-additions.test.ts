jest.mock('uuid', () => ({ v4: () => '00000000-0000-4000-8000-000000000000' }));

import dayjs from 'dayjs';
import {
  AhPermissionEnumOpts,
  asyncUtils,
  bdDecrypt,
  bdEncrypt,
  buildNullStr,
  calculateCenter,
  dateUtils,
  gcjDecryptExact,
  gcjEncrypt,
  getFileKeyListFromHtml,
  getFileNameFormUrl,
  getYearOpt,
  getYearOpts,
  IValidityBoolOpts,
  IValidityNumOpts,
  IYesNoNumOpts,
  parseUrlPath,
  pptSuffix,
  requestErrorIntercept,
  sanitizeUniHeaders,
  sseDefaultFormat,
  stringUtils,
  updateJsonImgUrl,
  webCrypto
} from '../index';

describe('migration additions in @allahjs/utils', () => {
  it('supports fileIdKey and snakeCaseSort in requestErrorIntercept', () => {
    const opt = requestErrorIntercept('https://api.example.com/list', {
      method: 'post',
      manner: 'json',
      snakeCaseSort: true,
      params: { sort: { createTime: true, userId: false } }
    });
    expect(opt.data.sort).toEqual({ create_time: true, user_id: false });

    const origFormData = (globalThis as any).FormData;
    const appended: Array<[string, any]> = [];
    (globalThis as any).FormData = class MockFormData {
      append(k: string, v: any) {
        appended.push([k, v]);
      }
    };
    requestErrorIntercept('https://api.example.com/upload', {
      method: 'post',
      manner: 'file',
      fileIdKey: 'customFileId',
      params: { customFileId: 'id-123' }
    });
    expect(appended.some(([k, v]) => k === 'customFileId' && v === 'id-123')).toBe(true);
    (globalThis as any).FormData = origFormData;
  });

  it('parses SSE payloads and sanitizes uni headers', () => {
    expect(sseDefaultFormat('data: {"type":"tips","content":"hi"}\n\ndata: done')).toEqual([
      { type: 'tips', content: 'hi' },
      'done'
    ]);
    expect(sanitizeUniHeaders({ Authorization: 'Bearer x', Empty: '', Undef: undefined, Nil: null })).toEqual({
      Authorization: 'Bearer x'
    });
  });

  it('handles GPS conversions and center calculation', () => {
    const center = calculateCenter([
      { lng: 116.4, lat: 39.9 },
      { lng: 116.5, lat: 40.0 }
    ]);
    expect(center.lng).toBeCloseTo(116.45, 2);
    expect(center.lat).toBeCloseTo(39.95, 2);

    const gcj = gcjEncrypt(116.397128, 39.916527);
    const wgs = gcjDecryptExact(gcj.lng, gcj.lat);
    expect(wgs.lng).toBeCloseTo(116.397128, 5);
    expect(wgs.lat).toBeCloseTo(39.916527, 5);

    const bd = bdEncrypt(gcj.lng, gcj.lat);
    const back = bdDecrypt(bd.lng, bd.lat);
    expect(back.lng).toBeCloseTo(gcj.lng, 5);
    expect(back.lat).toBeCloseTo(gcj.lat, 5);
  });

  it('supports extended dateUtils, stringUtils, objectUtils, and asyncUtils.delay', async () => {
    expect(dateUtils.parseChineseDate('2025年9月20日')?.format('YYYY-MM-DD')).toBe('2025-09-20');
    const obj = dateUtils.parseDateToTimeObj('2025-09-20 08:05');
    expect(obj.dateStr).toBe('2025年9月20日');
    expect(dateUtils.diffTimeObj(dayjs().add(2, 'day'), 'day').isEnd).toBe(false);
    expect(dateUtils.diffTimeStr2(dayjs().add(2, 'hour'), 2)).toContain('小时');
    expect(dateUtils.latelyTime(30 * 1000, new Date())).toBe('刚刚');

    expect(stringUtils.buildParamsNull({ a: '', b: 0, c: null, d: 'ok' })).toEqual({ b: 0, d: 'ok' });
    expect(stringUtils.compareVer('1.1.0', '1.2.0')).toBe(true);
    expect(stringUtils.updateVersion('1.2.3', 2)).toBe('1.3.3');
    expect(stringUtils.escape2Html('&lt;div&gt;&amp;&lt;/div&gt;')).toBe('<div>&</div>');
    expect(stringUtils.winPath('a\\b\\c')).toBe('a/b/c');
    expect(stringUtils.visualStorageStr(2048)).toBe('2KB');
    expect(stringUtils.visualNumberStr(12000)).toBe('1.20万');

    expect(buildNullStr({ a: '', b: 'x' }, '-')).toEqual({ a: '-', b: 'x' });
    expect(getYearOpt(2)).toHaveLength(2);
    expect(getYearOpts(2)).toHaveLength(2);
    await expect(asyncUtils.delay(1)).resolves.toBeUndefined();
  });

  it('supports webCrypto sha256Hex and file/html media helpers', async () => {
    const hash = await webCrypto.sha256Hex('hello');
    expect(hash).toBe('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');

    expect(pptSuffix).toEqual(['ppt', 'pptx']);
    expect(parseUrlPath('https://bucket.myqcloud.com/path/img.png')).toEqual({
      cosKey: 'path/img.png',
      type: 'cos'
    });
    expect(getFileNameFormUrl('https://a.com/dir/report.pdf?token=1')).toEqual({
      name: 'report',
      suffix: 'pdf'
    });
    expect(getFileKeyListFromHtml('<img src="https://bucket.myqcloud.com/a.png" />')).toEqual([
      { cosKey: 'a.png', type: 'cos' }
    ]);
    const doc = {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'https://bucket.myqcloud.com/b.png' } }]
    };
    updateJsonImgUrl(doc);
    expect(doc.content[0].attrs.src).toBe('b.png');

    expect(AhPermissionEnumOpts).toHaveLength(3);
    expect(IValidityNumOpts).toHaveLength(2);
    expect(IYesNoNumOpts).toHaveLength(2);
    expect(IValidityBoolOpts).toHaveLength(2);
  });
});
