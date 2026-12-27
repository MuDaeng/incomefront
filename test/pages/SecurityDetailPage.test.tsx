import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { SecurityDetailPage } from '../../src/pages/SecurityDetailPage';
import {
  accountList,
  accounts,
  currentMonthBalance,
  dividendMetrics,
  purchases,
  soldPurchase,
  splitPurchases,
  stockSplits,
} from '../fixtures';
import { apiError, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const security = { id: 'KR7005930003', symbol: '005930', name: '삼성전자', currency: 'KRW' };

const setup = ({ accountsList = accounts, route = '/securities/KR7005930003' } = {}) => {
  mockApi({
    'GET /balance/purchases': purchases(),
    'GET /accounts': accountList(accountsList),
    'GET /daily-securities': { security, from: null, to: null, prices: [] },
    'GET /dividends': { security, months: [] },
    'GET /balance/dividend-metrics': dividendMetrics(),
    'PATCH /balance/purchases/account': undefined,
  });
  renderPage(<SecurityDetailPage />, { route, path: '/securities/:securityId' });
};

describe('SecurityDetailPage', () => {
  it('보유 수량은 계좌별 칩으로, 매수 내역은 행마다 계좌 칩으로 보여준다', async () => {
    setup();
    expect(await screen.findByText('토스 3')).toBeInTheDocument();
    expect(screen.getByText('키움 ISA 2')).toBeInTheDocument();
    expect(screen.getByText('토스')).toBeInTheDocument();
    expect(screen.getByText('키움 ISA')).toBeInTheDocument();
    expect(screen.queryByText('KR7005930003')).toBeNull();
  });

  it('계좌 이동은 현재 계좌를 빼고 고르게 하고, 고른 계좌로 이동 요청을 보낸다', async () => {
    setup();
    await screen.findByText('토스 3');
    // 첫 행 = 토스 계좌 매수분 (2026-02-03 #1)
    fireEvent.click(screen.getAllByRole('button', { name: '계좌 이동' })[0]);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '옮길 계좌' }));
    const option = await screen.findByRole('option', { name: '키움증권 · ISA' });
    // 현재 계좌(토스)는 옮길 곳에서 빠진다
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['키움증권 · ISA']);
    fireEvent.click(option);
    fireEvent.click(screen.getByRole('button', { name: '이동' }));

    await waitFor(() => expect(requestCalls('PATCH', '/balance/purchases/account')).toHaveLength(1));
    expect(requestCalls('PATCH', '/balance/purchases/account')[0].body).toEqual({
      securityId: 'KR7005930003',
      purchaseDate: '2026-02-03',
      sequence: 1,
      accountId: 2,
    });
  });

  it('옮길 다른 계좌가 없으면 계좌 관리 안내를 보여준다', async () => {
    setup({ accountsList: [accounts[0]] });
    await screen.findByText('토스 3');
    fireEvent.click(screen.getAllByRole('button', { name: '계좌 이동' })[0]);
    expect(await screen.findByText(/옮길 다른 계좌가 없습니다/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '이동' })).toBeDisabled();
  });

  it('URL의 계좌 필터를 매수 내역 요청에 넣는다', async () => {
    setup({ route: '/securities/KR7005930003?accountId=1' });
    await screen.findByText('토스 3');
    expect(requestCalls('GET', '/balance/purchases').at(-1)?.query).toEqual({
      securityId: 'KR7005930003',
      accountId: 1,
    });
  });

  const renderWithPrice = (history: ReturnType<typeof purchases>, closingPrice: string | null) => {
    const prices = closingPrice
      ? [{ date: '2026-12-16', openingPrice: closingPrice, closingPrice, highestPrice: closingPrice, lowestPrice: closingPrice }]
      : [];
    mockApi({
      'GET /balance/purchases': history,
      'GET /accounts': accountList(),
      'GET /daily-securities': { security: history.security, from: null, to: null, prices },
      'GET /dividends': { security: history.security, months: [] },
      'GET /balance/dividend-metrics': dividendMetrics(),
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
  };
  /** 매수 내역 표에서 그 매수일 줄의 칸 글자 */
  const cellsOf = (date: string) =>
    within(screen.getByText(date).closest('tr') as HTMLElement)
      .getAllByRole('cell')
      .map((c) => c.textContent);

  it('매수 내역 행마다 최신 종가 대비 수익금과 수익률을 보여주고, 판 매수분은 -로 둔다', async () => {
    const history = purchases();
    Object.assign(history.items[0], { price: '80000', purchaseAmount: '240000' });
    // 백엔드 배포 전 응답에는 saleKind 등 매도 필드가 없다
    history.items.push({ ...history.items[0], purchaseDate: '2026-01-05', saleDate: '2026-05-01', saleKind: undefined });
    renderWithPrice(history, '77000');

    expect(await screen.findByText('수익은 2026.12.16 종가 77,000원 기준')).toBeInTheDocument();
    // 3주 × (77,000 − 80,000), 2주 × (77,000 − 70,000)
    expect(cellsOf('2026.02.03').slice(5, 7)).toEqual(['-9,000원', '-3.75%']);
    expect(cellsOf('2026.03.04').slice(5, 7)).toEqual(['+14,000원', '+10.00%']);
    expect(cellsOf('2026.01.05').slice(5, 7)).toEqual(['-', '-']);
  });

  it('USD 종목의 매수분 수익금은 달러로 보여준다', async () => {
    const history = purchases({ security: { id: 'US0378331005', symbol: 'AAPL', name: '애플', currency: 'USD' } });
    Object.assign(history.items[0], { price: '200', purchaseAmount: '600' });
    renderWithPrice(history, '210.5');

    await screen.findByText('수익은 2026.12.16 종가 $210.50 기준');
    expect(cellsOf('2026.02.03').slice(5, 7)).toEqual(['+$31.50', '+5.25%']);
  });

  it('최근 한 달 시세가 없으면 그 전의 마지막 종가로 계산한다', async () => {
    const history = purchases();
    const bar = { openingPrice: '77000', closingPrice: '77000', highestPrice: '77000', lowestPrice: '77000' };
    mockApi({
      'GET /balance/purchases': history,
      'GET /accounts': accountList(),
      'GET /daily-securities': ({ query }: { query?: Record<string, unknown> }) => ({
        security: history.security,
        from: null,
        to: null,
        prices: query?.from ? [] : [{ date: '2026-01-02', ...bar, closingPrice: '1' }, { date: '2026-01-05', ...bar }],
      }),
      'GET /dividends': { security: history.security, months: [] },
      'GET /balance/dividend-metrics': dividendMetrics(),
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });

    expect(await screen.findByText('수익은 2026.01.05 종가 77,000원 기준')).toBeInTheDocument();
    expect(cellsOf('2026.02.03').slice(5, 7)).toEqual(['+21,000원', '+10.00%']);
  });

  it('최신 종가가 없으면 수익 칸은 -이고 기준 문구를 숨긴다', async () => {
    renderWithPrice(purchases(), null);
    await screen.findByText('토스 3');
    expect(cellsOf('2026.02.03').slice(5, 7)).toEqual(['-', '-']);
    expect(screen.queryByText(/^수익은/)).toBeNull();
  });

  it('회당 평균으로 계산한 배당 성장률은 그 기준을 함께 보여준다', async () => {
    const metrics = heldMetrics();
    mockApi({
      'GET /balance/purchases': purchases(),
      'GET /accounts': accountList(),
      'GET /daily-securities': { security, from: null, to: null, prices: [] },
      'GET /dividends': { security, months: [] },
      'GET /balance/dividend-metrics': metrics,
      // 원금 350,000 > 평가 335,000 + 누적배당 5,000 → 손실 10,000 / 연배당 1,190 → 101개월
      'GET /balance/monthly': monthlyFor('340000'),
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });

    expect(await screen.findByText('+6.79%')).toBeInTheDocument();
    expect(screen.getByText('상장 1년 미만 · 회당 평균 18.57원 → 19.83원')).toBeInTheDocument();
    expect(await screen.findByText(/지금 배당이면 약 8년 5개월 뒤/)).toBeInTheDocument();
    expect(screen.getByText('-10,000원')).toBeInTheDocument();
  });

  const renderWithMonthly = (monthly: unknown) => {
    mockApi({
      'GET /balance/purchases': purchases(),
      'GET /accounts': accountList(),
      'GET /daily-securities': { security, from: null, to: null, prices: [] },
      'GET /dividends': { security, months: [] },
      'GET /balance/dividend-metrics': heldMetrics(),
      'GET /balance/monthly': monthly,
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
  };

  it('배당 포함 손실이 없으면 원금 회복 자리에 안내 문구를 보여준다', async () => {
    renderWithMonthly(monthlyFor('380000'));
    expect(await screen.findByText(/배당 포함 손실이 없어요/)).toBeInTheDocument();
    expect(screen.getByText('+30,000원')).toBeInTheDocument();
    expect(screen.queryByText(/지금 배당이면/)).toBeNull();
  });

  it('월별 잔고 조회가 실패하면 원금 회복 자리에 오류 안내를 보여준다', async () => {
    renderWithMonthly(apiError(500, '월별 잔고 조회 실패'));
    expect(await screen.findByText('정보를 불러오지 못했어요. 월별 잔고 조회 실패')).toBeInTheDocument();
  });
});

describe('SecurityDetailPage 매도가', () => {
  const usdSecurity = { id: 'US0378331005', symbol: 'AAPL', name: '애플', currency: 'USD' as const };

  /** 날짜별 종가: 03-10은 71,000원, 그 뒤(오늘 포함)는 77,000원 */
  const dailyPrices = ({ query }: { query?: Record<string, unknown> }) => {
    const bar = (date: string, price: string) => ({
      date,
      openingPrice: price,
      closingPrice: price,
      highestPrice: price,
      lowestPrice: price,
    });
    const to = (query?.to as string | undefined) ?? '9999-12-31';
    const prices = [bar('2026-03-10', '71000'), bar('2026-03-13', '77000')].filter((p) => p.date <= to);
    return { security, from: null, to: null, prices, splits: [] };
  };

  const renderSales = (history: ReturnType<typeof purchases>) => {
    mockApi({
      'GET /balance/purchases': history,
      'GET /accounts': accountList(),
      'GET /daily-securities': dailyPrices,
      'GET /dividends': { security: history.security, months: [] },
      'GET /balance/dividend-metrics': dividendMetrics(),
      'POST /balance/sale': undefined,
      'POST /balance/sale/bulk': undefined,
      'PATCH /balance/purchases/sale': undefined,
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
  };

  const rowOf = (date: string) => screen.getByText(date).closest('tr') as HTMLElement;
  const setSaleDate = (value: string) => {
    const group = screen.getByRole('group', { name: '매도일' });
    fireEvent.change(group.parentElement!.querySelector('input') as HTMLInputElement, { target: { value } });
  };
  const priceField = () => screen.getByRole('textbox', { name: '매도 단가 (1주)' });
  const openSell = async () => {
    await screen.findByText('토스 3');
    fireEvent.click(within(rowOf('2026.02.03')).getByRole('button', { name: '매도' }));
    return screen.findByRole('dialog');
  };
  const sellBody = async () => {
    await waitFor(() => expect(requestCalls('POST', '/balance/sale')).toHaveLength(1));
    return requestCalls('POST', '/balance/sale')[0].body as Record<string, unknown>;
  };

  it('매도 단가는 매도일 종가로 채우고, 고치지 않고 저장하면 보내지 않는다', async () => {
    renderSales(purchases());
    const dialog = await openSell();
    setSaleDate('2026.03.12');
    await waitFor(() => expect(priceField()).toHaveValue('71000'));
    expect(within(dialog).getByText('2026.03.10 종가예요. 고치지 않으면 "추정"으로 저장해요.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: '매도 환율 (선택)' })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: '매도' }));
    const body = await sellBody();
    expect(body).not.toHaveProperty('salePrice');
    expect(body).not.toHaveProperty('saleExchangeRate');
  });

  it('고친 매도 단가는 매도일을 바꿔도 남고 요청에 들어간다', async () => {
    renderSales(purchases());
    const dialog = await openSell();
    await waitFor(() => expect(priceField()).toHaveValue('77000'));
    fireEvent.change(priceField(), { target: { value: '75500' } });
    setSaleDate('2026.03.12');
    expect(priceField()).toHaveValue('75500');

    fireEvent.click(within(dialog).getByRole('button', { name: '매도' }));
    expect(await sellBody()).toMatchObject({ saleDate: '2026-03-12', salePrice: '75500' });
  });

  it('USD 일괄매도는 입력한 매도 단가와 환율을 보내고, 잘못된 값이면 막는다', async () => {
    renderSales(purchases({ security: usdSecurity }));
    await screen.findByText('토스 3');
    fireEvent.click(screen.getByRole('button', { name: '일괄매도' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: '계좌' }));
    fireEvent.click(await screen.findByRole('option', { name: '토스증권 · 일반' }));
    const submit = within(dialog).getByRole('button', { name: '일괄매도' });
    const rate = within(dialog).getByRole('textbox', { name: '매도 환율 (선택)' });

    fireEvent.change(priceField(), { target: { value: '0' } });
    expect(submit).toBeDisabled();
    fireEvent.change(priceField(), { target: { value: '190.5' } });
    fireEvent.change(rate, { target: { value: '1400' } });
    fireEvent.click(submit);

    await waitFor(() => expect(requestCalls('POST', '/balance/sale/bulk')).toHaveLength(1));
    expect(requestCalls('POST', '/balance/sale/bulk')[0].body).toMatchObject({
      salePrice: '190.5',
      saleExchangeRate: '1400',
    });
  });

  it('판 행은 매도가(추정 칩)·매매손익·수익률을, 출고 행은 출고만 보여준다', async () => {
    const history = purchases();
    history.items.push(
      soldPurchase(),
      soldPurchase({
        purchaseDate: '2026-01-06',
        saleKind: 'TRANSFER_OUT',
        salePrice: null,
        salePriceEstimated: false,
        realizedProfit: null,
        realizedKrwProfit: null,
        realizedReturnRate: null,
      }),
    );
    renderSales(history);
    await screen.findByText('2026.05.01 매도');

    const sold = within(rowOf('2026.01.05'));
    expect(sold.getByText('80,000원')).toBeInTheDocument();
    expect(sold.getByText('추정')).toBeInTheDocument();
    expect(sold.getByText('+30,000원')).toBeInTheDocument();
    expect(sold.getByText('매매손익')).toBeInTheDocument();
    expect(sold.getByText('+14.28%')).toBeInTheDocument();

    const out = within(rowOf('2026.01.06'));
    expect(out.getByText('2026.05.01 출고')).toBeInTheDocument();
    expect(out.queryByText('매매손익')).toBeNull();
    expect(out.queryByRole('button', { name: '매도가 수정' })).toBeNull();
    // 보유 행에는 매도가 수정이 없다
    expect(screen.getAllByRole('button', { name: '매도가 수정' })).toHaveLength(1);
  });

  it('USD 판 행은 매매손익을 달러와 원화로 보여준다', async () => {
    const history = purchases({ security: usdSecurity });
    history.items.push(
      soldPurchase({ salePrice: '190.5', realizedProfit: '31.5', realizedKrwProfit: '45678', salePriceEstimated: false }),
    );
    renderSales(history);
    await screen.findByText('2026.05.01 매도');
    const sold = within(rowOf('2026.01.05'));
    expect(sold.getByText('$190.50')).toBeInTheDocument();
    expect(sold.getByText('+$31.50')).toBeInTheDocument();
    expect(sold.getByText('+45,678원')).toBeInTheDocument();
    expect(sold.queryByText('추정')).toBeNull();
  });

  const openEditSale = async (item = soldPurchase()) => {
    const history = purchases({ security: usdSecurity });
    history.items.push(item);
    renderSales(history);
    fireEvent.click(await screen.findByRole('button', { name: '매도가 수정' }));
    return screen.findByRole('dialog');
  };
  const patchBody = async () => {
    await waitFor(() => expect(requestCalls('PATCH', '/balance/purchases/sale')).toHaveLength(1));
    return requestCalls('PATCH', '/balance/purchases/sale')[0].body;
  };
  const key = { securityId: 'US0378331005', purchaseDate: '2026-01-05', sequence: 1 };

  it('추정 행의 매도가 수정은 빈 칸에서 시작하고, 입력하면 저장할 수 있다', async () => {
    const dialog = await openEditSale(
      soldPurchase({ salePrice: '190.5', saleExchangeRate: '1380', saleExchangeRateDate: '2026-05-01' }),
    );
    expect(priceField()).toHaveValue('');
    expect(within(dialog).getByText('지금은 종가 추정 $190.50 적용 중')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '추정값으로 되돌리기' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: '저장' })).toBeDisabled();

    fireEvent.change(priceField(), { target: { value: '200' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(await patchBody()).toEqual({ ...key, salePrice: '200', saleExchangeRate: null });
  });

  it('저장한 매도가는 그대로 둔 채 환율만 고칠 수 있다', async () => {
    const dialog = await openEditSale(
      soldPurchase({ salePrice: '190.512300', salePriceEstimated: false, saleExchangeRate: '1380' }),
    );
    expect(priceField()).toHaveValue('190.5123');
    fireEvent.change(within(dialog).getByRole('textbox', { name: '매도 환율' }), { target: { value: '1400' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '저장' }));
    expect(await patchBody()).toEqual({ ...key, salePrice: '190.5123', saleExchangeRate: '1400' });
  });

  it('추정값으로 되돌리면 salePrice를 null로 보내고 환율은 건드리지 않는다', async () => {
    const dialog = await openEditSale(soldPurchase({ salePriceEstimated: false }));
    fireEvent.click(within(dialog).getByRole('button', { name: '추정값으로 되돌리기' }));
    expect(await patchBody()).toEqual({ ...key, salePrice: null });
  });
});

describe('SecurityDetailPage 주식 분할', () => {
  const bar = (date: string, price: string) => ({
    date,
    openingPrice: price,
    closingPrice: price,
    highestPrice: price,
    lowestPrice: price,
  });

  const renderSplit = () => {
    mockApi({
      'GET /balance/purchases': splitPurchases(),
      'GET /accounts': accountList(),
      // 가격은 분할 전 날짜의 실제 가격 (330,000원 = 지금 기준 110,000원)
      'GET /daily-securities': {
        security,
        from: null,
        to: null,
        prices: [bar('2026-04-30', '330000'), bar('2026-12-16', '120000')],
        splits: stockSplits(),
      },
      'GET /dividends': { security, months: [{ month: '2026-12', amount: '900', adjustedAmount: '300', count: 1 }] },
      'GET /balance/dividend-metrics': dividendMetrics(),
      'POST /balance/sale': undefined,
      'POST /balance/sale/bulk': undefined,
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
  };

  const rowOf = (date: string) => screen.getByText(date).closest('tr') as HTMLElement;
  const amountField = () => screen.getByRole('textbox', { name: '매도 수량' });
  /** MUI X 날짜 필드는 숨은 input에 값을 넣어 바꾼다 */
  const setSaleDate = (value: string) => {
    const group = screen.getByRole('group', { name: '매도일' });
    fireEvent.change(group.parentElement!.querySelector('input') as HTMLInputElement, { target: { value } });
  };

  it('매수 내역·카드·시세·배당을 분할을 반영한 현재 기준으로 보여준다', async () => {
    renderSplit();
    await screen.findByText('수익은 2026.12.16 종가 120,000원 기준');

    const cells = within(rowOf('2026.02.03')).getAllByRole('cell').map((c) => c.textContent);
    // 6주 × 100,000원, 원금 600,000원 → 평가 720,000원
    expect(cells.slice(2, 7)).toEqual([
      '6매수 당시 2주 · 300,000원',
      '100,000원',
      '600,000원',
      '+120,000원',
      '+20.00%',
    ]);
    expect(within(rowOf('2026.06.01')).queryByText(/매수 당시/)).toBeNull();
    expect(screen.getByText('7주')).toBeInTheDocument();
    // (600,000 + 110,000) ÷ 7
    expect(screen.getByText('101,428원')).toBeInTheDocument();
    // 시세 기간 변동률: 110,000 → 120,000
    expect(await screen.findByText('+9.09% (기간)')).toBeInTheDocument();
    expect(screen.getByText('2026.05.04 · 1주 → 3주')).toBeInTheDocument();
    expect(await screen.findByText('최근 12개월 300원 · 1회 지급')).toBeInTheDocument();
  });

  it('매도 대화상자는 오늘 기준 수량으로 열고, 분할 전 날짜를 고르면 매도일 기준으로 바꾼다', async () => {
    renderSplit();
    await screen.findByText('2026.05.04 · 1주 → 3주');
    fireEvent.click(within(rowOf('2026.02.03')).getByRole('button', { name: '매도' }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('6주')).toBeInTheDocument();
    expect(amountField()).toHaveValue('6');
    fireEvent.change(amountField(), { target: { value: '7' } });
    expect(within(dialog).getByText('매도 수량이 보유 수량보다 많습니다.')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '전량' }));
    setSaleDate('2026.03.10');
    expect(within(dialog).getByText('보유 수량 (매도일 기준)')).toBeInTheDocument();
    expect(within(dialog).getByText('2주')).toBeInTheDocument();
    expect(within(dialog).getByText('300,000원')).toBeInTheDocument();
    expect(amountField()).toHaveValue('2');
    // 초과 여부는 서버가 판단하므로 화면에서 막지 않는다
    fireEvent.change(amountField(), { target: { value: '5' } });
    expect(within(dialog).getByRole('button', { name: '매도' })).toBeEnabled();

    fireEvent.click(within(dialog).getByRole('button', { name: '전량' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '매도' }));
    await waitFor(() => expect(requestCalls('POST', '/balance/sale')).toHaveLength(1));
    expect(requestCalls('POST', '/balance/sale')[0].body).toMatchObject({ amount: '2', saleDate: '2026-03-10' });
  });

  it('일괄매도는 분할 전 날짜면 그날까지 산 매수분의 매도일 기준 수량을 채운다', async () => {
    renderSplit();
    await screen.findByText('2026.05.04 · 1주 → 3주');
    fireEvent.click(screen.getByRole('button', { name: '일괄매도' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: '계좌' }));
    fireEvent.click(await screen.findByRole('option', { name: '토스증권 · 일반' }));
    expect(amountField()).toHaveValue('6');

    setSaleDate('2026.03.10');
    expect(within(dialog).getByText('2주')).toBeInTheDocument();
    expect(amountField()).toHaveValue('2');
    fireEvent.click(within(dialog).getByRole('button', { name: '일괄매도' }));
    await waitFor(() => expect(requestCalls('POST', '/balance/sale/bulk')).toHaveLength(1));
    expect(requestCalls('POST', '/balance/sale/bulk')[0].body).toMatchObject({ amount: '2', saleDate: '2026-03-10' });
  });

  it('분할이 없으면 분할 이력과 매수 당시 안내를 보여주지 않는다', async () => {
    mockApi({
      'GET /balance/purchases': purchases(),
      'GET /accounts': accountList(),
      'GET /daily-securities': { security, from: null, to: null, prices: [], splits: [] },
      'GET /dividends': { security, months: [] },
      'GET /balance/dividend-metrics': dividendMetrics(),
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
    await screen.findByText('토스 3');
    expect(await screen.findByText('시세 데이터가 없습니다.')).toBeInTheDocument();
    expect(screen.queryByText('주식 분할')).toBeNull();
    expect(screen.queryByText(/매수 당시/)).toBeNull();
  });
});

/** 삼성전자 5주 보유, 연배당 1,190원 (PER_PAYMENT 성장률) */
function heldMetrics() {
  const metrics = dividendMetrics();
  metrics.items = [
    {
      securityId: 'KR7005930003',
      symbol: '005930',
      name: '삼성전자',
      currency: 'KRW',
      quantity: '5',
      trailingPerShare: '238',
      paymentCount: 12,
      previousPerShare: '130',
      previousPaymentCount: 7,
      growthRate: '6.79',
      growthBasis: 'PER_PAYMENT',
      annualDividend: '1190',
      krwAnnualDividend: '1190',
      krwPurchaseAmount: '350000',
      closingPrice: '71000',
      priceDate: '2026-11-21',
      krwEvaluationAmount: '355000',
      yieldOnCost: '0.34',
      currentYield: '0.33',
    },
  ];
  return metrics;
}

/** 이번 달 삼성전자 원금 350,000원(실제 원금 345,000원), 평가금액 + 누적배당금 = withDividend (누적배당 5,000원) */
function monthlyFor(withDividend: string) {
  return currentMonthBalance([
    {
      securityId: 'KR7005930003',
      name: '삼성전자',
      quantity: '5',
      purchaseAmount: '350000',
      evaluationAmount: String(Number(withDividend) - 5000),
      dividendAmount: '5000',
    },
  ]);
}
