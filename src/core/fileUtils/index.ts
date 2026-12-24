/** 文件后缀 -> MIME 类型映射表 */
export const fileMIMEObj: Record<string, string> = {
  txt: 'text/plain',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  tar: 'application/x-tar',
  zip: 'application/zip',
  mp3: 'audio/mpeg',
  wav: 'audio/x-wav',
  bmp: 'image/bmp',
  png: 'image/png',
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  css: 'text/css',
  htm: 'text/html',
  html: 'text/html',
  js: 'application/x-javascript',
  log: 'text/plain',
  svg: 'image/svg+xml',
  flv: 'application/octet-stream',
  f4v: 'application/octet-stream',
  mp4: 'video/mp4',
  ogv: 'video/ogg',
  webm: 'video/webm',
  svf: 'image/vnd',
  tad: 'application/octet-stream',
  json: 'application/json',
  jsom: 'application/json',
  xla: 'application/vnd.ms-excel',
  xlc: 'application/vnd.ms-excel',
  xlm: 'application/vnd.ms-excel',
  xls: 'application/vnd.ms-excel',
  xlt: 'application/vnd.ms-excel',
  xlw: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.ms-excel'
};

/**
 * 根据文件后缀获取 MIME 类型（兼容前导点与大写）
 */
export const fileMIME = (suffix: string): string => {
  if (!suffix || typeof suffix !== 'string') {
    return '';
  }
  const normalized = suffix.replace(/^\./, '').toLowerCase();
  return fileMIMEObj[normalized] || '';
};

/**
 * 根据 MIME 类型反查文件后缀
 */
export const getFileSuffix = (mime: string): string => {
  let suffix = '';
  Object.keys(fileMIMEObj).forEach(key => {
    if (fileMIMEObj[key] === mime) {
      suffix = key;
    }
  });
  return suffix;
};

/**
 * 触发浏览器下载 Blob（非浏览器环境安全跳过）
 */
export const downloadBlob = (blob: Blob, fileName: string): void => {
  if (typeof document === 'undefined' || typeof window === 'undefined' || !window.URL) {
    return;
  }
  const downloadElement = document.createElement('a');
  const href = window.URL.createObjectURL(blob);
  downloadElement.href = href;
  downloadElement.download = fileName;
  downloadElement.style.display = 'none';
  document.body.appendChild(downloadElement);
  downloadElement.click();
  document.body.removeChild(downloadElement);
  window.URL.revokeObjectURL(href);
};

/**
 * 调用下载接口并将响应 Blob 保存为本地文件
 */
export const downloadFileUtil = (
  downloadFile: (params: { fileid: string }) => Promise<BlobPart>,
  fileid: string,
  name: string,
  suffix: string,
  alias?: string
): Promise<void> => {
  const getName = alias ? `${name}_${alias}` : name;
  const mime = fileMIME(suffix);
  return downloadFile({ fileid }).then((res: BlobPart) => {
    const blob = new Blob([res], { type: mime ? `${mime};charset=utf-8` : 'application/octet-stream' });
    downloadBlob(blob, getName);
  });
};

export const base64toFile = (base64Str: string): File => {
  const arr = base64Str.split(',');
  const fileType = arr[0].match(/:(.*?);/)![1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], `screenshot${Date.now()}.png`, { type: fileType });
};

export const getFileData = (data: Blob): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(data);
  });
};

export const blobToDataURL = (blob: File | Blob, cb: (base64: string) => void): void => {
  const reader = new FileReader();
  reader.onload = evt => cb(evt.target?.result as string);
  reader.readAsDataURL(blob);
};

export const getFileType = (name: string): string => {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1) : '';
};

export const openUrlDown = (url: string): void => {
  if (typeof window === 'undefined') return;
  const downloadUrl = `${url + (url.indexOf('?') > -1 ? '&' : '?')}response-content-disposition=attachment`;
  window.open(downloadUrl);
};

export const buildUploadObj = (objList: any[], type: any) =>
  objList.map(item => ({ type, fileid: item.fileid }));

export const downFile = (fileObj: BlobPart, fileName: string, fileType: string): void => {
  const mime = fileMIME(fileType);
  const blob = new Blob([fileObj], { type: mime ? `${mime};charset=utf-8` : 'application/octet-stream' });
  downloadBlob(blob, fileName);
};

export const urlToBlob = (
  url: string,
  callback?: (progress: number, loaded: number, total: number) => void
): Promise<Blob> => {
  return new Promise<Blob>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.responseType = 'blob';
    xhr.addEventListener('progress', evt => {
      if (evt.total > 0) {
        callback?.((evt.loaded / evt.total) * 100, evt.loaded, evt.total);
      }
    });
    xhr.onload = () => resolve(xhr.response);
    xhr.onerror = () => reject(new Error('urlToBlob failed'));
    try {
      xhr.send();
    } catch (e) {
      reject(e);
    }
  });
};

export const downloadUrl = async (
  url: string,
  newFileName: string,
  callback?: (progress: number, loaded: number, total: number) => void
): Promise<void> => {
  const blob = await urlToBlob(url, callback);
  downloadBlob(blob, newFileName);
};

export const exportToCSV = (headers: string[], data: any[], filename = 'data.csv'): void => {
  const csvHeaders = headers.join(',');
  const csvRows = data.map(row =>
    headers
      .map(header => {
        const cell = row[header] !== undefined ? row[header] : '';
        return cell ? `"${cell.toString().replace(/"/g, '""')}"` : '';
      })
      .join(',')
  );
  const csvContent = [csvHeaders, ...csvRows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
};

export const fileUtils = {
  /**
   * 判断是否为图片文件
   * @param filename 文件名
   * @returns 是否为图片文件
   */
  isImageFile(filename: string): boolean {
    const rgx = '(JPEG|jpeg|JPG|jpg|gif|GIF|HEIC|heic|BMP|bmp|PNG|png)$';
    const re = new RegExp(rgx, 'i');
    const fileExt = filename.replace(/.+\./, '');
    return re.test(fileExt);
  },
  fileMIME,
  getFileSuffix,
  downloadBlob,
  downloadFileUtil,
  base64toFile,
  getFileData,
  blobToDataURL,
  getFileType,
  openUrlDown,
  buildUploadObj,
  downFile,
  urlToBlob,
  downloadUrl,
  exportToCSV
};

export default fileUtils;
/** 文档类文件后缀 */
export const docSuffix: string[] = ['doc', 'docx', 'dot', 'dotx', 'docm', 'dotm', 'rtf'];

/** PDF 文件后缀 */
export const pdfSuffix: string[] = ['pdf', 'PDF', 'Pdf'];

/** 表格类文件后缀 */
export const exclSuffix: string[] = ['xlsx', 'xls'];

/** 演示文稿类文件后缀 */
export const pptSuffix: string[] = ['ppt', 'pptx'];

export * from './fileUpload2Usage';
export { default as fileUpload2Usage } from './fileUpload2Usage';
export * from './markdownMedia';
