import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { BulkRegisterTossResponse } from '../../src/api/types';
import { TossImportPage } from '../../src/pages/TossImportPage';
import { accountList, accounts } from '../fixtures';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls, selectOption } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const buy = {
  transactionType: 'BUY',
  marketCountry: 'KR',
  currency: 'KRW',
  symbol: '005930',
  assetClass: 'STOCK',
  isinCode: 'KR7005930003',
  quantity: 10,
  filledPrice: '70000',
  exchangeRate: null,
  settlementDate: '2026-03-05',
  settled: true,
  transactionTime: '2026-03-03T10:00:00+09:00',
  isCancellation: false,
  // 백엔드가 읽지 않는 필드는 요청에서 빠져야 한다
  amount: '700000',
  commission: '100',
};
const transferOut = {
  ...buy,
  transactionType: 'SECURITIES_TRANSFER_OUT',
  quantity: '4',
  filledPrice: null,
  settlementDate: '2026-04-07',
};

const lentKey = { isinCode: 'KR7005930003', settlementDate: '2026-04-07', quantity: '4', index: 0 };
const result = (overrides: Partial<BulkRegisterTossResponse> = {}): BulkRegisterTossResponse => ({
  accountId: 7,
  deletedCount: 0,
  boughtCount: 1,
  soldCount: 0,
  skipped: [],
  lentTransfers: [{ key: lentKey, remainingQuantity: '4' }],
  ...overrides,
});

const setup = () => {
  let posts = 0;
  mockApi({
    'GET /accounts': accountList([accounts[0]]),
    'POST /balance/toss': () => (++posts === 1 ? result() : result({ soldCount: 1, lentTransfers: [] })),
  });
  renderPage(<TossImportPage />, { route: '/toss-import' });
};

const pasteAndPreview = (json: unknown) => {
  fireEvent.change(screen.getByRole('textbox', { name: '거래내역 JSON' }), {
    target: { value: typeof json === 'string' ? json : JSON.stringify(json) },
  });
  fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
};

describe('TossImportPage', () => {
  it('JSON이 잘못되면 미리보기 대신 오류를 보여준다', async () => {
    setup();
    pasteAndPreview('{ not json');
    expect(await screen.findByText('JSON 형식이 올바르지 않습니다.')).toBeInTheDocument();
  });

  it('확인 체크 전에는 등록할 수 없고, 등록하면 고른 계좌와 13개 필드만 보낸다', async () => {
    setup();
    // 목록을 연 채로 토스 계좌 목록이 들어올 때까지 기다렸다가 고른다
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '계좌' }));
    fireEvent.click(await screen.findByRole('option', { name: '토스증권 · 일반' }));
    pasteAndPreview({ transactionList: [buy, transferOut] });

    const submit = await screen.findByRole('button', { name: '일괄등록' });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /위 거래내역을 확인했고/ }));
    fireEvent.click(submit);

    await waitFor(() => expect(requestCalls('POST', '/balance/toss')).toHaveLength(1));
    const body = requestCalls('POST', '/balance/toss')[0].body as {
      accountId?: number;
      transactionList: Record<string, unknown>[];
    };
    expect(body.accountId).toBe(1);
    expect(body.transactionList).toHaveLength(2);
    expect(Object.keys(body.transactionList[0]).sort()).toEqual(
      [
        'transactionType',
        'marketCountry',
        'currency',
        'symbol',
        'assetClass',
        'isinCode',
        'quantity',
        'filledPrice',
        'exchangeRate',
        'settlementDate',
        'settled',
        'transactionTime',
        'isCancellation',
      ].sort(),
    );
    expect(body.transactionList[0].quantity).toBe('10'); // 숫자도 decimal 문자열로
  });

  it('대여 중으로 본 출고를 고르면 응답의 계좌와 받은 key 그대로 다시 등록한다', async () => {
    setup();
    pasteAndPreview({ transactionList: [buy, transferOut] });
    fireEvent.click(await screen.findByRole('checkbox', { name: /위 거래내역을 확인했고/ }));
    fireEvent.click(screen.getByRole('button', { name: '일괄등록' }));

    expect(await screen.findByText('대여 중으로 본 출고', { selector: 'h6' })).toBeInTheDocument();
    const resubmit = screen.getByRole('button', { name: /선택한 출고 0건을/ });
    expect(resubmit).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: '실제 출고' }));
    fireEvent.click(screen.getByRole('button', { name: '선택한 출고 1건을 매도로 다시 등록' }));

    await waitFor(() => expect(requestCalls('POST', '/balance/toss')).toHaveLength(2));
    const second = requestCalls('POST', '/balance/toss')[1].body as Record<string, unknown>;
    expect(second.accountId).toBe(7);
    expect(second.confirmedTransfersOut).toEqual([lentKey]);
    // 다시 등록한 결과에는 대여 중 출고가 없다
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: '실제 출고' })).toBeNull());
  });

  describe('trgetter 계좌별 응답', () => {
    const usBuy = { ...buy, marketCountry: 'US', currency: 'USD', symbol: 'AAPL', isinCode: 'US0378331005' };
    const bundles = [
      { accountSeq: 1, transactionList: [buy, transferOut] },
      { accountSeq: 2, transactionList: [] },
      { accountSeq: 3, transactionList: [usBuy] },
    ];

    const setupBundles = (toss: () => unknown = () => result({ lentTransfers: [] })) => {
      mockApi({
        'GET /accounts': accountList([accounts[0]]),
        'POST /accounts': { id: 9, securityCompany: 'TOSS', accountType: 'NORMAL' },
        'POST /balance/toss': toss,
      });
      renderPage(<TossImportPage />, { route: '/toss-import' });
      fireEvent.change(screen.getByRole('textbox', { name: '거래내역 JSON' }), {
        target: { value: JSON.stringify(bundles) },
      });
    };

    const chooseTarget = async (accountSeq: number, option: string) => {
      fireEvent.mouseDown(screen.getByRole('combobox', { name: `토스 계좌 #${accountSeq} 등록 대상` }));
      fireEvent.click(await screen.findByRole('option', { name: option }));
    };

    const previewAndSubmit = async () => {
      fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
      fireEvent.click(await screen.findByRole('checkbox', { name: /위 거래내역을 확인했고, 2개 계좌/ }));
      fireEvent.click(screen.getByRole('button', { name: '일괄등록 (2개 계좌)' }));
    };

    it('등록할 계좌를 고르지 않으면 미리보기로 가지 않고, 빈 계좌는 고를 수 없다', async () => {
      setupBundles();
      expect(screen.getByRole('checkbox', { name: '토스 계좌 #2 등록' })).toBeDisabled();
      expect(screen.queryByRole('combobox', { name: '계좌' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
      expect(await screen.findByText('토스 계좌 #1을 등록할 계좌를 고르세요.')).toBeInTheDocument();
    });

    it('같은 계좌를 두 토스 계좌에 고르면 막는다', async () => {
      setupBundles();
      await chooseTarget(1, '토스증권 · 일반');
      await chooseTarget(3, '토스증권 · 일반');
      fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
      expect(await screen.findByText(/토스증권 · 일반을 두 토스 계좌에 함께 고를 수 없습니다/)).toBeInTheDocument();
    });

    it('고른 계좌마다 차례로 등록하고, 새 일반 계좌는 먼저 만든다', async () => {
      setupBundles();
      await chooseTarget(1, '토스증권 · 일반');
      await chooseTarget(3, '새 일반 계좌 만들기');
      await previewAndSubmit();

      await waitFor(() => expect(requestCalls('POST', '/balance/toss')).toHaveLength(2));
      expect(requestCalls('POST', '/accounts')[0].body).toEqual({ securityCompany: 'TOSS' });
      const [first, second] = requestCalls('POST', '/balance/toss').map(
        (c) => c.body as { accountId?: number; transactionList: { symbol: string }[] },
      );
      expect(first.accountId).toBe(1);
      expect(first.transactionList).toHaveLength(2);
      expect(second.accountId).toBe(9);
      expect(second.transactionList.map((t) => t.symbol)).toEqual(['AAPL']);
      expect(await screen.findByRole('link', { name: '통합잔고로' })).toBeInTheDocument();
    });

    it('중간에 실패하면 멈추고, 다시 시도하면 남은 계좌만 보낸다', async () => {
      let posts = 0;
      setupBundles(() => (++posts === 2 ? apiError(400, '보유 수량이 부족합니다.') : result({ lentTransfers: [] })));
      await chooseTarget(1, '토스증권 · 일반');
      await chooseTarget(3, '새 일반 계좌 만들기');
      await previewAndSubmit();

      expect(await screen.findByText(/보유 수량이 부족합니다/)).toBeInTheDocument();
      expect(screen.getByText(/\(등록 완료\)/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '남은 계좌 다시 시도' }));

      await waitFor(() => expect(requestCalls('POST', '/balance/toss')).toHaveLength(3));
      const third = requestCalls('POST', '/balance/toss')[2].body as { accountId?: number; transactionList: unknown[] };
      expect(third.accountId).toBe(9);
      expect(third.transactionList).toHaveLength(1);
      // 새 계좌는 한 번만 만든다
      expect(requestCalls('POST', '/accounts')).toHaveLength(1);
      expect(await screen.findByRole('link', { name: '통합잔고로' })).toBeInTheDocument();
    });
  });

  describe('한국투자증권·키움증권', () => {
    const kis = {
      market: 'DOMESTIC',
      orderDate: '2026-01-05',
      orderNo: '1',
      side: 'BUY',
      symbol: '005930',
      name: '삼성전자',
      exchange: 'KRX',
      currency: 'KRW',
      executedQuantity: '10',
      executedPrice: '70000',
      executedAmount: '700000',
    };
    const kisAccount = { id: 3, securityCompany: 'KOREA_INVESTMENT' as const, accountType: 'NORMAL' as const };
    const tradesResult = (accountId: number, skipped: unknown[] = []) => ({
      accountId,
      deletedCount: 0,
      boughtCount: 1,
      soldCount: 0,
      skipped,
    });

    it('한국투자증권 계좌가 여럿이면 계좌마다 등록할 계좌를 골라 차례로 POST /balance/kis', async () => {
      mockApi({
        'GET /accounts': accountList([kisAccount]),
        'POST /accounts': { id: 9, securityCompany: 'KOREA_INVESTMENT', accountType: 'NORMAL' },
        'POST /balance/kis': (options: { body?: unknown }) =>
          tradesResult((options.body as { accountId: number }).accountId),
      });
      renderPage(<TossImportPage />, { route: '/toss-import' });
      selectOption('증권사', '한국투자증권');
      fireEvent.change(screen.getByRole('textbox', { name: '거래내역 JSON' }), {
        target: {
          value: JSON.stringify([
            { accountNo: '111-01', transactionList: [kis] },
            { accountNo: '222-01', transactionList: [{ ...kis, side: 'SELL', symbol: '000660' }] },
          ]),
        },
      });
      fireEvent.mouseDown(screen.getByRole('combobox', { name: '계좌 111-01 등록 대상' }));
      fireEvent.click(await screen.findByRole('option', { name: '한국투자증권 · 일반' }));
      fireEvent.mouseDown(screen.getByRole('combobox', { name: '계좌 222-01 등록 대상' }));
      fireEvent.click(await screen.findByRole('option', { name: '새 일반 계좌 만들기' }));
      fireEvent.click(screen.getByRole('button', { name: '미리보기' }));

      expect(await screen.findByRole('tab', { name: /계좌 111-01 → 한국투자증권 · 일반 · 1건/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('checkbox', { name: /2개 계좌의 기존 기록/ }));
      fireEvent.click(screen.getByRole('button', { name: '일괄등록 (2개 계좌)' }));

      await waitFor(() => expect(requestCalls('POST', '/balance/kis')).toHaveLength(2));
      expect(requestCalls('POST', '/accounts')[0].body).toEqual({ securityCompany: 'KOREA_INVESTMENT' });
      const [first, second] = requestCalls('POST', '/balance/kis').map(
        (c) => c.body as { accountId: number; transactionList: Record<string, unknown>[] },
      );
      expect(first.accountId).toBe(3);
      expect(first.transactionList[0]).not.toHaveProperty('name');
      expect(first.transactionList[0]).not.toHaveProperty('executedAmount');
      expect(second.accountId).toBe(9);
      expect(second.transactionList.map((t) => t.symbol)).toEqual(['000660']);
      expect(await screen.findByRole('link', { name: '통합잔고로' })).toBeInTheDocument();
      expect(requestCalls('POST', '/balance/toss')).toHaveLength(0);
    });

    it('키움증권 단일 계좌는 POST /balance/kiwoom 한 번이고, 건너뛴 거래를 보여준다', async () => {
      mockApi({
        'GET /accounts': accountList([accounts[1]]),
        'POST /balance/kiwoom': tradesResult(2, [
          { side: 'BUY', symbol: 'ZZZZ', isinCode: 'US0000000000', tradeDate: '2026-01-07', tradeNo: '3', reason: '종목을 찾을 수 없음' },
        ]),
      });
      renderPage(<TossImportPage />, { route: '/toss-import' });
      selectOption('증권사', '키움증권');
      fireEvent.change(screen.getByRole('textbox', { name: '거래내역 JSON' }), {
        target: {
          value: JSON.stringify([
            {
              accountNo: '5555',
              transactionList: [
                { market: 'US', tradeDate: '2026-01-07', executionDate: null, side: 'BUY', symbol: 'ZZZZ', isinCode: 'US0000000000', quantity: '1', price: '10', commission: '0.1' },
              ],
            },
          ]),
        },
      });
      fireEvent.click(screen.getByRole('button', { name: '미리보기' }));
      fireEvent.click(await screen.findByRole('checkbox', { name: /기존 키움증권 기록을 덮어씁니다/ }));
      fireEvent.click(screen.getByRole('button', { name: '일괄등록' }));

      expect(await screen.findByText('종목을 찾을 수 없음')).toBeInTheDocument();
      const calls = requestCalls('POST', '/balance/kiwoom');
      expect(calls).toHaveLength(1);
      const body = calls[0].body as { accountId?: number; transactionList: Record<string, unknown>[] };
      expect(body.accountId).toBeUndefined();
      expect(body.transactionList[0]).not.toHaveProperty('commission');
      expect(screen.getByText('키움증권 · ISA')).toBeInTheDocument();
    });
  });
});

describe('TossImportPage 표의 고정 종목 열', () => {
  it('토스: 미리보기·대여 출고·건너뛴 거래 표는 종목이 첫 열이고 왼쪽에 고정된다', async () => {
    mockApi({
      'GET /accounts': accountList([accounts[0]]),
      'POST /balance/toss': result({
        skipped: [{ transactionType: 'DIVIDEND', isinCode: 'KR7005930003', reason: '지원하지 않는 거래' }],
      }),
    });
    renderPage(<TossImportPage />, { route: '/toss-import' });
    pasteAndPreview({ transactionList: [buy, transferOut] });

    // 미리보기: 종목, # 순서 (stickyHeader 표의 왼쪽 위 칸)
    const previewHeader = await screen.findByRole('columnheader', { name: '종목' });
    expect(columnHeaderTexts(previewHeader.closest('table') as HTMLElement).slice(0, 2)).toEqual(['종목', '#']);
    expect(previewHeader).toHaveStyle({ position: 'sticky', left: '0px', top: '0px' });
    const previewRow = within(previewHeader.closest('table') as HTMLElement).getAllByRole('row')[1];
    expect(previewRow.firstElementChild).toHaveTextContent('005930');
    expect(previewRow.firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });

    fireEvent.click(await screen.findByRole('checkbox', { name: /위 거래내역을 확인했고/ }));
    fireEvent.click(screen.getByRole('button', { name: '일괄등록' }));

    // 대여 출고: 체크박스 칸과 종목 칸을 함께 고정
    const lent = (await screen.findByRole('checkbox', { name: '실제 출고' })).closest('table') as HTMLElement;
    expect(columnHeaderTexts(lent).slice(0, 2)).toEqual(['', '종목']);
    const [box, symbol] = within(lent).getAllByRole('columnheader');
    expect(box).toHaveStyle({ position: 'sticky', left: '0px', width: '48px' });
    expect(symbol).toHaveStyle({ position: 'sticky', left: '48px' });

    // 건너뛴 거래: 종목, 유형, 사유
    const skipped = screen.getByText('지원하지 않는 거래').closest('table') as HTMLElement;
    expect(columnHeaderTexts(skipped)).toEqual(['종목', '유형', '사유']);
    expect(within(skipped).getAllByRole('row')[1].firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });
  });

  it('키움증권: 미리보기·건너뛴 거래 표는 종목이 첫 열이고 왼쪽에 고정된다', async () => {
    mockApi({
      'GET /accounts': accountList([accounts[1]]),
      'POST /balance/kiwoom': {
        accountId: 2,
        deletedCount: 0,
        boughtCount: 0,
        soldCount: 0,
        skipped: [
          { side: 'BUY', symbol: 'ZZZZ', isinCode: 'US0000000000', tradeDate: '2026-01-07', tradeNo: '3', reason: '종목을 찾을 수 없음' },
        ],
      },
    });
    renderPage(<TossImportPage />, { route: '/toss-import' });
    selectOption('증권사', '키움증권');
    fireEvent.change(screen.getByRole('textbox', { name: '거래내역 JSON' }), {
      target: {
        value: JSON.stringify([
          {
            accountNo: '5555',
            transactionList: [
              { market: 'US', tradeDate: '2026-01-07', executionDate: null, side: 'BUY', symbol: 'ZZZZ', isinCode: 'US0000000000', quantity: '1', price: '10', commission: '0.1' },
            ],
          },
        ]),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: '미리보기' }));

    const previewHeader = await screen.findByRole('columnheader', { name: '종목' });
    expect(columnHeaderTexts(previewHeader.closest('table') as HTMLElement).slice(0, 2)).toEqual(['종목', '#']);
    expect(previewHeader).toHaveStyle({ position: 'sticky', left: '0px', top: '0px' });
    const previewRow = within(previewHeader.closest('table') as HTMLElement).getAllByRole('row')[1];
    expect(previewRow.firstElementChild).toHaveTextContent('ZZZZ');
    expect(previewRow.firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });

    fireEvent.click(await screen.findByRole('checkbox', { name: /기존 키움증권 기록을 덮어씁니다/ }));
    fireEvent.click(screen.getByRole('button', { name: '일괄등록' }));

    const skipped = (await screen.findByText('종목을 찾을 수 없음')).closest('table') as HTMLElement;
    expect(columnHeaderTexts(skipped)).toEqual(['종목', '거래일', '구분', '사유']);
    expect(within(skipped).getAllByRole('row')[1].firstElementChild).toHaveStyle({ position: 'sticky', left: '0px' });
  });
});
