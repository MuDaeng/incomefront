import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { DividendsPage } from '../../src/pages/DividendsPage';
import {
  accountList,
  currentMonthBalance,
  dividendForecast,
  dividendHistory,
  dividendItem,
  dividendMetrics,
  dividendMetricsItem,
  forecastItem,
  scheduledDividends,
} from '../fixtures';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const setup = (history = dividendHistory()) => {
  mockApi({
    'GET /balance/dividends': history,
    'GET /accounts': accountList(),
    'GET /balance/dividend-metrics': dividendMetrics(),
  });
  return renderPage(<DividendsPage />, { route: '/dividends' });
};

beforeEach(() => localStorage.clear());

describe('DividendsPage', () => {
  it('이번분기에서 이전 기간을 누르면 이전 분기 전체를 조회한다', async () => {
    setup();
    expect(await screen.findByText('총 배당금 (세전)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '이번분기' }));
    fireEvent.click(screen.getByRole('button', { name: '이전 기간' }));
    const monthStart = dayjs().startOf('month');
    const prevQuarter = monthStart.month(monthStart.month() - (monthStart.month() % 3)).subtract(3, 'month');
    await waitFor(() =>
      expect(requestCalls('GET', '/balance/dividends').at(-1)?.query).toMatchObject({
        from: prevQuarter.format('YYYY-MM-DD'),
        to: prevQuarter.add(2, 'month').endOf('month').format('YYYY-MM-DD'),
      }),
    );
    expect(screen.getByRole('button', { name: '다음 기간' })).toBeEnabled();
  });

  it('세후를 누르면 금액이 세후로 바뀌고 세금 열이 생긴다', async () => {
    setup();
    expect(await screen.findByText('총 배당금 (세전)')).toBeInTheDocument();
    expect(screen.getAllByText('123,450원').length).toBeGreaterThan(0);
    expect(screen.queryByRole('columnheader', { name: '세금' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '세후' }));

    expect(screen.getByText('총 배당금 (세후)')).toBeInTheDocument();
    expect(screen.getAllByText('104,430원').length).toBeGreaterThan(0);
    expect(screen.queryByText('123,450원')).toBeNull();
    expect(screen.getByRole('columnheader', { name: '세금' })).toBeInTheDocument();
    expect(screen.getByText('5,559원')).toBeInTheDocument(); // 행의 세금
  });

  it('세전/세후 선택이 남아 다시 열어도 세후다', async () => {
    const { unmount } = setup();
    fireEvent.click(await screen.findByRole('button', { name: '세후' }));
    unmount();

    setup();
    expect(await screen.findByText('총 배당금 (세후)')).toBeInTheDocument();
  });

  it('지급 예정 배당이 있을 때만 지급 예정 카드를 보여준다', async () => {
    const { unmount } = setup();
    expect(await screen.findByText('총 배당금 (세전)')).toBeInTheDocument();
    expect(screen.queryByText(/^지급 예정 \d+건/)).toBeNull();
    unmount();

    setup(dividendHistory({ scheduled: scheduledDividends() }));
    expect(await screen.findByText('지급 예정 1건 · 9,870원')).toBeInTheDocument();
    expect(screen.getByText('SK하이닉스')).toBeInTheDocument();
  });

  it('지급분 없이 예정분만 있으면 빈 화면 안내 없이 지급 예정 카드만 보여준다', async () => {
    setup(dividendHistory({ months: [], scheduled: scheduledDividends() }));
    expect(await screen.findByText('지급 예정 1건 · 9,870원')).toBeInTheDocument();
    expect(screen.queryByText('이 기간에 받은 배당금이 없어요')).toBeNull();
  });

  it('지급분도 예정분도 없으면 빈 화면 안내를 보여준다', async () => {
    setup(dividendHistory({ months: [] }));
    expect(await screen.findByText('이 기간에 받은 배당금이 없어요')).toBeInTheDocument();
  });

  it('URL의 계좌 필터를 요청에 넣는다', async () => {
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': dividendMetrics(),
    });
    renderPage(<DividendsPage />, { route: '/dividends?accountId=2&tab=metrics' });
    expect(await screen.findByText('총 배당금 (세전)')).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/dividends').at(-1)?.query?.accountId).toBe(2);
    expect(await screen.findByText('현재 보유 종목이 없어요')).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/dividend-metrics').at(-1)?.query?.accountId).toBe(2);
  });

  it('처음에는 월별 내역 탭만 보이고, 배당 지표는 탭을 눌러야 조회한다', async () => {
    setup();
    expect(await screen.findByText('월별 배당금')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '월별 내역' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('현재 보유 종목이 없어요')).toBeNull();
    expect(requestCalls('GET', '/balance/dividend-metrics')).toHaveLength(0);

    fireEvent.click(screen.getByRole('tab', { name: '배당 지표' }));

    expect(await screen.findByText('현재 보유 종목이 없어요')).toBeInTheDocument();
    expect(screen.queryByText('월별 배당금')).toBeNull();
    expect(requestCalls('GET', '/balance/dividend-metrics')).toHaveLength(1);
  });

  it('감액배당(비과세)으로 지정된 배당 행에는 비과세 표시가 붙는다', async () => {
    const history = dividendHistory();
    const taxFree = dividendItem({ name: '우리금융지주', taxFree: true, taxAmount: '0', afterTaxAmount: '36100', afterTaxKrwAmount: '36100' });
    history.months = [{ ...history.months[0], items: [dividendItem(), taxFree] }];
    setup(history);

    expect(await screen.findByText('우리금융지주')).toBeInTheDocument();
    const chips = screen.getAllByText('비과세');
    expect(chips).toHaveLength(1);
    expect(chips[0].closest('tr')).toHaveTextContent('우리금융지주');
  });

  it('배당금 순위 탭은 기간 지급분을 종목별 원화 합이 큰 순서로 보여주고 세후로 바뀐다', async () => {
    const usd = dividendItem({
      securityId: 'US7561091049',
      name: '리얼티 인컴',
      currency: 'USD',
      amount: '64.000000',
      usdAmount: '64.000000',
      krwAmount: '87350',
      taxAmount: '9.600000',
      afterTaxAmount: '54.400000',
      afterTaxUsdAmount: '54.400000',
      afterTaxKrwAmount: '73889',
      exchangeRate: '1364.84',
      exchangeRateDate: '2026-04-15',
    });
    const history = dividendHistory();
    history.months = [{ ...history.months[0], items: [dividendItem(), usd] }];
    setup({ ...history, scheduled: scheduledDividends() });

    fireEvent.click(await screen.findByRole('tab', { name: '배당금 순위' }));

    expect(screen.getByText('배당금 순위 (세전)')).toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2); // 지급 예정(SK하이닉스)은 빠진다
    expect(rows[0]).toHaveTextContent('리얼티 인컴');
    expect(rows[0]).toHaveTextContent('87,350원');
    expect(rows[0]).toHaveTextContent('70.75%');
    expect(rows[1]).toHaveTextContent('삼성전자');
    expect(rows[1]).toHaveTextContent('29.24%');

    fireEvent.click(screen.getByRole('button', { name: '세후' }));

    expect(screen.getByText('배당금 순위 (세후)')).toBeInTheDocument();
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('73,889원');
  });

  it('배당금 순위 탭은 기간 지급분이 없으면 빈 화면 안내를 보여준다', async () => {
    mockApi({
      'GET /balance/dividends': dividendHistory({ months: [], scheduled: scheduledDividends() }),
      'GET /accounts': accountList(),
    });
    renderPage(<DividendsPage />, { route: '/dividends?tab=ranking' });
    expect(await screen.findByText('이 기간에 받은 배당금이 없어요')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '배당금 순위' })).toHaveAttribute('aria-selected', 'true');
  });

  it('평가금액이 실제 원금(원금 − 누적 배당금)보다 적은 종목은 배당으로 원금 회복 예상 기간을 보여준다', async () => {
    const metrics = dividendMetrics([
      dividendMetricsItem(),
      dividendMetricsItem({ securityId: 'KR7000002222', symbol: '000222', name: '이익종목' }),
    ]);
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': metrics,
      'GET /balance/monthly': currentMonthBalance([
        // 손실 15,000 / 연 6,000 → 30개월
        { securityId: 'KR7000001111', name: '손실종목', purchaseAmount: '100000', evaluationAmount: '80000', dividendAmount: '5000' },
        { securityId: 'KR7000002222', name: '이익종목', purchaseAmount: '100000', evaluationAmount: '130000' },
      ]),
    });
    renderPage(<DividendsPage />, { route: '/dividends?accountId=2&tab=metrics' });

    expect(await screen.findByText('배당으로 원금 회복')).toBeInTheDocument();
    expect(screen.getByText('약 2년 6개월')).toBeInTheDocument();
    expect(screen.getByText('-15,000원')).toBeInTheDocument();
    expect(screen.getAllByText('이익종목')).toHaveLength(1); // 배당 지표 표에만
    expect(requestCalls('GET', '/balance/monthly').at(-1)?.query?.accountId).toBe(2);
  });

  const heldMetrics = () =>
    dividendMetrics([dividendMetricsItem({ securityId: 'KR7000002222', symbol: '000222', name: '이익종목' })]);

  it('배당 포함 손실 종목이 없으면 원금 회복 카드에 안내 문구를 보여준다', async () => {
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': heldMetrics(),
      'GET /balance/monthly': currentMonthBalance([
        { securityId: 'KR7000002222', name: '이익종목', purchaseAmount: '100000', evaluationAmount: '130000' },
      ]),
    });
    renderPage(<DividendsPage />, { route: '/dividends?tab=metrics' });
    expect(await screen.findByText('배당 포함 손실 중인 종목이 없어요')).toBeInTheDocument();
  });

  it('월별 잔고 조회가 실패하면 원금 회복 카드에 오류를 보여준다', async () => {
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': heldMetrics(),
      'GET /balance/monthly': apiError(500, '월별 잔고 조회 실패'),
    });
    renderPage(<DividendsPage />, { route: '/dividends?tab=metrics' });
    expect(await screen.findByText('배당으로 원금 회복')).toBeInTheDocument();
    expect(await screen.findByText('월별 잔고 조회 실패')).toBeInTheDocument();
  });
});

describe('DividendsPage 표의 고정 열', () => {
  it('월별 내역 표는 종목이 첫 열(고정)이고 지급일이 그 다음이다', async () => {
    setup();
    const header = (await screen.findAllByRole('columnheader', { name: '종목' }))[0];
    const table = header.closest('table') as HTMLElement;
    expect(columnHeaderTexts(table).slice(0, 2)).toEqual(['종목', '지급일']);
    expect(header).toHaveStyle({ position: 'sticky', left: '0px' });
    const row = within(table).getAllByRole('row')[1];
    expect(row.firstElementChild).toHaveTextContent('삼성전자');
    expect(row.firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });
  });

  it('배당금 순위 표는 순위, 종목 순서로 함께 고정되고 종목 칸은 순위 칸 폭만큼 띄운다', async () => {
    setup();
    fireEvent.click(await screen.findByRole('tab', { name: '배당금 순위' }));
    const rank = await screen.findByRole('columnheader', { name: '순위' });
    const table = rank.closest('table') as HTMLElement;
    expect(columnHeaderTexts(table).slice(0, 2)).toEqual(['순위', '종목']);
    const name = screen.getByRole('columnheader', { name: '종목' });
    expect(rank).toHaveStyle({ position: 'sticky', left: '0px', width: '56px' });
    expect(name).toHaveStyle({ position: 'sticky', left: '56px' });
  });
});

describe('DividendsPage 배당 지표 탭 표의 고정 열', () => {
  it('종목별 배당 지표 표와 원금 회복 표는 종목이 첫 열이고 왼쪽에 고정된다', async () => {
    const metrics = dividendMetrics([dividendMetricsItem()]);
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': metrics,
      'GET /balance/monthly': currentMonthBalance([
        { securityId: 'KR7000001111', name: '손실종목', purchaseAmount: '100000', evaluationAmount: '80000' },
      ]),
    });
    renderPage(<DividendsPage />, { route: '/dividends?tab=metrics' });

    expect(await screen.findByText('배당으로 원금 회복')).toBeInTheDocument();
    const headers = await screen.findAllByRole('columnheader', { name: '종목' });
    expect(headers).toHaveLength(2); // 종목별 배당 지표 표 + 원금 회복 표
    for (const header of headers) {
      expect(columnHeaderTexts(header.closest('table') as HTMLElement)[0]).toBe('종목');
      expect(header).toHaveStyle({ position: 'sticky', left: '0px' });
      const nameCell = within(header.closest('table') as HTMLElement).getByText('손실종목').closest('td');
      expect(nameCell).toHaveStyle({ position: 'sticky', left: '0px' });
    }
  });
});

describe('DividendsPage 예상 탭', () => {
  const setupForecast = ({
    forecast = dividendForecast() as unknown,
    goal = null as string | null,
    route = '/dividends?tab=forecast',
  } = {}) => {
    let monthlyAmount = goal;
    mockApi({
      'GET /balance/dividends': dividendHistory(),
      'GET /accounts': accountList(),
      'GET /balance/dividend-forecast': forecast,
      'GET /dividend-goal': () => ({ monthlyAmount }),
      'PUT /dividend-goal': ({ body }: { body?: unknown }) => {
        monthlyAmount = (body as { monthlyAmount: string | null }).monthlyAmount;
        return { monthlyAmount };
      },
    });
    return renderPage(<DividendsPage />, { route });
  };

  /** 달 제목이 든 아코디언 */
  const monthAccordion = (title: string) => screen.getByText(title).closest('.MuiAccordion-root') as HTMLElement;

  it('예상 탭을 열기 전에는 예상 배당을 부르지 않는다', async () => {
    setup();
    expect(await screen.findByText('월별 배당금')).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/dividend-forecast')).toHaveLength(0);
    expect(screen.getByRole('tab', { name: '예상' })).toBeInTheDocument();
  });

  it('12개월 합계·세후 월평균·상태별 금액과 안내를 보이고, 달마다 종목 목록을 펼친다', async () => {
    setupForecast();
    expect(await screen.findByText('12개월 합계 (세전)')).toBeInTheDocument();
    expect(screen.getByText('66,100원')).toBeInTheDocument();
    expect(screen.getByText('4,666원')).toBeInTheDocument();
    expect(screen.getByText('추정은 지난 지급 기록으로 계산한 값이라 실제와 다를 수 있어요.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^202[67]년 \d+월/ })).toHaveLength(12);

    // 처음에는 배당이 있는 첫 달(12월)만 펼친다
    expect(screen.getByText('2026.12.18')).toBeInTheDocument();
    expect(screen.queryByText('SK하이닉스')).toBeNull();

    fireEvent.click(screen.getByText('2027년 1월'));
    const january = monthAccordion('2027년 1월');
    expect(within(january).getByText('확정 20,000원 · 추정 10,000원')).toBeInTheDocument();
    const rows = within(january).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('리얼티 인컴');
    expect(rows[0]).toHaveTextContent('확정');
    expect(rows[0]).toHaveTextContent('2027.01.14');
    expect(rows[0]).toHaveTextContent('$0.264');
    expect(rows[1]).toHaveTextContent('SK하이닉스');
    expect(rows[1]).toHaveTextContent('추정');
    expect(rows[1]).toHaveTextContent('예상 1월 15일쯤');
    expect(rows[1]).toHaveTextContent('375원');
    expect(rows[1]).toHaveTextContent('10,000원');
    expect(rows[1].firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });
  });

  it('세후를 누르면 합계와 상태별 금액, 종목 금액이 세후로 바뀐다', async () => {
    setupForecast();
    await screen.findByText('12개월 합계 (세전)');
    fireEvent.click(screen.getByRole('button', { name: '세후' }));

    expect(screen.getByText('12개월 합계 (세후)')).toBeInTheDocument();
    expect(screen.getByText('56,001원')).toBeInTheDocument();
    expect(screen.getByText('17,000원')).toBeInTheDocument();
    expect(screen.getByText('8,460원')).toBeInTheDocument();
    expect(within(monthAccordion('2027년 1월')).getByText('확정 17,000원 · 추정 8,460원')).toBeInTheDocument();
    expect(screen.queryByText('66,100원')).toBeNull();
  });

  it('계좌 필터는 예상 배당에만 걸고, 목표 달성률은 전체 계좌로 계산한다', async () => {
    setupForecast({ goal: '10000', route: '/dividends?tab=forecast&accountId=2' });
    expect(await screen.findByText('달성률 46.6%')).toBeInTheDocument();
    await screen.findByText('12개월 합계 (세전)');
    const accountIds = requestCalls('GET', '/balance/dividend-forecast').map((c) => c.query?.accountId);
    expect(accountIds).toContain(2);
    expect(accountIds).toContain(undefined);
  });

  it('추정에서 뺀 종목은 쉬운 이유와 함께 보인다', async () => {
    setupForecast({
      forecast: dividendForecast(undefined, {
        excludedSecurities: [
          { securityId: 'KR7000001111', symbol: '000111', name: '새종목', reason: 'UNKNOWN_CYCLE' },
          { securityId: 'KR7000002222', symbol: '000222', name: '쉬는종목', reason: 'PAYMENT_STOPPED' },
        ],
      }),
    });
    expect(await screen.findByText('추정에서 뺀 종목')).toBeInTheDocument();
    expect(screen.getByText('지급 기록이 한 번뿐이라 언제 또 받을지 알 수 없어요')).toBeInTheDocument();
    expect(screen.getByText('한동안 배당이 없어서 계산에서 뺐어요')).toBeInTheDocument();
  });

  it('예상되는 배당이 없으면 빈 안내만 보인다', async () => {
    setupForecast({ forecast: dividendForecast([]) });
    expect(await screen.findByText('12개월 안에 예상되는 배당이 없어요')).toBeInTheDocument();
    expect(screen.queryByText('12개월 합계 (세전)')).toBeNull();
    expect(screen.queryByText('추정에서 뺀 종목')).toBeNull();
  });

  it('환율이 없어 404면 서버 안내와 다시 시도를 보인다', async () => {
    setupForecast({ forecast: apiError(404, '배당 환산에 쓸 USD 환율 정보가 없습니다.') });
    expect(await screen.findByText('배당 환산에 쓸 USD 환율 정보가 없습니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('목표를 설정하면 달성률이 보이고, 수정·삭제할 수 있다', async () => {
    setupForecast({ forecast: dividendForecast([forecastItem({ afterTaxKrwAmount: '1500000' })]) });
    fireEvent.click(await screen.findByRole('button', { name: '목표 정하기' }));
    const input = screen.getByRole('textbox', { name: '한 달 목표 금액 (세후)' });
    expect(screen.getByRole('button', { name: '저장' })).toBeDisabled();
    fireEvent.change(input, { target: { value: '100,000' } });
    fireEvent.click(screen.getByRole('button', { name: '저장' }));

    // 월평균 125,000 ÷ 목표 100,000
    expect(await screen.findByText('달성률 125.0%')).toBeInTheDocument();
    expect(requestCalls('PUT', '/dividend-goal').at(-1)?.body).toEqual({ monthlyAmount: '100000' });
    expect(screen.getByText('목표 달성')).toBeInTheDocument();
    expect(screen.getByText('넘는 금액')).toBeInTheDocument();
    expect(screen.getByText('25,000원')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '목표 달성률' })).toHaveAttribute('aria-valuenow', '100');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: '수정' }));
    expect(screen.getByRole('textbox', { name: '한 달 목표 금액 (세후)' })).toHaveValue('100000');
    fireEvent.click(screen.getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }));
    expect(await screen.findByRole('button', { name: '목표 정하기' })).toBeInTheDocument();
    expect(requestCalls('PUT', '/dividend-goal').at(-1)?.body).toEqual({ monthlyAmount: null });
  });
});
