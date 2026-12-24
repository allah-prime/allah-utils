/**
 * 核心工具函数库
 * 统一导出所有工具对象
 */

import arrayUtils from './arrayUtils';
import stringUtils from './stringUtils';
import objectUtils from './objectUtils';
import numberUtils from './numberUtils';
import colorUtils from './colorUtils';
import dateUtils from './dateUtils';
import diffUtils from './diffUtils';
import fileUtils from './fileUtils';
import cryptoUtils, { webCrypto } from './cryptoUtils';
import rsaUtils from './rsaUtils';
import gpsUtils from './gpsUtils';
import pageUtils from './pageUtils';
import storageUtils from './storageUtils';
import asyncUtils, { AsyncQueue } from './asyncUtils';
import * as constants from './constants';
import validationUtils from './validationUtils';

export { colorList, getColorByString, getRandomColor } from './colorUtils';
export {
  fileMIME,
  getFileSuffix,
  downloadBlob,
  downloadFileUtil,
  fileMIMEObj,
  base64toFile,
  getFileData,
  blobToDataURL,
  getFileType,
  openUrlDown,
  buildUploadObj,
  downFile,
  urlToBlob,
  downloadUrl,
  exportToCSV,
  pptSuffix
} from './fileUtils';
export { calculateCenter, gcjEncrypt, gcjDecrypt, gcjDecryptExact, bdEncrypt, bdDecrypt } from './gpsUtils';
export type { IGpsPoint } from './gpsUtils';
export type { DTimeType, DateTimeObject, IDiffTime } from './dateUtils';
export { webCrypto, webCrypto as WebCrypto } from './cryptoUtils';
export type { DiffData, ISplitDiffRow } from './diffUtils';
export { AhPermissionEnum, EPermissionEnum } from './constants';

/**
 * 默认导出所有工具对象的集合
 */
export default {
  arrayUtils,
  stringUtils,
  objectUtils,
  numberUtils,
  dateUtils,
  diffUtils,
  fileUtils,
  cryptoUtils,
  webCrypto,
  rsaUtils,
  gpsUtils,
  pageUtils,
  storageUtils,
  asyncUtils,
  colorUtils,
  validationUtils,
  AsyncQueue,
  constants
};