import { applySort, nextSort, sortRows } from '../../src/lib/tableSort';

describe('nextSort', () => {
  it('새 열은 내림차순부터, 같은 열은 누를 때마다 방향을 바꾼다', () => {
    const first = nextSort(null, 'profit');
    expect(first).toEqual({ key: 'profit', direction: 'desc' });
    const second = nextSort(first, 'profit');
    expect(second).toEqual({ key: 'profit', direction: 'asc' });
    expect(nextSort(second, 'profit')).toEqual({ key: 'profit', direction: 'desc' });
    expect(nextSort(second, 'returnRate')).toEqual({ key: 'returnRate', direction: 'desc' });
  });
});

describe('sortRows', () => {
  const rows = [
    { id: 'a', v: 9 as number | null },
    { id: 'b', v: null },
    { id: 'c', v: 10 },
    { id: 'd', v: 9 },
    { id: 'e', v: NaN },
  ];
  const ids = (list: readonly { id: string }[]) => list.map((r) => r.id);

  it('숫자를 크기로 비교하고(문자열 순서 아님) 같은 값은 원래 순서를 지킨다', () => {
    expect(ids(sortRows(rows, (r) => r.v, 'desc'))).toEqual(['c', 'a', 'd', 'b', 'e']);
    expect(ids(sortRows(rows, (r) => r.v, 'asc'))).toEqual(['a', 'd', 'c', 'b', 'e']);
  });

  it('값이 없으면 방향과 상관없이 맨 뒤', () => {
    expect(ids(sortRows(rows, (r) => r.v, 'asc')).slice(-2)).toEqual(['b', 'e']);
    expect(ids(sortRows(rows, (r) => r.v, 'desc')).slice(-2)).toEqual(['b', 'e']);
  });

  it('문자열은 한국어 순서로 비교하고(한글이 영문보다 앞) 원본 배열은 바꾸지 않는다', () => {
    const names = [{ id: '삼성전자' }, { id: 'AAPL' }, { id: '가나' }];
    expect(ids(sortRows(names, (r) => r.id, 'asc'))).toEqual(['가나', '삼성전자', 'AAPL']);
    expect(ids(names)).toEqual(['삼성전자', 'AAPL', '가나']);
  });

  it('applySort는 정렬 상태가 없으면 원래 배열을 그대로 돌려준다', () => {
    expect(applySort(rows, null, { v: (r) => r.v })).toBe(rows);
    expect(ids(applySort(rows, { key: 'v', direction: 'desc' }, { v: (r) => r.v }))[0]).toBe('c');
  });
});
