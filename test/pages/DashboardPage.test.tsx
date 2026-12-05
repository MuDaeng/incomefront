import { fireEvent, screen, waitFor } from '@testing-library/react';
import { DashboardPage } from '../../src/pages/DashboardPage';
import { accountList, dividendMetrics, integratedBalance, periodReturn } from '../fixtures';
import { apiError, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const setup = (balance = integratedBalance(), route = '/', returns: unknown = periodReturn()) => {
  const openRegister = vi.fn();
  mockApi({
    'GET /balance': balance,
    'GET /balance/returns': returns,
    'GET /accounts': accountList(),
    'GET /balance/dividend-metrics': dividendMetrics(),
  });
  renderPage(<DashboardPage />, { route, outletContext: { openRegister } });
  return { openRegister };
};

describe('DashboardPage', () => {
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
      expect(await screen.findByText('원금 100,000원')).toBeInTheDocument();
      expect(screen.getByText('실제 원금')).toBeInTheDocument();
      expect(screen.getByText('88,000원 88.00%')).toBeInTheDocument();
      expect(screen.getByText('배당금(세후)')).toBeInTheDocument();
      expect(screen.getByText('12,000원 12.00%')).toBeInTheDocument();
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
      expect(await screen.findByText('-20,000원 -20.00%')).toBeInTheDocument();
      expect(screen.getByText('120,000원 120.00%')).toBeInTheDocument();
    });

    it('원금이 0이라 share가 null이면 금액만 보여주고 차트 자리에 빈 상태 문구를 적는다', async () => {
      const base = periodReturn();
      setup(
        integratedBalance(),
        '/',
        periodReturn({
          total: {
            ...base.total,
            total: {
              ...base.total.total,
              purchaseAmount: '0',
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
      expect(screen.getByText('원금 0원')).toBeInTheDocument();
      expect(screen.getAllByText('0원').length).toBeGreaterThanOrEqual(2);
    });

    it('요청이 실패하면 오류와 다시 시도 버튼을 보여준다', async () => {
      setup(integratedBalance(), '/', apiError(500, '서버 오류'));
      await openPrincipal();
      expect(await screen.findByText('서버 오류')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
      await waitFor(() => expect(requestCalls('GET', '/balance/returns').length).toBeGreaterThan(1));
    });
  });

  it('보유 종목이 없을 때 매수 등록 버튼은 필터 계좌로 등록 창을 연다', async () => {
    const { openRegister } = setup(integratedBalance({ items: [] }));
    expect(await screen.findByText('아직 보유 종목이 없어요')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: '매수 등록' })[0]);
    expect(openRegister).toHaveBeenCalledWith(undefined, undefined);
  });
});
