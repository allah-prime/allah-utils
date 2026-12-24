/**
 * 日期工具函数
 */

import dayjs, { Dayjs } from "dayjs";
import duration from "dayjs/plugin/duration";

dayjs.extend(duration);

export const UNITS = {
  年: 31557600000,
  月: 2629800000,
  天: 86400000,
  小时: 3600000,
  分钟: 60000,
  秒: 1000
};

export type DTimeType = 'day' | 'hours' | 'minutes' | 'seconds';

export interface IDiffTime {
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
  string: string;
  isEnd: boolean;
  value: number;
}

export interface DateTimeObject {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hours: number;
  minutes: number;
  time: string;
  yearStr: string;
  monthStr: string;
  dayStr: string;
  weekdayStr: string;
  dateStr: string;
  fullDateStr: string;
  timeStr: string;
  yearChinese: string;
  monthChinese: string;
  dayChinese: string;
  dateChinese: string;
  fullDateChinese: string;
  timeChinese: string;
}

/**
 * 日期工具对象
 */
const dateUtils = {
  /**
   * 格式化日期
   * @param date 日期对象或时间戳
   * @param format 格式字符串，如 'YYYY-MM-DD HH:mm:ss'
   * @returns 格式化后的日期字符串
   */
  formatDate(date: Date | number | string, format = 'YYYY-MM-DD HH:mm:ss'): string {
  if (!date) return '未知';
    return dayjs(date).format(format);
  },

  /**
   * 获取相对时间描述
   * @param date 日期对象或时间戳
   * @returns 相对时间描述，如 '2小时前'
   */
  timeAgo(date: Date | number | string): string {
    const now = dayjs();
    const target = dayjs(date);
    const diff = now.diff(target);

    const minute = 60 * 1000;
    const hour = minute * 60;
    const day = hour * 24;
    const month = day * 30;
    const year = day * 365;

    if (diff < minute) {
      return '刚刚';
    } else if (diff < hour) {
      return `${Math.floor(diff / minute)}分钟前`;
    } else if (diff < day) {
      return `${Math.floor(diff / hour)}小时前`;
    } else if (diff < month) {
      return `${Math.floor(diff / day)}天前`;
    } else if (diff < year) {
      return `${Math.floor(diff / month)}个月前`;
    }
    return `${Math.floor(diff / year)}年前`;
  },

  /**
   * 添加时间
   * @param date 日期对象或时间戳
   * @param amount 数量
   * @param unit 单位：'years' | 'months' | 'days' | 'hours' | 'minutes' | 'seconds'
   * @returns 新的日期对象
   */
  addTime(
    date: Date | number | string,
    amount: number,
    unit: 'years' | 'months' | 'days' | 'hours' | 'minutes' | 'seconds'
  ): Date {
    const unitMap = {
      years: 'year',
      months: 'month',
      days: 'day',
      hours: 'hour',
      minutes: 'minute',
      seconds: 'second'
    } as const;

    return dayjs(date).add(amount, unitMap[unit]).toDate();
  },

  /**
   * 获取日期范围的开始和结束
   * @param date 日期对象或时间戳
   * @param unit 单位：'day' | 'week' | 'month' | 'year'
   * @returns 包含开始和结束日期的对象
   */
  getDateRange(
    date: Date | number | string,
    unit: 'day' | 'week' | 'month' | 'year'
  ): { start: Date; end: Date } {
    const d = dayjs(date);
    
    const start = d.startOf(unit).toDate();
    const end = d.endOf(unit).add(1, 'millisecond').toDate();

    return { start, end };
  },

  /**
   * 判断是否为同一天
   * @param date1 日期1
   * @param date2 日期2
   * @returns 是否为同一天
   */
  isSameDay(date1: Date | number | string, date2: Date | number | string): boolean {
    return dayjs(date1).isSame(dayjs(date2), 'day');
  },

  /**
   * 判断是否为闰年
   * @param year 年份
   * @returns 是否为闰年
   */
  isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  },

  /**
   * 获取月份天数
   * @param year 年份
   * @param month 月份（0-11）
   * @returns 天数
   */
  getDaysInMonth(year: number, month: number): number {
    return dayjs().year(year).month(month).daysInMonth();
  },

  /**
   * 获取最近几年的年份选项
   * @param num 几年？默认三年（向上取）
   * @returns 年份选项数组
   */
  getYearOptions(num: number = 3): Array<{ id: number; text: number }> {
    const yearList: Array<{ id: number; text: number }> = [];
    const currentYear = dayjs().year();
    for (let i = 0; i < num; i += 1) {
      const year = currentYear + i;
      yearList.push({
        id: year,
        text: year
      });
    }
    return yearList;
  },

  /**
   * 获取最近几年的年份选项（向下取）
   * @param num 几年？默认三年（向下取）
   * @returns 年份选项数组
   */
  getPastYearOptions(num: number = 3): Array<{ id: number; text: number }> {
    const yearList: Array<{ id: number; text: number }> = [];
    const currentYear = dayjs().year();
    for (let i = 0; i < num; i += 1) {
      const year = currentYear - i;
      yearList.push({
        id: year,
        text: year
      });
    }
    return yearList;
  },

  /**
   * 格式化时间显示
   * @param timestamp 时间戳（字符串或数字）
   * @returns 格式化后的时间显示字符串
   */
  formatTime(timestamp: string | number): string {
    const date = dayjs(timestamp);
    const now = dayjs();
    const diff = now.diff(date);

    // 小于1分钟
    if (diff < 60 * 1000) {
      return '刚刚';
    }

    // 小于1小时
    if (diff < 60 * 60 * 1000) {
      return `${Math.floor(diff / (60 * 1000))}分钟前`;
    }

    // 小于1天
    if (diff < 24 * 60 * 60 * 1000) {
      return `${Math.floor(diff / (60 * 60 * 1000))}小时前`;
    }

    // 小于7天
    if (diff < 7 * 24 * 60 * 60 * 1000) {
      return `${Math.floor(diff / (24 * 60 * 60 * 1000))}天前`;
    }

    // 超过7天显示具体日期
    return date.format('M月D日 HH:mm');
  },

  /**
   * 根据当前的时间，来生成是凌晨、早上、中午、下午、晚上，返回对应的字符串
   */
  getDayTimeStr: (date: Dayjs = dayjs()) => {
    const hour = date.hour();
    if (hour >= 0 && hour < 6) {
      return '凌晨';
    } else if (hour >= 6 && hour < 12) {
      return '上午';
    } else if (hour >= 12 && hour < 14) {
      return '中午';
    } else if (hour >= 14 && hour < 18) {
      return '下午';
    } else if (hour >= 18 && hour < 24) {
      return '晚上';
    }
    return '';
  },

  /**
   * 安全格式化日期
   *
   * @param date - 要格式化的日期，可以是字符串、数字、Date 对象或 dayjs 对象
   * @param format - 输出的日期格式，默认为 "YYYY-MM-DD"
   * @returns 格式化后的日期字符串；如果输入无效，则返回 "-"
   *
   * @example
   * safeFormat("2025-09-20") // "2025-09-20"
   * safeFormat("2025-13-40") // "-"
   * safeFormat(new Date(), "YYYY/MM/DD HH:mm") // "2025/09/20 16:30"
   */
  safeFormat: (date: any, format = 'YYYY-MM-DD'): string => {
    if (date === null || date === undefined || date === '') {
      return '-';
    }
    const d = dayjs(date);
    return d.isValid() ? d.format(format) : '-';
  },

  /**
   * 安全格式化时间
   */
  safeFormatTime: (date: any, format = 'YYYY-MM-DD HH:mm:ss'): string => {
    return dateUtils.safeFormat(date, format);
  },

  /**
   * 格式化日期范围显示
   * 将开始时间和结束时间格式化为范围显示
   * @param startTime 开始时间
   * @param endTime 结束时间
   * @returns 格式化后的日期范围字符串
   */
  formatDateRange: (startTime?: string, endTime?: string) => {
    const start = dateUtils.safeFormat(startTime);
    const end = dateUtils.safeFormat(endTime);

    if (start === '-' && end === '-') {
      return '-';
    } else if (start === '-') {
      return `至 ${end}`;
    } else if (end === '-') {
      return `${start} 至 -`;
    }
    return `${start} - ${end}`;
  },
  /**
   * 生成开始时间和结束时间字符串
   */
  getStartEndTimeStr: (
    date: (Dayjs | string | number | undefined)[],
    type: 'time' | 'day' | 'auto' = 'auto'
  ): { startDay: string | undefined; endDay: string | undefined } => {
    const res: { startDay: string | undefined; endDay: string | undefined } = {
      startDay: undefined,
      endDay: undefined
    };
    if (!date) {
      return res;
    }
    if (date[0]) {
      res.startDay = dayjs(date[0]).format(type === 'auto' ? templateObj.start : templateObj[type]);
    }
    if (date[1]) {
      res.endDay = dayjs(date[1]).format(type === 'auto' ? templateObj.end : templateObj[type]);
    }
    return res;
  },
  /**
   * 生成开始时间和结束时间时间戳
   */
  getStartEndTimeUnix: (
    date: (Dayjs | string | number | undefined)[]
  ): { startDay: number | undefined; endDay: number | undefined } => {
    const res: { startDay: number | undefined; endDay: number | undefined } = {
      startDay: undefined,
      endDay: undefined
    };
    if (!date) {
      return res;
    }
    if (date[0]) {
      res.startDay = dayjs(date[0]).unix() * 1000;
    }
    if (date[1]) {
      res.endDay = dayjs(date[1]).unix() * 1000;
    }
    return res;
  },
  /**
   * 语义化时间（今天/昨天）
   */
  latelyTime(milliseconds: number, date: Date): string {
    const time = date.getTime();
    const newDate = new Date(time - milliseconds);
    const hour = newDate.getHours() < 10 ? `0${newDate.getHours()}` : newDate.getHours();
    const minute = newDate.getMinutes() < 10 ? `0${newDate.getMinutes()}` : newDate.getMinutes();
    if (newDate.getDay() === date.getDay()) {
      if (milliseconds > UNITS['小时']) {
        return `${Math.floor(milliseconds / UNITS['小时'])}小时前`;
      }
      if (milliseconds > UNITS['分钟']) {
        return `${Math.floor(milliseconds / UNITS['分钟'])}分钟前`;
      }
      return '刚刚';
    }
    return `昨天${hour}:${minute}`;
  },

  /**
   * 计算时间差并返回中文倒计时字符串
   */
  diffTimeStr2(endDay: Dayjs, type: 1 | 2 | 3 | 4 = 1, defStr = '已结束'): string {
    const diffDay = dayjs.duration(endDay.unix() * 1000 - dayjs().unix() * 1000);
    const day = diffDay.days();
    const hours = diffDay.hours();
    const minutes = diffDay.minutes();
    const seconds = diffDay.seconds();
    let diffStr = '';
    if (day > 0 && type >= 1) diffStr = `${day}天`;
    if (hours > 0 && type >= 2) diffStr = `${diffStr}${hours}小时`;
    if (minutes > 0 && type >= 3) diffStr = `${diffStr}${minutes}分钟`;
    if (seconds > 0 && type >= 4) diffStr = `${diffStr}${seconds}秒`;
    return diffStr || defStr;
  },

  /**
   * 计算时间差对象
   */
  diffTimeObj(endDay: Dayjs, type: DTimeType): IDiffTime {
    const diffObj: IDiffTime = {} as IDiffTime;
    const diff = endDay.diff(dayjs(), type, true);
    diffObj.isEnd = diff <= 0;
    switch (type) {
      case 'day':
        diffObj.value = Math.floor(diff);
        diffObj.string = `${Math.floor(diff)}天`;
        break;
      case 'hours':
        diffObj.value = Math.floor(diff * 24);
        diffObj.string = `${Math.floor(diff * 24)}小时`;
        break;
      case 'minutes':
        diffObj.value = Math.floor(diff * 24 * 60);
        diffObj.string = `${Math.floor(diff * 24 * 60)}分钟`;
        break;
      case 'seconds':
        diffObj.value = Math.floor(diff * 24 * 60 * 60);
        diffObj.string = `${Math.floor(diff * 24 * 60 * 60)}秒`;
        break;
      default:
        break;
    }
    return diffObj;
  },

  /**
   * 解析中文日期字符串，例如 "2025年9月20日"
   */
  parseChineseDate(dateStr: string): Dayjs | null {
    const dateRegex = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/;
    const match = dateStr.match(dateRegex);
    if (!match) return null;
    const [, year, month, day] = match;
    return dayjs(`${year}-${month}-${day}`);
  },

  /**
   * 将日期拆分为普通与纯中文格式对象
   */
  parseDateToTimeObj(date: string | number | Date): DateTimeObject {
    const dayjsDate = dayjs(date);
    const year = dayjsDate.year();
    const month = dayjsDate.month() + 1;
    const day = dayjsDate.date();
    const weekday = dayjsDate.day();
    const hours = dayjsDate.hour();
    const minutes = dayjsDate.minute();
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const numToChinese = (num: number) => {
      const units = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
      if (num < 10) return units[num];
      if (num < 20) return `十${num === 10 ? '' : units[num - 10]}`;
      if (num < 100) {
        return `${units[Math.floor(num / 10)]}十${num % 10 === 0 ? '' : units[num % 10]}`;
      }
      return num.toString();
    };
    const yearChinese = year
      .toString()
      .split('')
      .map(n => numToChinese(Number(n)))
      .join('');
    const monthChinese = numToChinese(month);
    const dayChinese = numToChinese(day);
    return {
      year,
      month,
      day,
      weekday,
      hours,
      minutes,
      time: dayjsDate.format('HH:mm'),
      yearStr: `${year}年`,
      monthStr: `${month}月`,
      dayStr: `${day}日`,
      weekdayStr: weekdays[weekday],
      dateStr: `${year}年${month}月${day}日`,
      fullDateStr: `${year}年${month}月${day}日 ${weekdays[weekday]}`,
      timeStr: dayjsDate.format('HH:mm'),
      yearChinese: `${yearChinese}年`,
      monthChinese: `${monthChinese}月`,
      dayChinese: `${dayChinese}日`,
      dateChinese: `${yearChinese}年${monthChinese}月${dayChinese}日`,
      fullDateChinese: `${yearChinese}年${monthChinese}月${dayChinese}日 ${weekdays[weekday]}`,
      timeChinese: `${numToChinese(hours)}时${numToChinese(minutes)}分`
    };
  },

  /**
   * 等待延迟x秒
   */
  delay: (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
};

export const templateObj = {
  day: 'YYYY-MM-DD',
  time: 'YYYY-MM-DD HH:mm:ss',
  start: 'YYYY-MM-DD 00:00:00',
  end: 'YYYY-MM-DD 23:59:59'
};

export default dateUtils;