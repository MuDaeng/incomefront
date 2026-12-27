import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { BalanceItem } from '../../src/api/types';
import { DashboardPage } from '../../src/pages/DashboardPage';
import { accountList, dividendForecast, dividendMetrics, integratedBalance, periodReturn } from '../fixtures';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls } from '../testUtils';

const navigateMock = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => navigateMock,
}));
vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const setup = (
  balance: unknown = integratedBalance(),
  route = '/',
  returns: unknown = periodReturn(),
  metrics: unknown = dividendMetrics(),
) => {
  const openRegister = vi.fn();
  mockApi({
    'GET /balance': balance,
    'GET /balance/returns': returns,
    'GET /accounts': accountList(),
    'GET /balance/dividend-metrics': metrics,
    'GET /dividend-goal': { monthlyAmount: null },
  });
  renderPage(<DashboardPage />, { route, outletContext: { openRegister } });
  return { openRegister };
};

describe('DashboardPage', () => {
  beforeEach(() => navigateMock.mockClear());

  it('보유 종목은 이름·심볼과 계좌별 수량 칩으로 보여주고 ISIN은 숨긴다', async () => {
    setup();
    expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
    expect(screen.getByText('005930')).toBeInTheDocument();
    expect(screen.getByText('토스 3')).toBeInTheDocument();
    expect(screen.getByText('키움 ISA 2')).toBeInTheDocument();
    expect(screen.queryByText('KR7005930003')).toBeNull();
  });

  it('URL의 계좌 필터를 잔고·배당 지표 요청에 넣는다', async () => {
    setup(integratedBalance(), '/?accountId=2');
    expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
    expect(requestCalls('GET', '/balance').at(-1)?.query?.accountId).toBe(2);
    expect(requestCalls('GET', '/balance/dividend-metrics').at(-1)?.query?.accountId).toBe(2);
  });

  it('필터한 계좌에 보유 종목이 없으면 그 계좌 이름으로 안내한다', async () => {
    setup(integratedBalance({ items: [] }), '/?accountId=2');
    expect(await screen.findByText('키움증권 · ISA로 보유한 종목이 없어요')).toBeInTheDocument();
  });

  describe('불러오는 동안의 스켈레톤', () => {
    const pending = () => new Promise<never>(() => undefined);

    it('잔고를 기다리는 동안 스피너 대신 스켈레톤을 보이고, 제목과 매수 등록은 그대로 쓸 수 있다', async () => {
      let resolve: (value: unknown) => void = () => undefined;
      const { openRegister } = setup(() => new Promise((r) => (resolve = r)));
      expect(screen.getByRole('status', { name: '통합잔고 불러오는 중' })).toBeInTheDocument();
      expect(screen.queryByRole('progressbar')).toBeNull();
      expect(screen.getByRole('heading', { name: '통합잔고' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '매수 등록' }));
      expect(openRegister).toHaveBeenCalled();

      await waitFor(() => expect(requestCalls('GET', '/balance').length).toBeGreaterThan(0));
      resolve(integratedBalance());
      expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
      expect(screen.queryByRole('status', { name: '통합잔고 불러오는 중' })).toBeNull();
    });

    it('배당 지표만 늦으면 잔고는 보이고 예상 연배당 값은 "-" 대신 스켈레톤이다', async () => {
      setup(integratedBalance(), '/', periodReturn(), pending);
      const card = (await screen.findByText('예상 연배당 (세전)')).parentElement as HTMLElement;
      expect(card.querySelectorAll('.MuiSkeleton-root').length).toBeGreaterThan(0);
      expect(within(card).queryByText('-')).toBeNull();
    });

    it('원금 탭을 기다리는 동안에도 스켈레톤을 보인다', async () => {
      setup(integratedBalance(), '/', pending);
      fireEvent.click(await screen.findByRole('button', { name: '원금' }));
      expect(await screen.findByRole('status', { name: '원금 불러오는 중' })).toBeInTheDocument();
      expect(screen.queryByRole('progressbar')).toBeNull();
    });
  });

  describe('자산 구성 카드의 종목·시장 탭', () => {
    const holding = (id: string, value: string, currency: 'KRW' | 'USD' = 'KRW'): BalanceItem => ({
      ...integratedBalance().items[0],
      securityId: id,
      name: id,
      currency,
      krwEvaluationAmount: value,
    });
    // 평가금액 순: A 400,000 / B(USD) 200,000 / C·D 100,000 / E 60,000 / F 50,000 / G 40,000 → 상위 6개 + 기타(G)
    const balance = () =>
      integratedBalance({
        items: [
          holding('A', '400000'),
          holding('B', '200000', 'USD'),
          holding('C', '100000'),
          holding('D', '100000'),
          holding('E', '60000'),
          holding('F', '50000'),
          holding('G', '40000'),
        ],
      });

    it('종목 탭은 상위 6개와 기타를 비율(소수 1자리)과 원화 금액으로 보여주고, 가운데 합계는 없다', async () => {
      setup(balance());
      expect(await screen.findByText('42.1%')).toBeInTheDocument();
      expect(screen.getByText('기타')).toBeInTheDocument();
      expect(screen.getByText('4.2%')).toBeInTheDocument();
      expect(screen.queryByText('950,000원')).toBeNull();
    });

    it('시장 탭은 국내·미국 합계 비율을 보여준다', async () => {
      setup(balance());
      await screen.findByText('42.1%');
      fireEvent.click(screen.getByRole('button', { name: '시장' }));
      expect(await screen.findByText('78.9%')).toBeInTheDocument();
      expect(screen.getByText('21.1%')).toBeInTheDocument();
      expect(screen.queryByText('기타')).toBeNull();
    });
  });

  describe('자산 구성 카드의 원금 탭', () => {
    const openPrincipal = async () => {
      expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
      fireEvent.click(screen.getByRole('button', { name: '원금' }));
    };

    it('원금 탭을 열기 전에는 /balance/returns를 부르지 않는다', async () => {
      setup();
      expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
      expect(requestCalls('GET', '/balance/returns')).toHaveLength(0);
    });

    it('처음부터(from 없음) 오늘까지를 계좌 필터와 함께 요청하고 원금·실제 원금·배당금을 보여준다', async () => {
      setup(integratedBalance(), '/?accountId=2');
      await openPrincipal();
      expect(await screen.findByText('100,000원')).toBeInTheDocument();
      expect(screen.getByText('실제 원금')).toBeInTheDocument();
      expect(screen.getByText('88,000원')).toBeInTheDocument();
      expect(screen.getByText('88.0%')).toBeInTheDocument();
      expect(screen.getByText('배당금(세후)')).toBeInTheDocument();
      expect(screen.getByText('12,000원')).toBeInTheDocument();
      expect(screen.getByText('12.0%')).toBeInTheDocument();
      const query = requestCalls('GET', '/balance/returns').at(-1)?.query;
      expect(query?.accountId).toBe(2);
      expect(query?.to).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
      expect(query?.from).toBeUndefined();
    });

    it('실제 원금이 0 이하여도 범례에는 서버 금액과 %를 그대로 적는다', async () => {
      const base = periodReturn();
      setup(
        integratedBalance(),
        '/',
        periodReturn({
          total: {
            ...base.total,
            total: {
              ...base.total.total,
              cumulativePrincipalAmount: '-20000',
              cumulativeAfterTaxDividendAmount: '120000',
              cumulativePrincipalShare: '-20.00',
              cumulativeDividendShare: '120.00',
            },
          },
        }),
      );
      await openPrincipal();
      expect(await screen.findByText('-20,000원')).toBeInTheDocument();
      expect(screen.getByText('-20.0%')).toBeInTheDocument();
      expect(screen.getByText('120,000원')).toBeInTheDocument();
      expect(screen.getByText('120.0%')).toBeInTheDocument();
    });

    it('그릴 조각이 없고 share가 null이면 금액만 보여주고 도넛 자리에 원금 합계와 빈 상태 문구를 적는다', async () => {
      const base = periodReturn();
      setup(
        integratedBalance(),
        '/',
        periodReturn({
          total: {
            ...base.total,
            total: {
              ...base.total.total,
              purchaseAmount: '50000',
              cumulativePrincipalAmount: '0',
              cumulativeAfterTaxDividendAmount: '0',
              cumulativePrincipalShare: null,
              cumulativeDividendShare: null,
            },
          },
        }),
      );
      await openPrincipal();
      expect(await screen.findByText('표시할 원금이 없어요')).toBeInTheDocument();
      // 그릴 조각이 없어도 원금 합계는 도넛 가운데와 같은 모양(라벨 + 금액)으로 보인다
      expect(screen.getByRole('img', { name: '원금 50,000원' })).toBeInTheDocument();
      expect(screen.getByText('50,000원').previousElementSibling).toHaveTextContent('원금');
      // share가 null이라 % 없이 금액만
      expect(screen.getByText('실제 원금').parentElement).toHaveTextContent(/^실제 원금0원$/);
      expect(screen.getByText('배당금(세후)').parentElement).toHaveTextContent(/^배당금\(세후\)0원$/);
    });

    it('요청이 실패하면 오류와 다시 시도 버튼을 보여준다', async () => {
      setup(integratedBalance(), '/', apiError(500, '서버 오류'));
      await openPrincipal();
      expect(await screen.findByText('서버 오류')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
      await waitFor(() => expect(requestCalls('GET', '/balance/returns').length).toBeGreaterThan(1));
    });
  });

  describe('보유 종목 표 정렬', () => {
    const holding = (overrides: Partial<BalanceItem>): BalanceItem => ({ ...integratedBalance().items[0], ...overrides });
    const balance = () =>
      integratedBalance({
        items: [
          holding({ securityId: 'A', name: '가나다', krwEvaluationAmount: '300000', krwPurchaseAmount: '250000', returnRate: '20.00' }),
          holding({
            securityId: 'B',
            name: '라마바',
            currency: 'USD',
            currentPrice: '100',
            krwEvaluationAmount: '900000',
            krwPurchaseAmount: '1000000',
            returnRate: '-10.00',
          }),
          holding({ securityId: 'C', name: '사아자', krwEvaluationAmount: '500000', krwPurchaseAmount: '480000', returnRate: '4.17' }),
        ],
      });
    const names = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0].textContent ?? '')
        .map((text) => ['가나다', '라마바', '사아자'].find((n) => text.includes(n)));
    const header = (name: string) => screen.getByRole('columnheader', { name });
    const ready = async () => {
      setup(balance());
      await screen.findByRole('columnheader', { name: '평가금액' });
    };

    it('처음에는 평가금액 내림차순이고 평가금액 헤더에 정렬 표시가 있다', async () => {
      await ready();
      expect(names()).toEqual(['라마바', '사아자', '가나다']);
      expect(header('평가금액')).toHaveAttribute('aria-sort', 'descending');
      fireEvent.click(within(header('평가금액')).getByRole('button'));
      expect(names()).toEqual(['가나다', '사아자', '라마바']);
      expect(header('평가금액')).toHaveAttribute('aria-sort', 'ascending');
    });

    it('수익률 헤더는 처음 누르면 내림차순, 다시 누르면 오름차순', async () => {
      await ready();
      fireEvent.click(within(header('수익률')).getByRole('button'));
      expect(names()).toEqual(['가나다', '사아자', '라마바']);
      expect(header('수익률')).toHaveAttribute('aria-sort', 'descending');
      expect(header('평가금액')).not.toHaveAttribute('aria-sort');
      fireEvent.click(within(header('수익률')).getByRole('button'));
      expect(names()).toEqual(['라마바', '사아자', '가나다']);
    });

    it('평가손익은 원화 환산 손익으로 정렬한다', async () => {
      await ready();
      fireEvent.click(within(header('평가손익')).getByRole('button'));
      // 가나다 +50,000 / 사아자 +20,000 / 라마바 -100,000
      expect(names()).toEqual(['가나다', '사아자', '라마바']);
    });

    it('현재가 헤더에는 정렬 버튼이 없다', async () => {
      await ready();
      expect(within(header('현재가')).queryByRole('button')).toBeNull();
      expect(within(header('종목')).getByRole('button')).toBeInTheDocument();
    });

    it('정렬 헤더를 눌러도 종목 행 클릭(상세 이동)은 일어나지 않는다', async () => {
      await ready();
      fireEvent.click(within(header('수익률')).getByRole('button'));
      expect(navigateMock).not.toHaveBeenCalled();
    });

    it('전체·국내·미국 필터를 바꿔도 정렬을 유지한다', async () => {
      await ready();
      fireEvent.click(within(header('수익률')).getByRole('button'));
      fireEvent.click(screen.getByRole('button', { name: '국내' }));
      expect(names()).toEqual(['가나다', '사아자']);
      expect(header('수익률')).toHaveAttribute('aria-sort', 'descending');
      fireEvent.click(screen.getByRole('button', { name: '전체' }));
      expect(names()).toEqual(['가나다', '사아자', '라마바']);
    });
  });

  it('보유 종목이 없을 때 매수 등록 버튼은 필터 계좌로 등록 창을 연다', async () => {
    const { openRegister } = setup(integratedBalance({ items: [] }));
    expect(await screen.findByText('아직 보유 종목이 없어요')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: '매수 등록' })[0]);
    expect(openRegister).toHaveBeenCalledWith(undefined, undefined);
  });
});

describe('DashboardPage 보유 종목 표의 고정 열', () => {
  it('종목이 첫 열이고, 가로로 스크롤해도 왼쪽에 고정된다', async () => {
    setup();
    const header = await screen.findByRole('columnheader', { name: '종목' });
    const table = header.closest('table') as HTMLElement;
    expect(columnHeaderTexts(table)[0]).toBe('종목');
    expect(header).toHaveStyle({ position: 'sticky', left: '0px' });
    const nameCell = within(table).getAllByText('삼성전자')[0].closest('td') as HTMLElement;
    expect(nameCell).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(nameCell.parentElement?.firstElementChild).toBe(nameCell);
  });

  it('종목 칸은 위에서 아래로 종목명, 통화 칩, 심볼 칩 순이다', async () => {
    setup();
    const table = (await screen.findByRole('columnheader', { name: '종목' })).closest('table') as HTMLElement;
    const name = within(table).getAllByText('삼성전자')[0];
    const cell = name.closest('td') as HTMLElement;
    const currency = within(cell).getByText('국내');
    const symbol = within(cell).getByText('005930');
    expect(name.compareDocumentPosition(currency) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(currency.compareDocumentPosition(symbol) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('DashboardPage 월 배당 목표 카드', () => {
  const setupGoal = ({
    goal = { monthlyAmount: '10000' } as unknown,
    forecast = dividendForecast() as unknown,
    balance = integratedBalance(),
    route = '/',
  } = {}) => {
    mockApi({
      'GET /balance': balance,
      'GET /accounts': accountList(),
      'GET /balance/dividend-metrics': dividendMetrics(),
      'GET /dividend-goal': goal,
      'GET /balance/dividend-forecast': forecast,
    });
    renderPage(<DashboardPage />, { route });
  };

  it('목표액·세후 월평균·모자라는 금액과 진행 막대를 보이고, 계좌 필터가 있어도 전체로 계산한다', async () => {
    setupGoal({ route: '/?accountId=2' });
    expect(await screen.findByText('달성률 46.6%')).toBeInTheDocument();
    expect(screen.getByText('10,000원')).toBeInTheDocument();
    expect(screen.getByText('4,666원')).toBeInTheDocument();
    expect(screen.getByText('모자라는 금액')).toBeInTheDocument();
    expect(screen.getByText('5,334원')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '목표 달성률' })).toHaveAttribute('aria-valuenow', '46.6');
    expect(screen.getByRole('link', { name: '목표 수정' })).toHaveAttribute('href', '/dividends?tab=forecast');
    expect(screen.queryByRole('button', { name: '삭제' })).toBeNull();
    expect(requestCalls('GET', '/balance/dividend-forecast').map((c) => c.query?.accountId)).toEqual([undefined]);
  });

  it('목표가 없으면 설정 안내만 보이고 예상 배당은 부르지 않는다', async () => {
    setupGoal({ goal: { monthlyAmount: null } });
    expect(await screen.findByText('월 배당 목표를 정하면 달성률을 볼 수 있어요.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '목표 정하기' })).toHaveAttribute('href', '/dividends?tab=forecast');
    expect(requestCalls('GET', '/balance/dividend-forecast')).toHaveLength(0);
  });

  it('예상 배당이 404여도 카드에만 오류를 보이고 잔고는 그대로다', async () => {
    setupGoal({ forecast: apiError(404, '배당 환산에 쓸 USD 환율 정보가 없습니다.') });
    expect(await screen.findByText('배당 환산에 쓸 USD 환율 정보가 없습니다.')).toBeInTheDocument();
    expect(screen.getByText('10,000원')).toBeInTheDocument();
    expect(screen.getByText('보유 종목')).toBeInTheDocument();
  });

  it('목표 API가 아직 없으면(404) 카드를 숨긴다', async () => {
    setupGoal({ goal: apiError(404, 'Cannot GET /dividend-goal') });
    expect((await screen.findAllByText('삼성전자')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole('status', { name: '월 배당 목표 불러오는 중' })).toBeNull());
    expect(screen.queryByText(/월 배당 목표/)).toBeNull();
    expect(screen.queryByText('Cannot GET /dividend-goal')).toBeNull();
  });

  it('고른 계좌에 보유 종목이 없어도 목표 카드는 보인다', async () => {
    setupGoal({ balance: integratedBalance({ items: [] }), route: '/?accountId=2' });
    expect(await screen.findByText('달성률 46.6%')).toBeInTheDocument();
  });
});
