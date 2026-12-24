/**
 * GPS 坐标转换与中心点计算工具
 */

export interface IGpsPoint {
  lng: number;
  lat: number;
}

/**
 * 计算区域的中心点
 */
export const calculateCenter = (pointArr: IGpsPoint[]): IGpsPoint => {
  const total = pointArr.length;
  let X = 0;
  let Y = 0;
  let Z = 0;
  pointArr.forEach(item => {
    const lng = (item.lng * Math.PI) / 180;
    const lat = (item.lat * Math.PI) / 180;
    X += Math.cos(lat) * Math.cos(lng);
    Y += Math.cos(lat) * Math.sin(lng);
    Z += Math.sin(lat);
  });

  X /= total;
  Y /= total;
  Z /= total;

  const Lng = Math.atan2(Y, X);
  const Hyp = Math.sqrt(X * X + Y * Y);
  const Lat = Math.atan2(Z, Hyp);

  return { lng: (Lng * 180) / Math.PI, lat: (Lat * 180) / Math.PI };
};

const PI = 3.141592653589793;
const xPi = (PI * 3000.0) / 180.0;

const outOfChina = (lat: number, lon: number): boolean => {
  if (lon < 72.004 || lon > 137.8347) return true;
  return lat < 0.8293 || lat > 55.8271;
};

const transformLat = (x: number, y: number): number => {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
};

const transformLon = (x: number, y: number): number => {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
};

const delta = (lng: number, lat: number): IGpsPoint => {
  const a = 6378245.0;
  const ee = 0.006693421622965943;
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLon = transformLon(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtMagic)) * PI);
  dLon = (dLon * 180.0) / ((a / sqrtMagic) * Math.cos(radLat) * PI);
  return { lat: dLat, lng: dLon };
};

/**
 * WGS-84 to GCJ-02
 */
export const gcjEncrypt = (lng: number, lat: number): IGpsPoint => {
  if (outOfChina(lat, lng)) return { lat, lng };
  const d = delta(lng, lat);
  return { lng: lng + d.lng, lat: lat + d.lat };
};

/**
 * GCJ-02 to WGS-84
 */
export const gcjDecrypt = (lng: number, lat: number): IGpsPoint => {
  if (outOfChina(lat, lng)) return { lat, lng };
  const d = delta(lng, lat);
  return { lat: lat - d.lat, lng: lng - d.lng };
};

/**
 * GCJ-02 to WGS-84 精确版本
 */
export const gcjDecryptExact = (lng: number, lat: number): IGpsPoint => {
  const targetLat = Number(lat);
  const targetLng = Number(lng);
  const initDelta = 0.01;
  const threshold = 0.000000001;
  let mLat = targetLat - initDelta;
  let mLon = targetLng - initDelta;
  let pLat = targetLat + initDelta;
  let pLon = targetLng + initDelta;
  let wgsLat = targetLat;
  let wgsLon = targetLng;
  let i = 0;
  while (true) {
    wgsLat = (mLat + pLat) / 2;
    wgsLon = (mLon + pLon) / 2;
    const tmp = gcjEncrypt(wgsLon, wgsLat);
    const dLat = tmp.lat - targetLat;
    const dLon = tmp.lng - targetLng;
    if (Math.abs(dLat) < threshold && Math.abs(dLon) < threshold) break;
    if (dLat > 0) pLat = wgsLat;
    else mLat = wgsLat;
    if (dLon > 0) pLon = wgsLon;
    else mLon = wgsLon;
    if (++i > 10000) break;
  }
  return { lng: wgsLon, lat: wgsLat };
};

/**
 * GCJ-02 to BD-09
 */
export const bdEncrypt = (lng: number, lat: number): IGpsPoint => {
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * xPi);
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * xPi);
  const bdLon = z * Math.cos(theta) + 0.0065;
  const bdLat = z * Math.sin(theta) + 0.006;
  return { lng: bdLon, lat: bdLat };
};

/**
 * BD-09 to GCJ-02
 */
export const bdDecrypt = (lng: number, lat: number): IGpsPoint => {
  const x = lng - 0.0065;
  const y = lat - 0.006;
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * xPi);
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * xPi);
  return { lng: z * Math.cos(theta), lat: z * Math.sin(theta) };
};

const gpsUtils = {
  calculateCenter,
  gcjEncrypt,
  gcjDecrypt,
  gcjDecryptExact,
  bdEncrypt,
  bdDecrypt
};

export default gpsUtils;
