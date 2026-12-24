/**
 * Markdown / HTML / JSON 媒体资源地址处理
 * 保存前把富文本中的临时签 URL 替换为 cosKey，回显时再换签为可访问 URL
 */

export type IFileUrlType = { cosKey: string; type: 'server' | 'cos' };

export type IJsonContentNode = {
  type?: string;
  attrs?: { src?: string; [key: string]: unknown };
  content?: IJsonContentNode[];
};

export type IJsonDoc = {
  type: string;
  content?: IJsonContentNode[];
};

export type IUrlFileInfo = {
  name: string;
  suffix: string;
};

const mdImageUrlRegex = /!\[(.*?)\]\((.*?)\)/gm;
const mdUrlRegex = /(!\[(.*?)]\()(.*?)(\))/;
const htmlMediaTagRegex = /<(img|video|audio)\b[^>]*>/gi;
const htmlFileAnchorRegex = /<a\b[^>]*data-type=["']file["'][^>]*>/gi;
const srcAttrRegex = /\bsrc=['"]?([^'"\s>]+)['"]?/i;
const hrefAttrRegex = /\bhref=['"]?([^'"\s>]+)['"]?/i;

export const parseUrlPath = (url: string): IFileUrlType => {
  if (url.startsWith('http')) {
    const urlObj = new URL(url);
    if (url.indexOf('myqcloud.com') > -1) {
      return { cosKey: urlObj.pathname.replace(/^\//, ''), type: 'cos' };
    }
    return {
      cosKey: (urlObj.searchParams.get('cosKey') || urlObj.searchParams.get('fileId') || '') as string,
      type: 'server'
    };
  }
  return { cosKey: url, type: 'server' };
};

const collectHtmlMediaUrls = (html: string): string[] => {
  const urls: string[] = [];
  const pushFromMatch = (tag: string, attrReg: RegExp) => {
    const m = tag.match(attrReg);
    if (m?.[1]) urls.push(m[1]);
  };
  let match: RegExpExecArray | null;
  const mediaReg = new RegExp(htmlMediaTagRegex.source, 'gi');
  while ((match = mediaReg.exec(html)) !== null) {
    pushFromMatch(match[0], srcAttrRegex);
  }
  const fileReg = new RegExp(htmlFileAnchorRegex.source, 'gi');
  while ((match = fileReg.exec(html)) !== null) {
    pushFromMatch(match[0], hrefAttrRegex);
  }
  return urls;
};

const replaceUrlInContent = (content: string, oldUrl: string, newUrl: string): string => {
  if (!oldUrl || oldUrl === newUrl) return content;
  return content.split(oldUrl).join(newUrl);
};

export const getFileKeyListFromHtml = (html: string): IFileUrlType[] => {
  if (!html) return [];
  return collectHtmlMediaUrls(html).map(url => parseUrlPath(url));
};

export const getUrlFormMdImg = (urlTag: string): string => {
  if (!urlTag) return '';
  const urlObj = urlTag.match(mdUrlRegex);
  return urlObj ? urlObj[3] : '';
};

export const getAltFormMdImg = (urlTag: string): string => {
  if (!urlTag) return '';
  const urlObj = urlTag.match(mdUrlRegex);
  return urlObj ? urlObj[2] || '' : '';
};

export const getFileKeyListFromMarkdown = (markdown: string): IFileUrlType[] => {
  if (!markdown) return [];
  const urls: string[] = [];
  const mdReg = new RegExp(mdImageUrlRegex.source, 'gm');
  let matches: RegExpExecArray | null;
  while ((matches = mdReg.exec(markdown)) !== null) {
    urls.push(getUrlFormMdImg(matches[0]));
  }
  urls.push(...collectHtmlMediaUrls(markdown));
  return urls.filter(Boolean).map(url => parseUrlPath(url));
};

const defRrlVer = (src: string): boolean =>
  src.includes('cloud-service/api/file/cross') || src.includes('myqcloud.com');

export const updateHtmlImgUrl = (
  html: string,
  urlVer: (url: string) => boolean = defRrlVer
): string => {
  if (!html) return html;
  const urls = collectHtmlMediaUrls(html);
  for (const src of urls) {
    if (urlVer(src)) {
      const cosObj = parseUrlPath(src);
      if (cosObj.cosKey) {
        html = replaceUrlInContent(html, src, cosObj.cosKey);
      }
    }
  }
  return html;
};

export const infoHtmlImgUrl = async (
  html: string,
  urlReq: (key: string) => Promise<string>
): Promise<string> => {
  if (!html) return html;
  const urls = [...new Set(collectHtmlMediaUrls(html))];
  for (const src of urls) {
    if (!src.startsWith('http')) {
      const newUrl = await urlReq(src);
      if (newUrl) {
        html = replaceUrlInContent(html, src, newUrl);
      }
    }
  }
  return html;
};

const walkJsonMediaNodes = (
  nodes: IJsonContentNode[] | undefined,
  visitor: (node: IJsonContentNode) => void
) => {
  if (!nodes?.length) return;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'image' || node.type === 'file') visitor(node);
    if (node.content?.length) walkJsonMediaNodes(node.content, visitor);
  }
};

const isLocalFileSrc = (src: string): boolean => {
  let current = src.trim();
  for (let i = 0; i < 5; i += 1) {
    if (current.toLowerCase().startsWith('file:')) return true;
    let decoded = current;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return false;
    }
    if (decoded === current) return false;
    current = decoded;
  }
  return current.toLowerCase().startsWith('file:');
};

export const updateJsonImgUrl = (
  json: IJsonDoc,
  urlVer: (url: string) => boolean = defRrlVer
): IJsonDoc => {
  if (!json) return json;
  walkJsonMediaNodes(json.content, node => {
    const imgUrl = node.attrs?.src;
    if (imgUrl && urlVer(imgUrl)) {
      const { cosKey } = parseUrlPath(imgUrl);
      if (cosKey && node.attrs) node.attrs.src = cosKey;
    }
  });
  return json;
};

export const infoJsonImgUrl = async (
  json: IJsonDoc,
  urlReq: (key: string, bucket?: string) => Promise<string>,
  bucket?: string
): Promise<IJsonDoc> => {
  if (!json) return json;
  const tasks: Promise<void>[] = [];
  walkJsonMediaNodes(json.content, node => {
    const src = node.attrs?.src;
    if (!src || isLocalFileSrc(src)) return;
    let cosKey = '';
    try {
      cosKey = parseUrlPath(src).cosKey;
    } catch {
      return;
    }
    if (!cosKey) return;
    tasks.push(
      (async () => {
        try {
          const newUrl = await urlReq(cosKey, bucket);
          if (newUrl && node.attrs) node.attrs.src = newUrl;
        } catch {
          // 单张换签失败保留原 src
        }
      })()
    );
  });
  await Promise.all(tasks);
  return json;
};

export const updateMarkdownImgUrl = (
  markdown: string,
  urlVer: (url: string) => boolean = defRrlVer
): string => {
  if (!markdown) return markdown;
  const mdReg = new RegExp(mdImageUrlRegex.source, 'gm');
  const matches = [...markdown.matchAll(mdReg)];
  for (const match of matches) {
    const mdImg = match[0];
    const alt = match[1] || '';
    const imgUrl = match[2] || getUrlFormMdImg(mdImg);
    if (imgUrl && urlVer(imgUrl)) {
      const { cosKey } = parseUrlPath(imgUrl);
      if (cosKey) {
        markdown = markdown.replace(mdImg, `![${alt}](${cosKey})`);
      }
    }
  }
  return updateHtmlImgUrl(markdown, urlVer);
};

export const infoMarkdownImgUrl = async (
  markdown: string,
  urlReq: (key: string, bucket?: string) => Promise<string>,
  bucket?: string
): Promise<string> => {
  if (!markdown) return markdown;
  const mdReg = new RegExp(mdImageUrlRegex.source, 'gm');
  const matches = [...markdown.matchAll(mdReg)];
  for (const match of matches) {
    const mdImg = match[0];
    const alt = match[1] || '';
    const imgUrl = match[2] || getUrlFormMdImg(mdImg);
    if (!imgUrl) continue;
    if (!imgUrl.startsWith('http')) {
      const newUrl = await urlReq(imgUrl, bucket);
      if (newUrl) markdown = markdown.replace(mdImg, `![${alt}](${newUrl})`);
      continue;
    }
    const { cosKey } = parseUrlPath(imgUrl);
    if (cosKey && (imgUrl.includes('myqcloud.com') || imgUrl.includes('cloud-service/api/file/cross'))) {
      const newUrl = await urlReq(cosKey, bucket);
      if (newUrl) markdown = markdown.replace(mdImg, `![${alt}](${newUrl})`);
    }
  }
  return infoHtmlImgUrl(markdown, key => urlReq(key, bucket));
};

export const getFileNameFormUrl = (url: string): IUrlFileInfo => {
  const info: IUrlFileInfo = { name: '', suffix: '' };
  if (url) {
    const nameUrl = url.substring(url.lastIndexOf('/') + 1);
    const nameStr = nameUrl.split('?')[0];
    const index = nameStr.lastIndexOf('.');
    info.name = nameStr.substring(0, index);
    info.suffix = nameStr.substring(index + 1);
  }
  return info;
};
