import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { Mock } from 'vitest';
import { request } from '../../src/api/client';
import { AccountsPage } from '../../src/pages/AccountsPage';
import { AdminBatchPage } from '../../src/pages/AdminBatchPage';
import { AdminClientTokenPage } from '../../src/pages/AdminClientTokenPage';
import { AdminPriceSearchPage } from '../../src/pages/AdminPriceSearchPage';
import { AdminRequestLogPage } from '../../src/pages/AdminRequestLogPage';
import { AdminTaxFreeDividendPage } from '../../src/pages/AdminTaxFreeDividendPage';
import { DividendsPage } from '../../src/pages/DividendsPage';
import { ExpensesPage } from '../../src/pages/ExpensesPage';
import { ReturnsPage } from '../../src/pages/ReturnsPage';
import { SecurityDetailPage } from '../../src/pages/SecurityDetailPage';
import { TaxReservePage } from '../../src/pages/TaxReservePage';
import { dividendMetrics, expenseSummaryResponse, purchases } from '../fixtures';
import { mockApi, renderPage } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const pending = () => new Promise<never>(() => undefined);
const area = (name: string) => screen.findByRole('status', { name: `${name} 불러오는 중` });

beforeEach(() => localStorage.clear());

describe('페이지 로딩은 스피너 대신 스켈레톤', () => {
  const cases: [string, ReactElement, string[], { route?: string; path?: string }?][] = [
    ['배당금 월별 내역', <DividendsPage />, ['배당금 요약', '월별 내역']],
    ['배당금 순위', <DividendsPage />, ['배당금 요약', '배당금 순위'], { route: '/?tab=ranking' }],
    ['배당 지표', <DividendsPage />, ['배당금 요약', '배당 지표'], { route: '/?tab=metrics' }],
    ['기간 수익률', <ReturnsPage />, ['기간 수익률', '월별 추이']],
    ['종목 상세', <SecurityDetailPage />, ['종목 정보'], { route: '/securities/A', path: '/securities/:securityId' }],
    ['세금 적립', <TaxReservePage />, ['세금 적립']],
    ['지출 내역', <ExpensesPage />, ['저장된 내역']],
    ['계좌 관리', <AccountsPage />, ['계좌']],
    ['배치', <AdminBatchPage />, ['실행 기록']],
    ['토큰', <AdminClientTokenPage />, ['토큰']],
    ['시세 조회', <AdminPriceSearchPage />, ['시세 조회 기록']],
    ['요청 기록', <AdminRequestLogPage />, ['요청 기록']],
    ['감액배당', <AdminTaxFreeDividendPage />, ['비과세 배당']],
  ];

  it.each(cases)('%s', async (_, page, labels, options) => {
    (request as unknown as Mock).mockImplementation(pending);
    renderPage(page, options);
    for (const label of labels) expect(await area(label)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('종목 상세는 매수 내역이 먼저 오면 시세·배당 차트 자리만 스켈레톤이다', async () => {
    mockApi({
      'GET /balance/purchases': purchases(),
      'GET /accounts': pending,
      'GET /daily-securities': pending,
      'GET /dividends': pending,
      'GET /balance/dividend-metrics': pending,
      'GET /balance/monthly': pending,
    });
    renderPage(<SecurityDetailPage />, { route: '/securities/KR7005930003', path: '/securities/:securityId' });
    expect(await area('시세')).toBeInTheDocument();
    expect(await area('월별 배당금')).toBeInTheDocument();
    expect(screen.getByText('보유 수량')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('배당 지표가 먼저 오면 원금 회복 표 자리만 스켈레톤이다', async () => {
    const metrics = dividendMetrics();
    metrics.items = [
      {
        securityId: 'KR7000001111',
        symbol: '000111',
        name: '손실종목',
        currency: 'KRW',
        quantity: '10',
        trailingPerShare: '600',
        paymentCount: 4,
        previousPerShare: '600',
        previousPaymentCount: 4,
        growthRate: null,
        growthBasis: 'TOTAL',
        annualDividend: '6000',
        krwAnnualDividend: '6000',
        krwPurchaseAmount: '100000',
        closingPrice: null,
        priceDate: null,
        krwEvaluationAmount: null,
        yieldOnCost: null,
        currentYield: null,
      },
    ];
    mockApi({
      'GET /balance/dividends': pending,
      'GET /accounts': pending,
      'GET /balance/dividend-metrics': metrics,
      'GET /balance/monthly': pending,
    });
    renderPage(<DividendsPage />, { route: '/?tab=metrics' });
    expect(await area('원금 회복')).toBeInTheDocument();
    expect(screen.getByText('종목별 배당 지표')).toBeInTheDocument();
  });

  it('지출 내역에서 월을 누르면 그달 거래 자리만 스켈레톤이다', async () => {
    mockApi({
      'GET /expense-transactions/summary': expenseSummaryResponse(),
      'GET /expense-transactions': pending,
    });
    renderPage(<ExpensesPage />);
    const table = await screen.findByRole('table', { name: '월별 지출 합계' });
    fireEvent.click(table.querySelector('button') as HTMLElement);
    expect(await area('거래')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
