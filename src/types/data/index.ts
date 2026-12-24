import type { Dayjs } from "dayjs";

/**
 * 由id和text组成的选项
 */
export interface IOptions2 {
  /**
   * 文本
   */
  text: any;
  /**
   * 值
   */
  id: any;
  /**
   * 判断类型
   */
  type?: string;
  remark?: string;
  /**
   * 循环用的key，不一定有值，需要和后端确认！
   */
  key?: string;
}


/**
 * 初始筛选
 */
export interface IBaseFilter {
  /**
   * 搜索的关键词
   */
  keyword?: string;
  /**
   * 开始日期
   */
  startDay?: string | Dayjs;
  startDayStr?: string | Dayjs;
  /**
   * 结束日期
   */
  endDay?: string | Dayjs;
  endDayStr?: string | Dayjs;
  /**
   * 页码
   */
  pageNum?: number;
  /**
   * 时间 -  除开始时间和结束时间外 其他的可以这么传
   */
  time?: string[] | Dayjs[];
  /**
   * 创建 时间
   */
  creTimeArr?: string[];
  /**
   * 更新 时间
   */
  updateTimeArr?: string[];
  /**
   * 单页文件大小，最大不超过20
   */
  pageSize?: number;
  /**
   * 当前页数
   */
  current?: number;
  /**
   * 排序，传递一个字段，和一个是否升序的布尔值
   */
  sort?: Record<string, boolean>;
  /**
   * 地区码
   */
  adminCode?: string;
  /**
   * 门店 id
   */
  shopId?: string;
}

export const defBaseFilter: IBaseFilter = {
  keyword: undefined,
  startDay: undefined,
  endDay: undefined,
  pageNum: 1,
  pageSize: 10,
  current: 1,
  sort: undefined,
  adminCode: undefined
}

/**
 * 由label和value和key组成的选项
 */
export interface IOptions61<T> {
  label: string;
  value: T;
  key: string;
}


/**
 * 由label和value和checked和disabled组成的选项
 */
export interface IOptions<T, O = Record<string, any>, K = string | number | bigint> {
  label: any;
  value: T;
  checked?: boolean;
  disabled?: boolean;
  text?: string;
  /**
   * 循环用的key，不一定有值，需要和后端确认！
   */
  key: K;
  /**
   * 颜色
   */
  color?: string;
  /**
   * 描述信息
   */
  description?: string;
  /**
   * 这个是为了兼容异步多级联动组件加上去的
   */
  loading?: boolean;
  /**
   * 额外的信息
   */
  other?: O;
  /**
   * 提示文本
   */
  tipText?: string;
}

/**
 * 数字有效性
 */
export type IValidityNum = 0 | 1;

/**
 * 天气
 */
export interface IWaterInfo {
  /**
   * 返回状态值为0或11：成功；0：失败
   */
  status: IValidityNum;
  /**
   * 返回结果总数目
   */
  count: number;

  /**
   * 返回的状态信息
   */
  info: string;

  /**
   * 返回状态说明,10000代表正确
   */
  infocode: string;

  /**
   * 实况天气数据信息
   */
  lives: IWaterLives[];
}


export interface IWaterLives {
  /**
   * 省份名
   */
  province: string;
  /**
   * 城市名
   */
  city: string;
  /**
   * 区域编码
   */
  adcode: string;
  /**
   * 天气现象（汉字描述）
   */
  weather: string;
  /**
   * 实时气温，单位：摄氏度
   */
  temperature: string;
  /**
   * 风向描述
   */
  winddirection: string;
  /**
   * 风力级别，单位：级
   */
  windpower: string;
  /**
   * 空气湿度
   */
  humidity: string;
  /**
   * 数据发布的时间
   */
  reporttime: string;
}


/**
 * antd的tree组件的节点数据
 */
export interface ITreeNode {
  title: string | any;
  label: string | any;
  key: string;
  value: string;
  /**
   * 父编码
   */
  pcode: string;
  /**
   * 是否是叶子节点 true 是叶子节点 false 不是叶子节点
   */
  isLeaf: boolean;
  other?: Record<string, any>;
  children?: ITreeNode[];
  loading?: boolean;
  disabled?: boolean;
}

/**
 * 由 label/value/key 等组成的通用选项（基础形态）

 */
export interface IOptions6<T, K = string | number | bigint> {
  label: any;
  value: T;
  checked?: boolean;
  disabled?: boolean;
  text?: string;
  /** 循环用的 key，不一定有值，需要和后端确认！ */
  key: K;
  /** 颜色 */
  color?: string;
}

/**
 * 带扩展信息的选项形态（兼容异步多级联动组件）
 */
export interface IOptions7<T, O = Record<string, any>, K = string | number | bigint>
  extends IOptions6<T, K> {
  /** 描述信息 */
  description?: string;
  /** 这是为了兼容异步多级联动组件加上去的 */
  loading?: boolean;
  /** 额外的信息 */
  other?: O;
  /** 提示文本 */
  tipText?: string;
}

/** 异步树节点（省级行政区划等树形数据） */
export interface IAntTreeNode {
  title: string | any;
  label: string | any;
  key: string;
  value: string;
  /** 父编码 */
  pcode: string;
  /** 是否是叶子节点 true 是叶子节点 false 不是叶子节点 */
  isLeaf: boolean;
  other?: Record<string, any>;
  children?: IAntTreeNode[];
  loading?: boolean;
  disabled?: boolean;
}

/** 权限枚举（统一从 core/constants/comm 导出，避免重复定义） */
export { AhPermissionEnum, EPermissionEnum } from '../../core/constants/comm';
import { AhPermissionEnum } from '../../core/constants/comm';

export type AhKey = string | number | bigint;

export interface IOptions1 {
  text: string;
  id: string;
  count?: number;
  key?: AhKey;
}

export interface IOptions3 {
  name: any;
  value: any;
  code: any;
  key?: string | number;
}

export interface IOptions4 {
  key: any;
  title: any;
}

export interface IOptions5 extends IOptions3 {
  pCode: any;
}

export interface IFileItem {
  fileid: string;
  filename: string;
  filepath: string;
  suffix: string;
  type?: string;
}

export interface IFileItem2 {
  fileId: string;
  fileName: string;
  filePath: string;
  suffix: string;
  type?: string;
}

export interface IFileObj2 {
  fileList: IFileItem[];
  typename: string;
}

export interface IVerInfo {
  verNum: string;
  sysName: string;
  sysType: string;
  upTime: number;
  content: string;
}

export interface IAllList {
  pushType: IOptions2[];
  reformWay: IOptions2[];
  stageOfBusiness: IOptions2[];
  objectType: IOptions2[];
}

export interface ISysTree {
  code: string;
  pcode: string;
  pCode: string;
  name: string;
  id?: string;
  nodeType?: 1 | 0 | '1' | '0';
  children?: ISysTree[];
}

export interface IWeCharTokenInfo {
  code: string;
  state: string;
}

export interface ISelectObj<T> {
  selectKeyList: string[];
  selectItemList: T[];
  type?: string;
}

export interface IDynamicData {
  key: string;
  user: string;
  active: string;
  content: string;
  time: string;
}

export type ITagOptDto = IOptions7<string> & {
  color?: string;
};

export type IValidityBool = true | false;

export const AhPermissionEnumOpts: IOptions7<number>[] = [
  { label: '公有', value: AhPermissionEnum.PUBLIC, key: AhPermissionEnum.PUBLIC },
  { label: '私有', value: AhPermissionEnum.PRIVATE, key: AhPermissionEnum.PRIVATE },
  { label: '登录后可以查看', value: AhPermissionEnum.LOGIN, key: AhPermissionEnum.LOGIN }
];

export const IValidityNumOpts: IOptions7<number>[] = [
  { label: '无效', value: 0, key: 0 },
  { label: '有效', value: 1, key: 1 }
];

export const IYesNoNumOpts: IOptions7<number>[] = [
  { label: '否', value: 0, key: 0 },
  { label: '是', value: 1, key: 1 }
];

export const IValidityBoolOpts: IOptions7<boolean>[] = [
  { label: '无效', value: false, key: 0 },
  { label: '有效', value: true, key: 1 }
];
