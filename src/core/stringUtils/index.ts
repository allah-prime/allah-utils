/**
 * 字符串工具函数
 */

import dateUtils from "./../dateUtils";
import urlUtils from "../../browser/urlUtils";

/**
 * 字符串工具对象
 */
const stringUtils = {
  /**
   * 首字母大写
   * @param str 输入字符串
   * @returns 首字母大写的字符串
   */
  capitalize(str: string): string {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  },

  /**
   * 驼峰命名转换
   * @param str 输入字符串
   * @returns 驼峰命名的字符串
   */
  toCamelCase(str: string): string {
    return str.replace(/[-_\s]+(.)?/g, (_, char) => char ? char.toUpperCase() : '');
  },

  /**
   * 短横线命名转换
   * @param str 输入字符串
   * @returns 短横线命名的字符串
   */
  toKebabCase(str: string): string {
    return str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  },

  /**
   * 下划线命名转换
   * @param str 输入字符串
   * @returns 下划线命名的字符串
   */
  toSnakeCase(str: string): string {
    return str.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
  },

  /**
   * 截断字符串
   * @param str 输入字符串
   * @param length 最大长度
   * @param suffix 后缀，默认为 '...'
   * @returns 截断后的字符串
   */
  truncate(str: string, length: number, suffix = '...'): string {
    if (str.length <= length) return str;
    return str.slice(0, length - suffix.length) + suffix;
  },

  /**
   * 移除字符串两端空白字符
   * @param str 输入字符串
   * @returns 处理后的字符串
   */
  trim(str: string): string {
    return str.replace(/^\s+|\s+$/g, '');
  },

  /**
   * 生成随机字符串
   * @param length 长度
   * @param chars 字符集，默认为字母数字
   * @returns 随机字符串
   */
  randomString(length: number, chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'): string {
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  },

  /**
   * 构建金额字符串
   * @param num 金额数值
   * @returns 金额字符串
   */
  buildMoneyStr(str: number | string): string {
    if (!str) return '0';
    str = str.toString();
    // 先找到小数点的位置
    let smallMoney = '';
    let money = '';
    if (str.indexOf('.') > 0) {
      smallMoney = str.substring(str.indexOf('.'));
      // 计算前面那部分的钱
      money = str.substring(0, str.indexOf('.'));
    } else {
      money = str;
    }
    let num = (money || 0).toString();
    let result = '';
    while (num.length > 3) {
      result = `,${num.slice(-3)}${result}`;
      num = num.slice(0, num.length - 3);
    }
    if (num) {
      result = num + result + smallMoney;
    }
    return result;
  },


  /**
   * 替换对象或者数组中的空值
   */
  replaceEmpty: (data: any, replaceStr: string = '-') => {
    if (data) {
      if (Array.isArray(data)) {
        data.forEach((item, index) => {
          // 只对对象进行处理
          if (typeof item === 'object') {
            data[index] = stringUtils.replaceEmpty(item, replaceStr);
          }
        });
      } else if (typeof data === 'object') {
        Object.keys(data).forEach(key => {
          // 不对时间进行处理
          if (key.includes('date') || key.includes('Date')) {
            // 使用安全的时间格式化
            data[key] = dateUtils.safeFormat(data[key]);
          } else if (key.includes('time') || key.includes('Time')) {
            // 使用安全的时间格式化
            data[key] = dateUtils.safeFormat(data[key], 'YYYY-MM-DD HH:mm:ss');
          } else if (data[key] === null || data[key] === undefined || data[key] === '') {
            data[key] = replaceStr;
          } else if (typeof data[key] === 'object') {
            data[key] = stringUtils.replaceEmpty(data[key], replaceStr);
          }
        });
      }
    }
    return data;
  },

  /**
   * 替换指定的字段为 -
   */
  replaceFieldsEmpty: (data: any, fields: string[], replaceStr: string = '-') => {
    if (data && fields && fields.length > 0) {
      fields.forEach(field => {
        if (data[field] === null || data[field] === undefined || data[field] === '') {
          data[field] = replaceStr;
        }
      });
    }
    return data;
  },

  /**
   * 判断参数是否存在（0 视为存在，空串视为不存在）
   */
  isExit: (str?: string | number) => {
    if (str === '') return false;
    if (str === 0) return true;
    return str;
  },

  /**
   * 将参数中的 null、undefined、'' 等属性移除
   */
  buildParamsNull: (params: any) => {
    const newParams: Record<string, any> = {};
    if (params) {
      Object.keys(params).forEach(key => {
        if (stringUtils.isExit(params[key])) {
          newParams[key] = params[key];
        }
      });
    }
    return newParams;
  },

  /**
   * 比较版本号（若 serV > locV 返回 true）
   */
  compareVer: (locV: string, serV: string): boolean => {
    if (locV && serV) {
      const arr1 = serV.split('.');
      const arr2 = locV.split('.');
      const minLength = Math.min(arr1.length, arr2.length);
      let position = 0;
      let diff = 0;
      while (
        position < minLength &&
        (diff = parseInt(arr1[position], 10) - parseInt(arr2[position], 10)) === 0
      ) {
        position++;
      }
      diff = diff !== 0 ? diff : arr1.length - arr2.length;
      return diff > 0;
    }
    return false;
  },

  /**
   * HTML 转义字符还原
   */
  escape2Html: (str: string): string => {
    const arrEntities: Record<string, string> = {
      lt: '<',
      gt: '>',
      nbsp: ' ',
      amp: '&',
      quot: '"'
    };
    return str.replace(/&(lt|gt|nbsp|amp|quot);/gi, (_all, t) => arrEntities[t]);
  },

  /**
   * Windows 路径分隔符归一化为 POSIX /
   */
  winPath: (path: string): string => {
    if (/^\\\\\?\\/.test(path)) return path;
    return path.replace(/\\/g, '/');
  },

  /**
   * 版本号指定位递增（1-based）
   */
  updateVersion: (version: string, index = 1): string => {
    const versionArr = version.split('.');
    const versionNum = parseInt(versionArr[index - 1], 10);
    versionArr[index - 1] = `${versionNum + 1}`;
    return versionArr.join('.');
  },

  /**
   * 替换 URL 的协议与域名
   */
  replaceUrlDomain: (url: string, domain: string): string => {
    if (url.indexOf('http') === 0) {
      return url.replace(/http(s)?:\/\/[^/]+/, domain);
    }
    return url;
  },

  /**
   * 替换富文本 HTML 中 img 的 src 域名并合并查询参数
   */
  htmlImgSrcReplace: (html: string, domain: string, extraParams?: Record<string, string>): string => {
    const reg = /<img.*?(?:>|\/>)/gi;
    const srcReg = /src=['"]?([^'"]*)['"]?/i;
    const arr = html.match(reg);
    if (arr) {
      for (let i = 0; i < arr.length; i++) {
        const src = arr[i].match(srcReg);
        if (src && src[1]) {
          const newSrc = stringUtils.replaceUrlDomain(src[1], domain);
          const urlParams = urlUtils.getUrlParams(newSrc);
          const newUrl = urlUtils.getUpdateUrl(newSrc, {
            ...urlParams,
            ...extraParams
          });
          html = html.replace(src[1], newUrl);
        }
      }
    }
    return html;
  },

  /**
   * 将字节数格式化为可读存储大小字符串
   */
  visualStorageStr: (limitStr: string | number): string => {
    const limit = Number(limitStr);
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let size = limit;
    let unitIndex = 0;
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }
    let sizeStr = size.toFixed(2);
    if (sizeStr.endsWith('.00')) {
      sizeStr = sizeStr.slice(0, -3);
    }
    return `${sizeStr}${units[unitIndex]}`;
  },

  /**
   * 将数字转为亿/万/千估值字符串
   */
  visualNumberStr: (text: string | number): string => {
    const num = Number(text);
    if (num >= 100000000) return `${(num / 100000000).toFixed(2)}亿`;
    if (num >= 10000) return `${(num / 10000).toFixed(2)}万`;
    if (num >= 1000) return `${(num / 1000).toFixed(2)}千`;
    return num.toString();
  },

  /**
   * 复制文本到剪切板（支持 Clipboard API 与 execCommand 降级）
   */
  copyToClipboard: async (text: string): Promise<void> => {
    if (typeof window !== 'undefined' && window.navigator && window.navigator.clipboard) {
      return navigator.clipboard.writeText(text);
    }
    if (typeof document === 'undefined') {
      return Promise.reject(new Error('Clipboard API is not available in this environment'));
    }
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.top = '0';
    textArea.style.left = '-9999px';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      const successful = document.execCommand('copy');
      if (!successful) {
        throw new Error('CopyToClipboard fallback failed');
      }
    } finally {
      document.body.removeChild(textArea);
    }
  },
};

export default stringUtils;