import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { ReturnsPage } from '../../src/pages/ReturnsPage';
import { accountList, capitalGains, currentMonthBalance, monthlyBalance, periodReturn } from '../fixtures';
import { columnHeaderTexts, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const setup = (data = periodReturn(), route = '/returns') => {
  mockApi({
    'GET /balance/returns': data,
    'GET /accounts': accountList(),
    'GET /balance/monthly': monthlyBalance(),
  });
  return renderPage(<ReturnsPage />, { route });
};

beforeEach(() => localStorage.clear());

/** 매매손익 4,000원, 추정 2건·제외 1건에 다 판 종목(삼성SDI) 하나가 더 있는 응답 */
const withSales = () => {
  const data = periodReturn();
  const sales = { realizedProfit: '4000', estimatedSaleCount: 2, missingSaleCount: 1 };
  const sold = {
    ...data.total.items[0],
    securityId: 'KR7006400006',
    name: '삼성SDI',
    purchaseAmount: '0',
    baseAmount: '0',
    heldBaseAmount: '0',
    evaluationAmount: '0',
    realizedProfit: '3000',
    profit: '3000',
    returnRate: null,
  };
  return {
    ...data,
    total: { items: [data.total.items[0], sold], total: { ...data.total.total, ...sales } },
  };
};

describe('ReturnsPage 매매손익', () => {
  it('총수익을 평가손익·매매손익·배당으로 나누고, 추정·제외 건수와 원금 계산식을 안내한다', async () => {
    setup(withSales());
    expect(await screen.findByText('이 기간에 판 주식의 손익')).toBeInTheDocument();
    const card = screen.getByText('이 기간에 판 주식의 손익').closest('.MuiCard-root') as HTMLElement;
    expect(within(card).getByText('+4,000원')).toBeInTheDocument();
    expect(screen.getByText('평가손익')).toBeInTheDocument();
    expect(screen.getByText('배당금 (세전)')).toBeInTheDocument();
    expect(screen.getByText(/매도 2건은 매도가를 매도일 종가로 추정했어요/)).toBeInTheDocument();
    expect(screen.getByText('매도 1건은 가격이나 환율을 몰라 매매손익에서 뺐어요.')).toBeInTheDocument();
    expect(screen.getByText(/^수익률 기준 원금 = 보유분 기준금액 − 매매손익 − 배당/)).toBeInTheDocument();
  });

  it('종합 표에 매매손익 열이 있고, 다 판 종목은 보유 없음과 수익률 -로 보여준다', async () => {
    setup(withSales());
    const table = (await screen.findAllByRole('table'))[0];
    expect(columnHeaderTexts(table)).toEqual([
      '종목',
      '원금',
      '기준금액',
      '평가금액',
      '매매손익',
      '배당금(세후 누적)',
      '실제 원금',
      '수익금',
      '수익률',
    ]);
    const row = within(table).getByText('삼성SDI').closest('tr') as HTMLElement;
    expect(within(row).getByText('보유 없음')).toBeInTheDocument();
    expect(within(row).getByText('-')).toBeInTheDocument();
    expect(within(table).getAllByText('보유 없음')).toHaveLength(1);
  });

  it('응답에 매매손익이 없으면(백엔드 배포 전) 카드·열·안내를 숨긴다', async () => {
    const data = periodReturn();
    const strip = <T extends { realizedProfit?: string; estimatedSaleCount?: number; missingSaleCount?: number }>({
      realizedProfit: _r,
      estimatedSaleCount: _e,
      missingSaleCount: _m,
      ...rest
    }: T) => rest;
    setup({ ...data, total: { items: data.total.items.map(strip), total: strip(data.total.total) } });
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(screen.queryByText('이 기간에 판 주식의 손익')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: '매매손익' })).toBeNull();
    expect(screen.queryByText(/^수익률 기준 원금/)).toBeNull();
  });

  it('월별 추이에 누적 매매손익 열과 실제 원금 계산식을 보여준다', async () => {
    mockApi({
      'GET /balance/returns': periodReturn(),
      'GET /accounts': accountList(),
      'GET /balance/monthly': currentMonthBalance([
        { securityId: 'KR7005930003', name: '삼성전자', purchaseAmount: '100000', realizedProfit: '7700' },
      ]),
    });
    renderPage(<ReturnsPage />, { route: '/returns' });
    expect(await screen.findByRole('columnheader', { name: '누적 매매손익' })).toBeInTheDocument();
    expect(screen.getByText('+7,700원')).toBeInTheDocument();
    expect(screen.getByText(/^실제 원금 = 원금 − 누적 매매손익 − 세후 누적배당금/)).toBeInTheDocument();
  });
});

describe('ReturnsPage 해외주식 양도세', () => {
  const setupTax = (route = '/returns?tab=capital-gains', data = capitalGains()) => {
    mockApi({
      'GET /balance/returns': periodReturn(),
      'GET /accounts': accountList(),
      'GET /balance/monthly': monthlyBalance(),
      'GET /balance/capital-gains': data,
    });
    renderPage(<ReturnsPage />, { route });
  };

  it('탭을 열면 올해의 합계와 종목별 표, 추정 안내를 보여주고 기간 수익률은 요청하지 않는다', async () => {
    setupTax();
    expect(await screen.findByText('추정 세액')).toBeInTheDocument();
    for (const amount of ['2,500,000원', '1,500,000원', '330,000원']) {
      expect(screen.getByText(amount)).toBeInTheDocument();
    }
    expect(screen.getByText(/수수료를 빼지 않은 추정치이며 실제 신고액은 증권사 자료로 확인하세요/)).toBeInTheDocument();
    expect(screen.getByText(/매도 2건은 매도가를 매도일 종가로 추정했어요/)).toBeInTheDocument();
    expect(screen.getByText('매도 1건은 가격이나 환율을 몰라 금액에서 뺐어요.')).toBeInTheDocument();
    const row = screen.getByText('애플').closest('tr') as HTMLElement;
    expect(within(row).getByText('+4,000,000원')).toBeInTheDocument();
    expect(within(row).getByText('추정 2 · 제외 1')).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/capital-gains')[0].query).toEqual({ year: dayjs().year() });
    expect(requestCalls('GET', '/balance/returns')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: '세후' })).toBeNull();
  });

  it('연도를 바꾸면 그 연도로 다시 조회하고, 판 종목이 없으면 안내한다', async () => {
    setupTax('/returns', capitalGains({ items: [] }));
    fireEvent.click(screen.getByRole('tab', { name: '해외주식 양도세' }));
    const lastYear = dayjs().year() - 1;
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '연도' }));
    fireEvent.click(screen.getByRole('option', { name: `${lastYear}년` }));
    expect(await screen.findByText(`${lastYear}년에 판 해외주식이 없어요`)).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/capital-gains').at(-1)?.query).toEqual({ year: lastYear });
  });
});

describe('ReturnsPage', () => {
  it('세후로 바꾸면 총수익·수익률·배당금이 세후 값이 된다', async () => {
    setup();
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(screen.getAllByText('+16,000원').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+16.75%').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '세후' }));

    expect(screen.getByText(/^총수익 세후/)).toBeInTheDocument();
    expect(screen.getAllByText('+14,500원').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+15.18%').length).toBeGreaterThan(0);
    expect(screen.queryByText('+16.75%')).toBeNull();
    expect(screen.getByText('배당금 (세후)')).toBeInTheDocument();
    expect(screen.queryByText('+16,000원')).toBeNull();
  });

  it('총수익 카드와 종합 표의 배당금·실제 원금은 세전/세후·기간과 관계없이 첫 매수일부터의 세후 배당 누계로 원금 대비 비율', async () => {
    setup();
    expect((await screen.findAllByText('실제 원금')).length).toBeGreaterThan(0);
    const totalRow = () => screen.getByText('합계').closest('tr') as HTMLElement;
    const check = () => {
      // 카드: 원금 100,000 = 세후 배당 누계 12,000 (12%) + 실제 원금 88,000 (88%)
      expect(screen.getAllByText('배당금(세후 누적)').length).toBe(2);
      expect(screen.getByText('12,000원 (원금 대비 12.00%)')).toBeInTheDocument();
      expect(screen.getByText('88,000원 (원금 대비 88.00%)')).toBeInTheDocument();
      // 종합 표: 금액 오른쪽에 원금 대비 %
      expect(screen.getByRole('columnheader', { name: '배당금(세후 누적)' })).toBeInTheDocument();
      expect(within(totalRow()).getByText('12,000원')).toBeInTheDocument();
      expect(within(totalRow()).getByText('(12.00%)')).toBeInTheDocument();
      expect(within(totalRow()).getByText('88,000원')).toBeInTheDocument();
      expect(within(totalRow()).getByText('(88.00%)')).toBeInTheDocument();
    };
    check();

    fireEvent.click(screen.getByRole('button', { name: '세후' }));
    expect(screen.queryByText(/^실제 원금\(/)).toBeNull();
    check();
  });

  it('실제 원금이 0 이하라 수익률이 null이면 -로 보여준다', async () => {
    const data = periodReturn();
    const item = { ...data.total.items[0], cumulativePrincipalAmount: '-1000', returnRate: null };
    setup({ ...data, total: { ...data.total, items: [item] } });
    const row = (await screen.findAllByText('삼성전자'))
      .map((el) => el.closest('tr') as HTMLElement)
      .find((tr) => within(tr).queryByText('-1,000원'));
    expect(row).toBeDefined();
    expect(within(row as HTMLElement).getByText('-')).toBeInTheDocument();
  });

  it('배당금 탭의 합계도 선택한 기준을 따른다', async () => {
    setup();
    fireEvent.click(await screen.findByRole('tab', { name: '배당금' }));
    const totalRow = () => screen.getByText('합계').closest('tr') as HTMLElement;
    expect(within(totalRow()).getByText('11,000원')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '세후' }));
    expect(within(totalRow()).getByText('9,500원')).toBeInTheDocument();
  });

  it('기간에 보유했던 종목이 없으면 빈 화면 안내를 보여준다', async () => {
    const empty = periodReturn();
    setup({ ...empty, total: { ...empty.total, items: [] } });
    expect(await screen.findByText('이 기간에 보유했던 종목이 없어요')).toBeInTheDocument();
  });

  it('평가손익은 원금이 아니라 기준금액 대비 서버 값을 보여준다', async () => {
    setup();
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(screen.getAllByText('+5,000원').length).toBeGreaterThan(0);
    expect(screen.getAllByText('+4.76%').length).toBeGreaterThan(0);
    // 평가금액 − 원금(+10,000원)은 어디에도 나오지 않는다
    expect(screen.queryByText('+10,000원')).toBeNull();
    expect(screen.getByText('기준금액 대비 10.48%')).toBeInTheDocument();
  });

  it('총수익 카드에 평가금액을 보여준다', async () => {
    setup();
    const card = (await screen.findByText(/^총수익 세전/)).closest('.MuiCard-root') as HTMLElement;
    const row = within(card).getByText('평가금액').parentElement as HTMLElement;
    expect(within(row).getByText('110,000원')).toBeInTheDocument();
  });

  it('총수익 카드와 종합 표의 기준금액 아래에 기존 보유분과 기간 중 매수분을 나눠 보여준다', async () => {
    const data = periodReturn();
    // 기존 보유분 80,000 (2025.12.31 평가) + 기간 중 매수분 25,000 = 기준금액 105,000
    const split = { heldBaseAmount: '80000', boughtBaseAmount: '25000' };
    setup({
      ...data,
      total: { items: [{ ...data.total.items[0], ...split }], total: { ...data.total.total, ...split } },
    });
    const card = (await screen.findByText(/^총수익 세전/)).closest('.MuiCard-root') as HTMLElement;
    const line = (label: string) => within(card).getByText(label).parentElement as HTMLElement;
    expect(within(line('기존 보유분 (2025.12.31 평가)')).getByText('80,000원')).toBeInTheDocument();
    expect(within(line('기간 중 매수분')).getByText('25,000원')).toBeInTheDocument();

    const totalRow = screen.getByText('합계').closest('tr') as HTMLElement;
    expect(within(totalRow).getByText('기존 보유 80,000원')).toBeInTheDocument();
    expect(within(totalRow).getByText('기간 매수 25,000원')).toBeInTheDocument();
    expect(screen.getAllByText('기존 보유 80,000원')).toHaveLength(2);
  });

  it('평가금액 탭에 기준금액과 시작 종가를 보여준다', async () => {
    setup();
    fireEvent.click(await screen.findByRole('tab', { name: '평가금액' }));
    expect(screen.getByRole('columnheader', { name: '기준금액' })).toBeInTheDocument();
    const totalRow = screen.getByText('합계').closest('tr') as HTMLElement;
    expect(within(totalRow).getByText('105,000원')).toBeInTheDocument();
    expect(screen.getByText(/^시작 10,500원/)).toBeInTheDocument();
  });

  it('시작일이 없으면(전체) 원금과 같은 기준금액은 숨기고 배당금은 원금 대비로 보여준다', async () => {
    setup(periodReturn({ from: null }));
    expect(await screen.findByText(/^총수익 세전 \(처음부터/)).toBeInTheDocument();
    expect(screen.queryByText('기준금액')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: '기준금액' })).toBeNull();
    expect(screen.getByText('원금 대비 10.48%')).toBeInTheDocument();
    expect(screen.getByText('12,000원 (원금 대비 12.00%)')).toBeInTheDocument();
    expect(screen.getByText('88,000원 (원금 대비 88.00%)')).toBeInTheDocument();
    expect(screen.queryByText(/^기존 보유/)).toBeNull();
    expect(screen.queryByText(/^기간 (중 )?매수/)).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: '평가금액' }));
    expect(screen.queryByRole('columnheader', { name: '기준금액' })).toBeNull();
    expect(screen.queryByText(/^시작 10,500원/)).toBeNull();
  });

  it('기간 선택 아래에 기준환율 → 현재환율과 변동률을 보여 준다', async () => {
    setup(
      periodReturn({
        startExchangeRate: '1400.00',
        startExchangeRateDate: '2025-12-31',
        exchangeRate: '1428.00',
        exchangeRateDate: '2026-01-15',
      }),
    );
    expect(await screen.findByText('기준환율')).toBeInTheDocument();
    expect(screen.getByText('1,400.00원')).toBeInTheDocument();
    expect(screen.getByText('1,428.00원')).toBeInTheDocument();
    expect(screen.getByText('+2.00%')).toBeInTheDocument();
  });

  it('시작일이 없으면 현재환율만, 환율이 없으면 줄을 숨긴다', async () => {
    const { unmount } = setup(periodReturn({ from: null, exchangeRate: '1428.00', exchangeRateDate: '2026-01-15' }));
    expect(await screen.findByText('현재환율')).toBeInTheDocument();
    expect(screen.queryByText('기준환율')).toBeNull();
    unmount();
    setup();
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(screen.queryByText('현재환율')).toBeNull();
  });

  it('하루 프리셋은 오늘부터 오늘까지 조회한다 (기준은 시작일 전날 종가)', async () => {
    setup();
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '오늘' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '하루' }));
    await waitFor(() =>
      expect(requestCalls('GET', '/balance/returns').at(-1)?.query).toMatchObject({
        from: dayjs().format('YYYY-MM-DD'),
        to: dayjs().format('YYYY-MM-DD'),
      }),
    );
  });

  it('하루에서 이전 기간을 누르면 하루씩 앞으로 가고, 다음 기간은 오늘에서 멈춘다', async () => {
    setup();
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '하루' }));
    const lastQuery = () => requestCalls('GET', '/balance/returns').at(-1)?.query;
    const day = (n: number) => dayjs().subtract(n, 'day').format('YYYY-MM-DD');

    expect(screen.getByRole('button', { name: '다음 기간' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '이전 기간' }));
    fireEvent.click(screen.getByRole('button', { name: '이전 기간' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ from: day(2), to: day(2) }));

    fireEvent.click(screen.getByRole('button', { name: '다음 기간' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ from: day(1), to: day(1) }));
    fireEvent.click(screen.getByRole('button', { name: '다음 기간' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ from: day(0), to: day(0) }));
    expect(screen.getByRole('button', { name: '다음 기간' })).toBeDisabled();
  });

  it('전체 프리셋에서는 이전/다음 기간 버튼이 없다', async () => {
    setup(periodReturn({ from: null }));
    expect(await screen.findByRole('button', { name: '이전 기간' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    expect(screen.queryByRole('button', { name: '이전 기간' })).toBeNull();
    expect(screen.queryByRole('button', { name: '다음 기간' })).toBeNull();
  });

  it('전체 프리셋은 시작일 없이 오늘까지 조회하고, 월별 추이는 최근 120개월을 조회한다', async () => {
    setup(periodReturn({ from: null }));
    expect(await screen.findByText(/^총수익 세전 \(처음부터 ~ /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '최근 3년' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '전체' }));
    await waitFor(() => {
      const query = requestCalls('GET', '/balance/returns').at(-1)?.query;
      expect(query).toMatchObject({ to: dayjs().format('YYYY-MM-DD') });
      expect(query?.from).toBeUndefined();
    });
    await waitFor(() =>
      expect(requestCalls('GET', '/balance/monthly').at(-1)?.query).toMatchObject({
        from: dayjs().subtract(119, 'month').format('YYYY-MM'),
        to: dayjs().format('YYYY-MM'),
      }),
    );
  });

  it('월별 추이는 첫 매수 전의 빈 달을 잘라서 보여 준다', async () => {
    const month = dayjs().format('YYYY-MM');
    const current = currentMonthBalance([{ securityId: 'KR1', name: '삼성전자', purchaseAmount: '1000' }], month);
    mockApi({
      'GET /balance/returns': periodReturn(),
      'GET /accounts': accountList(),
      'GET /balance/monthly': {
        ...current,
        from: '2020-01',
        months: [{ ...current.months[0], month: '2020-01', date: '2020-01-31', items: [] }, ...current.months],
      },
    });
    renderPage(<ReturnsPage />, { route: '/returns' });
    const thisMonth = dayjs().format('YYYY.MM');
    expect(await screen.findByText((t) => t.startsWith(`${thisMonth} ~ `))).toBeInTheDocument();
    expect(screen.queryByText((t) => t.startsWith('2020.01'))).toBeNull();
  });

  it('월별 추이 표는 서버의 실제 원금·수익금·수익률을 보여 준다', async () => {
    const month = dayjs().format('YYYY-MM');
    // 원금 100,000 − 세후 누적배당 8,460 = 실제 원금 91,540, 평가 99,000 + 세전 누적배당 10,000 − 원금 → 수익금 +9,000 (+9.83%)
    const current = currentMonthBalance(
      [{ securityId: 'KR1', name: '삼성전자', purchaseAmount: '100000', evaluationAmount: '99000', dividendAmount: '10000', afterTaxDividendAmount: '8460' }],
      month,
    );
    mockApi({
      'GET /balance/returns': periodReturn(),
      'GET /accounts': accountList(),
      'GET /balance/monthly': current,
    });
    renderPage(<ReturnsPage />, { route: '/returns' });
    const monthRow = (await screen.findByText(dayjs().format('YYYY년 M월'))).closest('tr') as HTMLElement;
    expect(within(monthRow).getByText('91,540원')).toBeInTheDocument();
    expect(within(monthRow).getByText('+9,000원')).toBeInTheDocument();
    expect(within(monthRow).getByText('+9.83%')).toBeInTheDocument();
  });

  it('URL의 계좌 필터를 수익률·월별 추이 요청에 넣는다', async () => {
    setup(periodReturn(), '/returns?accountId=1');
    expect(await screen.findByText(/^총수익 세전/)).toBeInTheDocument();
    expect(requestCalls('GET', '/balance/returns').at(-1)?.query?.accountId).toBe(1);
    expect(requestCalls('GET', '/balance/monthly').at(-1)?.query?.accountId).toBe(1);
  });

  describe('표 정렬', () => {
    /** 종목 두 개: 수익금은 삼성전자가 크고, 세후 배당금은 순서가 뒤바뀐다 */
    const twoItems = () => {
      const base = periodReturn();
      const samsung = base.total.items[0];
      const hynix = {
        ...samsung,
        securityId: 'KR7000660001',
        name: 'SK하이닉스',
        profit: '3000',
        returnRate: '2.00',
        afterTaxProfit: '2500',
        afterTaxReturnRate: '1.50',
      };
      const samsungDividend = base.dividend.items[0];
      const hynixDividend = {
        ...samsungDividend,
        securityId: 'KR7000660001',
        name: 'SK하이닉스',
        krwAmount: '10000',
        afterTaxKrwAmount: '9800',
      };
      return periodReturn({
        total: { ...base.total, items: [hynix, samsung] },
        dividend: { ...base.dividend, items: [hynixDividend, samsungDividend] },
      });
    };
    const bodyRows = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        // 이름 칸 뒤에 붙는 통화 칩(국내·미국) 글자는 뺀다
        .map((row) => within(row).getAllByRole('cell')[0].textContent?.replace(/(국내|미국)$/, ''));

    it('열 제목을 누르면 내림차순, 다시 누르면 오름차순이고 합계는 맨 아래에 남는다', async () => {
      setup(twoItems());
      expect(await screen.findByRole('tab', { name: '종합' })).toBeInTheDocument();
      expect(bodyRows()).toEqual(['SK하이닉스', '삼성전자', '합계']);

      fireEvent.click(screen.getByRole('button', { name: '수익금' }));
      expect(bodyRows()).toEqual(['삼성전자', 'SK하이닉스', '합계']);
      expect(screen.getByRole('columnheader', { name: /수익금/ })).toHaveAttribute('aria-sort', 'descending');

      fireEvent.click(screen.getByRole('button', { name: '수익금' }));
      expect(bodyRows()).toEqual(['SK하이닉스', '삼성전자', '합계']);
      expect(screen.getByRole('columnheader', { name: /수익금/ })).toHaveAttribute('aria-sort', 'ascending');
    });

    it('배당금 탭 정렬은 세전/세후 선택값을 따른다', async () => {
      setup(twoItems());
      fireEvent.click(await screen.findByRole('tab', { name: '배당금' }));
      fireEvent.click(screen.getByRole('button', { name: '원화 배당금(세전)' }));
      // 세전: 삼성전자 11,000 > SK하이닉스 10,000
      expect(bodyRows()).toEqual(['삼성전자', 'SK하이닉스', '합계']);

      fireEvent.click(screen.getByRole('button', { name: '세후' }));
      // 세후: SK하이닉스 9,800 > 삼성전자 9,500
      expect(bodyRows()).toEqual(['SK하이닉스', '삼성전자', '합계']);
    });
  });
});

describe('ReturnsPage 표의 고정 열', () => {
  it.each([[null], ['평가금액'], ['배당금']])('%s 탭 표는 종목이 첫 열이고 합계 칸까지 왼쪽에 고정된다', async (tab) => {
    setup();
    if (tab) fireEvent.click(await screen.findByRole('tab', { name: tab }));
    const header = await screen.findByRole('columnheader', { name: '종목' });
    const table = header.closest('table') as HTMLElement;
    expect(columnHeaderTexts(table)[0]).toBe('종목');
    expect(header).toHaveStyle({ position: 'sticky', left: '0px' });
    const total = within(table).getByText('합계');
    expect(total.closest('tr')?.firstElementChild).toBe(total);
    expect(total).toHaveStyle({ position: 'sticky', left: '0px' });
    const row = within(table).getAllByRole('row')[1];
    expect(row.firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });
  });

  it('평가금액 탭 종목 칸은 종목명 아래에 통화 칩이 온다', async () => {
    setup();
    fireEvent.click(await screen.findByRole('tab', { name: '평가금액' }));
    const cell = (await screen.findByText('삼성전자')).closest('td') as HTMLElement;
    const name = within(cell).getByText('삼성전자');
    const currency = within(cell).getByText('국내');
    expect(name.compareDocumentPosition(currency) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('월별 추이 표는 펼침 아이콘 칸과 년월 칸을 함께 고정하고, 펼친 종목 표는 종목을 고정한다', async () => {
    const month = dayjs().format('YYYY-MM');
    mockApi({
      'GET /balance/returns': periodReturn(),
      'GET /accounts': accountList(),
      'GET /balance/monthly': currentMonthBalance([{ securityId: 'KR1', name: '삼성전자', purchaseAmount: '1000' }], month),
    });
    renderPage(<ReturnsPage />, { route: '/returns' });
    const monthCell = await screen.findByText(dayjs().format('YYYY년 M월'));
    const table = screen.getByRole('columnheader', { name: '년월' }).closest('table') as HTMLElement;
    expect(columnHeaderTexts(table).slice(0, 2)).toEqual(['', '년월']);
    const [expand, yearMonth] = within(table).getAllByRole('columnheader');
    expect(expand).toHaveStyle({ position: 'sticky', left: '0px', width: '48px' });
    expect(yearMonth).toHaveStyle({ position: 'sticky', left: '48px' });
    expect(monthCell.closest('td')).toHaveStyle({ position: 'sticky', left: '48px' });

    fireEvent.click(screen.getByRole('button', { name: '종목별 보기' }));
    const itemHeader = await within(table).findByRole('columnheader', { name: '종목' });
    expect(columnHeaderTexts(itemHeader.closest('table') as HTMLElement)[0]).toBe('종목');
    expect(itemHeader).toHaveStyle({ position: 'sticky', left: '0px' });
  });
});
