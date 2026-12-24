// 主入口文件 - 导出所有工具函数

// 核心工具函数（适用于 Node.js、UniApp、React Native 等）
export { default as stringUtils } from './core/stringUtils';
export { default as arrayUtils } from './core/arrayUtils';
export { default as objectUtils, buildNullStr, getYearOpt, getYearOpts } from './core/objectUtils';
export { default as dateUtils, templateObj, UNITS } from './core/dateUtils';
export type { DTimeType, DateTimeObject, IDiffTime } from './core/dateUtils';
export { default as numberUtils } from './core/numberUtils';
export { default as validationUtils } from './core/validationUtils';
export { default as asyncUtils } from './core/asyncUtils';
export { default as colorUtils, colorList, getColorByString, getRandomColor } from './core/colorUtils';
export { default as cryptoUtils, webCrypto, WebCrypto } from './core/cryptoUtils';
export { default as rsaUtils } from './core/rsaUtils';
export type { RSAHashAlgorithm } from './core/rsaUtils';
export {
  default as gpsUtils,
  calculateCenter,
  gcjEncrypt,
  gcjDecrypt,
  gcjDecryptExact,
  bdEncrypt,
  bdDecrypt
} from './core/gpsUtils';
export type { IGpsPoint } from './core/gpsUtils';
export {
  default as pageUtils,
  defTableData,
  defaultTableData,
  handleReqListParams
} from './core/pageUtils';
export { default as diffUtils } from './core/diffUtils';
export type { DiffData, ISplitDiffRow } from './core/diffUtils';
export { default as fileUtils } from './core/fileUtils';
export * from './core/fileUtils';
export { default as storageUtils } from './core/storageUtils';
export * as constants from './core/constants';
export type { ITablePage } from './core/pageUtils';
export type { FileUpload2Fun, IFileObjVoBase, IUploadRef, IAsyncTaskScheduleVo } from './core/constants';

// 浏览器专用工具函数
export { default as domUtils } from './browser/domUtils';
export { default as cookieUtils } from './browser/cookieUtils';
export { default as urlUtils } from './browser/urlUtils';
export { default as imageUtils } from './browser/imageUtils';

// 请求工具函数
export { default as request } from './request';
export * from './request';

// UniApp 工具函数
export * from './uniapp';

// UmiJS 工具函数
export * from './umijs';

// Form 工具函数
export * from './form';

// 类型定义
export * from './types';

// 版本信息
export const version = '1.0.0';