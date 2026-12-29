import { buildNewFormItemPropsVer, resolveFormColumnRules, type IFormColumns } from '../form';

const makeRule = (event: string, fact: string, value: any) => ({
  event,
  all: [{ connect: 'start', fact, operator: 'eq', value, type: 'text' }]
});

describe('form rule mapping & fallback', () => {
  it('resolves default ahRules when no options are provided', () => {
    const col: IFormColumns = {
      title: '测试字段',
      dataIndex: 'test',
      ahRules: [makeRule('show', 'mode', 'a')]
    };
    expect(resolveFormColumnRules(col)).toHaveLength(1);
    expect(resolveFormColumnRules(undefined)).toEqual([]);
  });

  it('resolves mapped rulesKey and prefers resolveRules callback', () => {
    const mappedRule = makeRule('hide', 'mode', 'b');
    const customRule = makeRule('disable', 'mode', 'c');
    const col: IFormColumns = {
      title: '映射字段',
      dataIndex: 'mapped',
      customRules: [mappedRule],
      ahRules: []
    };

    expect(resolveFormColumnRules(col, { rulesKey: 'customRules' })).toEqual([mappedRule]);
    expect(
      resolveFormColumnRules(col, {
        rulesKey: 'customRules',
        resolveRules: () => [customRule]
      })
    ).toEqual([customRule]);
    // callback 返回空数组时回退到 rulesKey
    expect(
      resolveFormColumnRules(col, {
        rulesKey: 'customRules',
        resolveRules: () => []
      })
    ).toEqual([mappedRule]);
  });

  it('falls back to ahRules when mapped rulesKey is missing or empty', () => {
    const ahRule = makeRule('show', 'flag', '1');
    const col: IFormColumns = {
      title: '回退字段',
      dataIndex: 'fallback',
      customRules: [],
      ahRules: [ahRule]
    };
    expect(resolveFormColumnRules(col, { rulesKey: 'customRules' })).toEqual([ahRule]);
  });

  it('applies show/hide/disable/clear actions via custom rulesKey', () => {
    const showCol: IFormColumns = {
      title: '显示字段',
      dataIndex: 'showCol',
      customRules: [makeRule('show', 'kind', '1')]
    };
    expect(
      buildNewFormItemPropsVer({ value: { kind: '1' } }, showCol, { rulesKey: 'customRules' }).show
    ).toBe(true);

    const hideCol: IFormColumns = {
      title: '隐藏字段',
      dataIndex: 'hideCol',
      customRules: [makeRule('hide', 'kind', '2')]
    };
    expect(
      buildNewFormItemPropsVer({ value: { kind: '2' } }, hideCol, { rulesKey: 'customRules' }).show
    ).toBe(false);

    const disableCol: IFormColumns = {
      title: '禁用字段',
      dataIndex: 'disableCol',
      customRules: [makeRule('disable', 'kind', '3')]
    };
    expect(
      buildNewFormItemPropsVer({ value: { kind: '3' } }, disableCol, { rulesKey: 'customRules' })
        .disabled
    ).toBe(true);

    const clearCol: IFormColumns = {
      title: '清空字段',
      dataIndex: 'clearCol',
      initialValue: 'init',
      fieldProps: {},
      customRules: [makeRule('clear', 'kind', '4')]
    };
    expect(
      buildNewFormItemPropsVer({ value: { kind: '4' } }, clearCol, { rulesKey: 'customRules' })
        .initialValue
    ).toBeUndefined();
  });

  it('does not accidentally hide columns when rules arrays are empty', () => {
    const emptyAhCol: IFormColumns = {
      title: '空 ahRules',
      dataIndex: 'emptyAh',
      ahRules: []
    };
    const emptyCustomCol: IFormColumns = {
      title: '空 customRules',
      dataIndex: 'emptyCustom',
      customRules: []
    };

    expect(buildNewFormItemPropsVer({ value: {} }, emptyAhCol).show).toBe(true);
    expect(
      buildNewFormItemPropsVer({ value: {} }, emptyCustomCol, { rulesKey: 'customRules' }).show
    ).toBe(true);
  });
});
