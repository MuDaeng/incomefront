import { filterBySecurity } from '../../src/lib/securityFilter';

const items = [
  { securityId: 'US0378331005', name: '애플', symbol: 'AAPL' },
  { securityId: 'KR7005930003', name: '삼성전자', symbol: '005930' },
  { securityId: 'KR7000660001', name: 'SK하이닉스' },
  { securityId: 'KR7069500007', name: null, symbol: null },
];
const names = (keyword: string) => filterBySecurity(items, keyword).map((i) => i.name);

describe('filterBySecurity', () => {
  it('검색어가 비어 있거나 공백뿐이면 전체를 그대로 돌려준다', () => {
    expect(filterBySecurity(items, '')).toBe(items);
    expect(filterBySecurity(items, '  ')).toBe(items);
  });

  it('종목명·심볼의 일부로 거르고 대소문자와 앞뒤 공백을 무시한다', () => {
    expect(names('삼성')).toEqual(['삼성전자']);
    expect(names('sk')).toEqual(['SK하이닉스']);
    expect(names(' aap ')).toEqual(['애플']);
    expect(names('0059')).toEqual(['삼성전자']);
  });

  it('securityId로는 거르지 않는다', () => {
    expect(names('US0378331005')).toEqual([]);
  });
});
