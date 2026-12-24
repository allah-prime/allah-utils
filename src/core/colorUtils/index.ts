/**
 * 常用颜色
 */
const binColor = [
  '#5470c6',
  '#fd6f6f',
  '#7aad62',
  '#7ed3f4',
  '#91c7ae',
  '#ff915a',
  '#a868c5',
  '#fa541c',
  '#ffa940',
  '#ffc53d',
  '#d4b106',
  '#7cb305',
  '#08979c',
  '#1d39c4',
  '#eb2f96',
  '#ffdc60'
];

/** 基于 Unicode 分布使用的 32 色颜色表，用于首字取色与日志高亮 */
export const colorList = [
  '#2db7f5',
  '#87d068',
  '#108ee9',
  '#f50',
  '#e6f7ff',
  '#d4387e',
  '#ffc1a5',
  '#781db3',
  '#096de0',
  '#e79908',
  '#52c41a',
  '#fa8c16',
  '#eb2f96',
  '#13c2c2',
  '#722ed1',
  '#faad14',
  '#a0d911',
  '#2f54eb',
  '#f759ab',
  '#597ef7',
  '#9254de',
  '#36cfc9',
  '#ff7a45',
  '#ff85c0',
  '#b37feb',
  '#5cdbd3',
  '#69c0ff',
  '#95de64',
  '#ffd666',
  '#ff9c6e',
  '#85a5ff',
  '#adc6ff'
];

/**
 * 从 colorList 中随机获取一个颜色
 */
export const getRandomColor = (): string => {
  const random = Math.floor(Math.random() * colorList.length);
  return colorList[random];
};

/**
 * 根据字符串首字的 Unicode 码点返回固定颜色，首字相同则颜色相同
 */
export const getColorByString = (str: string): string => {
  if (!str || typeof str !== 'string') {
    return colorList[0];
  }
  const firstCharCode = str.charCodeAt(0);
  const index = firstCharCode % colorList.length;
  return colorList[index];
};

const colorUtils = {
  /**
   * 从颜色数组中获取颜色
   * @param index 颜色数组下标
   * @returns 颜色值
   */
  getColor(index: number): string {
    return binColor[index % binColor.length];
  },
  getRandomColor,
  getColorByString
};

export default colorUtils;
