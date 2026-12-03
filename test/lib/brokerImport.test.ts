import {
  brokerAccountBundles,
  brokerTradeRow,
  parseBrokerImport,
} from '../../src/lib/brokerImport';

/** trgetter GET /tr/kis 체결 한 건 그대로 */
const kis = {
  market: 'OVERSEAS',
  orderDate: '2026-01-05',
  orderTime: '223000',
  orderNo: '0000054321',
  side: 'BUY',
  symbol: 'AAPL',
  name: '애플',
  exchange: 'NASD',
  currency: 'USD',
  orderQuantity: '2',
  executedQuantity: '2',
  executedPrice: '190.5',
  executedAmount: '381',
};

/** trgetter GET /tr/kiwoom 거래 한 건 그대로 */
const kiwoom = {
  market: 'DOMESTIC',
  tradeDate: '2026-01-07',
  executionDate: '2026-01-05',
  tradeNo: '12',
  side: 'BUY',
  symbol: '005930',
  isinCode: 'KR7005930003',
  name: '삼성전자',
  quantity: '10',
  price: '70000',
  commission: '100',
};

describe('parseBrokerImport (한국투자증권)', () => {
  it('계좌별 응답을 계좌마다 그룹으로 나누고 백엔드가 읽는 필드만 남긴다', () => {
    const text = JSON.stringify([
      { accountNo: '111-01', transactionList: [kis] },
      { accountNo: '222-01', transactionList: [] },
      { accountNo: '333-01', transactionList: [{ ...kis, side: 'SELL' }] },
    ]);
    const result = parseBrokerImport('KOREA_INVESTMENT', text);
    if (!result.ok) throw new Error(result.error);
    expect(result.groups.map((g) => [g.index, g.accountNo, g.transactions.length])).toEqual([
      [0, '111-01', 1],
      [2, '333-01', 1],
    ]);
    expect(result.emptyAccountNos).toEqual(['222-01']);
    expect(result.groups[0].transactions[0]).toEqual({
      market: 'OVERSEAS',
      orderDate: '2026-01-05',
      orderNo: '0000054321',
      side: 'BUY',
      symbol: 'AAPL',
      exchange: 'NASD',
      currency: 'USD',
      executedQuantity: '2',
      executedPrice: '190.5',
    });
    expect(brokerAccountBundles(text)).toEqual([
      { index: 0, accountNo: '111-01', count: 1 },
      { index: 1, accountNo: '222-01', count: 0 },
      { index: 2, accountNo: '333-01', count: 1 },
    ]);
  });

  it('계좌가 하나뿐이거나 거래 배열이면 그룹 하나 (계좌 표 없음)', () => {
    const one = JSON.stringify([{ accountNo: '111-01', transactionList: [kis] }]);
    expect(brokerAccountBundles(one)).toBeNull();
    const parsed = parseBrokerImport('KOREA_INVESTMENT', one);
    expect(parsed.ok && parsed.groups.map((g) => [g.index, g.accountNo])).toEqual([[null, '111-01']]);
    const bare = parseBrokerImport('KOREA_INVESTMENT', JSON.stringify([kis]));
    expect(bare.ok && bare.groups.length).toBe(1);
  });

  it('빠진 값이나 틀린 형식은 계좌번호와 순번을 붙여 알린다', () => {
    const text = JSON.stringify([
      { accountNo: '111-01', transactionList: [kis] },
      { accountNo: '222-01', transactionList: [kis, { ...kis, executedPrice: '-1' }] },
    ]);
    expect(parseBrokerImport('KOREA_INVESTMENT', text)).toEqual({
      ok: false,
      error: '계좌 222-01의 2번째 거래의 executedPrice가 숫자가 아닙니다.',
    });
    expect(parseBrokerImport('KOREA_INVESTMENT', JSON.stringify([{ ...kis, symbol: ' ' }]))).toEqual({
      ok: false,
      error: '1번째 거래에 symbol이 없습니다.',
    });
    expect(parseBrokerImport('KOREA_INVESTMENT', '{')).toEqual({ ok: false, error: 'JSON 형식이 올바르지 않습니다.' });
    expect(parseBrokerImport('KOREA_INVESTMENT', '[]')).toEqual({ ok: false, error: '거래 목록이 비어 있습니다.' });
    expect(parseBrokerImport('KOREA_INVESTMENT', '{"list":[]}')).toEqual({
      ok: false,
      error: '거래 목록(transactionList 배열)을 찾을 수 없습니다.',
    });
  });

  it('미리보기 행: 주문일, 매매 구분이 없거나 수량이 0이면 제외 예상', () => {
    const row = brokerTradeRow('KOREA_INVESTMENT', { ...kis, executedQuantity: '2' });
    expect(row).toMatchObject({ date: '2026-01-05', side: 'buy', currency: 'USD', market: 'OVERSEAS · NASD', skipReason: null });
    expect(brokerTradeRow('KOREA_INVESTMENT', { ...kis, side: 'ETC' }).skipReason).toBe('매매 구분 없음');
    expect(brokerTradeRow('KOREA_INVESTMENT', { ...kis, executedQuantity: '0' }).skipReason).toBe('수량 또는 단가 없음');
    // 매도는 단가가 없어도 된다
    expect(brokerTradeRow('KOREA_INVESTMENT', { ...kis, side: 'SELL', executedPrice: null }).skipReason).toBeNull();
  });
});

describe('parseBrokerImport (키움증권)', () => {
  it('계좌 원소 하나를 그대로 받고 쓰지 않는 필드는 버린다', () => {
    const result = parseBrokerImport('KIWOOM', JSON.stringify({ accountNo: '5555', transactionList: [kiwoom] }));
    expect(result).toEqual({
      ok: true,
      emptyAccountNos: [],
      groups: [
        {
          index: null,
          accountNo: '5555',
          transactions: [
            {
              market: 'DOMESTIC',
              tradeDate: '2026-01-07',
              executionDate: '2026-01-05',
              tradeNo: '12',
              side: 'BUY',
              symbol: '005930',
              isinCode: 'KR7005930003',
              quantity: '10',
              price: '70000',
            },
          ],
        },
      ],
    });
  });

  it('tradeDate 형식이 틀리면 오류', () => {
    expect(parseBrokerImport('KIWOOM', JSON.stringify([{ ...kiwoom, tradeDate: '20260107' }]))).toEqual({
      ok: false,
      error: "1번째 거래의 tradeDate가 'YYYY-MM-DD' 형식이 아닙니다.",
    });
  });

  it('미리보기 날짜는 체결일 우선, 없으면 거래일자. ISIN이 없으면 제외 예상', () => {
    expect(brokerTradeRow('KIWOOM', kiwoom)).toMatchObject({ date: '2026-01-05', currency: 'KRW', skipReason: null });
    const us = { ...kiwoom, market: 'US', executionDate: null };
    expect(brokerTradeRow('KIWOOM', us)).toMatchObject({ date: '2026-01-07', currency: 'USD' });
    expect(brokerTradeRow('KIWOOM', { ...kiwoom, isinCode: null }).skipReason).toBe('종목을 찾을 수 없음');
    expect(brokerTradeRow('KIWOOM', { ...kiwoom, side: '주식배당' })).toMatchObject({
      side: 'other',
      sideText: '주식배당',
      skipReason: '매매 구분 없음',
    });
  });
});
