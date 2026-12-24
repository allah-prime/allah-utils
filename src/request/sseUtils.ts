/**
 * 将 SSE 文本数据格式化为对象或字符串
 *
 * 输入示例：
 *   "data: {\"type\": \"tips\", \"content\": \"正在思考\"}"
 * 或多行：
 *   "data: {\"a\":1\n"
 *    + "data: \"b\"}"
 *
 * 处理规则：
 * - 提取每一行以 `data:` 开头的内容并拼接
 * - 若结果看起来是对象 JSON（以 `{` 开头并以 `}` 结尾），则解析为对象
 * - 返回数组：每个 `data:` 行或每个对象片段为一个元素
 */
export const sseDefaultFormat = (data: any) => {
  if (data === null) return [];
  if (typeof data !== 'string') return Array.isArray(data) ? data : [data];

  const trimmed = data.trim();
  if (!trimmed) return [];

  const lines = trimmed.split(/\r?\n/);
  const dataLines = lines
    .filter(line => /^"?data:\s*/i.test(line))
    .map(line => line.replace(/^"?data:\s*/i, ''));

  if (dataLines.length > 0) {
    const result: any[] = [];
    for (const payload of dataLines) {
      let p = payload.trim();
      if (!p) continue;
      if (p.startsWith('"') && p.endsWith('"')) {
        p = p.slice(1, -1);
      } else if (p.endsWith('"') && p.startsWith('{')) {
        p = p.slice(0, -1);
      }
      if (p.startsWith('{') && p.endsWith('}')) {
        result.push(JSON.parse(p));
      } else {
        result.push(p);
      }
    }
    return result;
  }

  const result: any[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escape = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inString) {
      if (!escape && ch === '"') inString = false;
      escape = !escape && ch === '\\';
    } else if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0 && start !== -1) {
        const objStr = trimmed.slice(start, i + 1);
        result.push(JSON.parse(objStr));
        start = -1;
      }
    }
  }

  if (result.length > 0) return result;

  return trimmed.split(/\s+/).filter(Boolean);
};
