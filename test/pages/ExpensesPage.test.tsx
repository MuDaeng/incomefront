import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ExpensesPage } from '../../src/pages/ExpensesPage';
import { expenseSummaryResponse, expenseTransaction } from '../fixtures';
import { apiError, mockApi, renderPage, requestCalls, selectOption } from '../testUtils';
import { banksaladSheets, xlsxFile, type BanksaladRow } from '../xlsxFixture';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const THIS_YEAR = new Date().getFullYear();

const setup = (routes: Record<string, unknown> = {}) => {
  mockApi({
    'GET /expense-transactions/summary': expenseSummaryResponse(),
    'GET /expense-transactions': [],
    'POST /expense-transactions/import': { deletedCount: 0, insertedCount: 0 },
    ...routes,
  });
  return renderPage(<ExpensesPage />, { route: '/expenses', path: '/expenses' });
};

/** 가짜 뱅크샐러드 파일을 올린다 */
const upload = async (rows: BanksaladRow[]) => {
  const input = screen.getByLabelText('뱅크샐러드 엑셀 파일') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [xlsxFile(banksaladSheets(rows))] } });
  await screen.findByText('미리보기');
};

const FILE_ROWS: BanksaladRow[] = [
  { date: '2026-03-05', time: '19:08:06', amount: -12000, category: '식비', subcategory: '점심', content: '가짜식당', paymentMethod: '카드A' },
  { date: '2026-03-20', time: '08:00:00', amount: -700000, category: '주거/통신', subcategory: '월세', content: '가짜월세', paymentMethod: '은행B' },
  { date: '2026-03-21', time: '09:00:00', amount: 3000, category: '식비', subcategory: '점심', content: '가짜환불', paymentMethod: '카드A' },
  { date: '2026-03-22', time: '09:00:00', type: '이체', amount: -900000, category: '미분류', subcategory: '내계좌이체', content: '카드대금', paymentMethod: '은행B' },
  { date: '2026-03-23', time: '09:00:00', type: '수입', amount: 3000000, category: '급여', subcategory: '급여', content: '월급', paymentMethod: '은행B' },
];

describe('ExpensesPage 파일 올리기', () => {
  it('미리보기에 기간·지출 건수·제외한 이체 수입·종류별 합계와 거래 표를 보인다', async () => {
    setup();
    await upload(FILE_ROWS);
    expect(screen.getByText('2026.03.05 ~ 2026.03.21')).toBeInTheDocument();
    expect(screen.getByText('지출 거래').nextSibling).toHaveTextContent('3건');
    expect(screen.getByText('제외한 이체·수입').nextSibling).toHaveTextContent('2건');
    // 생활비 12,000 - 환불 3,000, 고정비 700,000
    expect(screen.getByText('생활비 합계').nextSibling).toHaveTextContent('9,000원');
    expect(screen.getByText('고정비 합계').nextSibling).toHaveTextContent('700,000원');
    const table = screen.getByRole('table', { name: '미리보기 거래' });
    expect(within(table).getByText('2026.03.05 19:08')).toBeInTheDocument();
    expect(within(table).getByText('가짜월세')).toBeInTheDocument();
    expect(within(table).getByText('주거/통신 / 월세')).toBeInTheDocument();
    expect(within(table).getByText('-3,000원')).toBeInTheDocument();
    expect(within(table).queryByText('카드대금')).toBeNull();
  });

  it('뱅크샐러드 파일이 아니면 안내하고 미리보기를 보이지 않는다', async () => {
    setup();
    fireEvent.change(screen.getByLabelText('뱅크샐러드 엑셀 파일'), {
      target: { files: [xlsxFile({ 시트1: [['a', 'b'], [1, 2]] })] },
    });
    expect(await screen.findByText(/뱅크샐러드 내보내기 파일이 아닙니다/)).toBeInTheDocument();
    expect(screen.queryByText('미리보기')).toBeNull();
  });

  it('지출이 없는 파일은 등록할 수 없다고 안내한다', async () => {
    setup();
    fireEvent.change(screen.getByLabelText('뱅크샐러드 엑셀 파일'), {
      target: { files: [xlsxFile(banksaladSheets([{ date: '2026-03-22', type: '이체', amount: -1000 }]))] },
    });
    expect(await screen.findByText(/지출 거래가 없어 등록할 수 없습니다/)).toBeInTheDocument();
    expect(screen.queryByText('미리보기')).toBeNull();
  });

  it('등록은 덮어쓰기 확인을 체크해야 하고, 종류 변경·제외를 반영해 기간과 함께 보낸다', async () => {
    setup({ 'POST /expense-transactions/import': { deletedCount: 7, insertedCount: 2 } });
    await upload(FILE_ROWS);

    expect(
      screen.getByText('2026-03-05~2026-03-21 기간의 기존 지출 거래를 지우고 다시 등록합니다. 이 기간 밖의 거래는 그대로 둡니다.'),
    ).toBeInTheDocument();
    const register = screen.getByRole('button', { name: /지출 3건 등록/ });
    expect(register).toBeDisabled();

    // 월세(3행)는 종류를 기타로 바꾸고, 환불(4행)은 제외한다
    selectOption('3행 종류', '기타');
    fireEvent.click(screen.getByLabelText('4행 제외'));
    expect(screen.getByRole('button', { name: /지출 2건 등록/ })).toBeDisabled();
    expect(screen.getByText('기타 합계').nextSibling).toHaveTextContent('700,000원');
    expect(screen.getByText('생활비 합계').nextSibling).toHaveTextContent('12,000원');

    fireEvent.click(screen.getByLabelText(/2026-03-05~2026-03-21 기간의 기존 지출 거래를 덮어씁니다/));
    fireEvent.click(screen.getByRole('button', { name: /지출 2건 등록/ }));

    expect(await screen.findByText(/지운 기존 거래 7건, 등록한 거래 2건/)).toBeInTheDocument();
    expect(requestCalls('POST', '/expense-transactions/import')[0].body).toEqual({
      from: '2026-03-05',
      to: '2026-03-21',
      transactions: [
        {
          occurredAt: '2026-03-05T19:08:06',
          category: '식비',
          subcategory: '점심',
          content: '가짜식당',
          amount: '12000',
          paymentMethod: '카드A',
          kind: 'LIVING',
        },
        {
          occurredAt: '2026-03-20T08:00:00',
          category: '주거/통신',
          subcategory: '월세',
          content: '가짜월세',
          amount: '700000',
          paymentMethod: '은행B',
          kind: 'OTHER',
        },
      ],
    });
    // 등록하면 미리보기는 사라지고, 저장된 내역(요약)을 다시 불러온다
    expect(screen.queryByText('미리보기')).toBeNull();
    await waitFor(() => expect(requestCalls('GET', '/expense-transactions/summary').length).toBeGreaterThan(1));
  });

  it('등록이 실패하면 오류를 보이고 미리보기는 그대로 둔다', async () => {
    setup({ 'POST /expense-transactions/import': apiError(400, 'from: 날짜 형식이 올바르지 않습니다.') });
    await upload(FILE_ROWS);
    fireEvent.click(screen.getByLabelText(/기간의 기존 지출 거래를 덮어씁니다/));
    fireEvent.click(screen.getByRole('button', { name: /지출 3건 등록/ }));
    expect(await screen.findByText('from: 날짜 형식이 올바르지 않습니다.')).toBeInTheDocument();
    expect(screen.getByText('미리보기')).toBeInTheDocument();
  });

  it('저축·투자 거래는 미리보기에서 처음부터 제외되고, 안내를 보이며, 등록 본문에서 빠진다', async () => {
    setup({ 'POST /expense-transactions/import': { deletedCount: 0, insertedCount: 1 } });
    await upload([
      FILE_ROWS[0],
      { date: '2026-03-10', amount: -1000000, category: '금융', subcategory: '증권/투자', content: '6064152899286', paymentMethod: '은행B' },
    ]);
    expect(screen.getByText(/저축·투자 거래 1건은 기본으로 제외했습니다/)).toBeInTheDocument();
    const table = screen.getByRole('table', { name: '미리보기 거래' });
    expect(within(table).getByLabelText('2행 제외')).not.toBeChecked();
    expect(within(table).getByLabelText('3행 제외')).toBeChecked();
    // 지출 건수·합계는 제외를 반영하고, 기간은 파일의 모든 지출 거래 기준이다
    expect(screen.getByText('지출 거래').nextSibling).toHaveTextContent('1건 (1건 제외 선택)');
    expect(screen.getByText('기타 합계').nextSibling).toHaveTextContent('0원');
    expect(screen.getByText('생활비 합계').nextSibling).toHaveTextContent('12,000원');
    expect(within(table).getByRole('combobox', { name: '3행 종류' })).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(screen.getByLabelText(/2026-03-05~2026-03-10 기간의 기존 지출 거래를 덮어씁니다/));
    fireEvent.click(screen.getByRole('button', { name: /지출 1건 등록/ }));
    await screen.findByText(/등록한 거래 1건/);
    const body = requestCalls('POST', '/expense-transactions/import')[0].body as { from: string; to: string; transactions: { content: string }[] };
    expect(body.from).toBe('2026-03-05');
    expect(body.to).toBe('2026-03-10');
    expect(body.transactions.map((t) => t.content)).toEqual(['가짜식당']);
  });

  it('제외 체크를 풀면 저축·투자 거래도 기타 종류로 등록할 수 있다', async () => {
    setup();
    await upload([
      { date: '2026-03-10', amount: -1000000, category: '금융', subcategory: '증권/투자', content: '6064152899286', paymentMethod: '은행B' },
    ]);
    expect(screen.getByRole('button', { name: /지출 0건 등록/ })).toBeDisabled();
    fireEvent.click(within(screen.getByRole('table', { name: '미리보기 거래' })).getByLabelText('2행 제외'));
    expect(screen.getByText('기타 합계').nextSibling).toHaveTextContent('1,000,000원');
    fireEvent.click(screen.getByLabelText(/기간의 기존 지출 거래를 덮어씁니다/));
    fireEvent.click(screen.getByRole('button', { name: /지출 1건 등록/ }));
    await waitFor(() => expect(requestCalls('POST', '/expense-transactions/import')).toHaveLength(1));
    expect(requestCalls('POST', '/expense-transactions/import')[0].body).toMatchObject({
      transactions: [{ content: '6064152899286', amount: '1000000', kind: 'OTHER' }],
    });
  });

  it('저축·투자 거래가 없으면 안내를 보이지 않는다', async () => {
    setup();
    await upload(FILE_ROWS);
    expect(screen.queryByText(/기본으로 제외했습니다/)).toBeNull();
  });

  it('모두 제외하면 등록할 수 없다', async () => {
    setup();
    await upload([FILE_ROWS[0]]);
    fireEvent.click(screen.getByLabelText('2행 제외'));
    fireEvent.click(screen.getByLabelText(/기간의 기존 지출 거래를 덮어씁니다/));
    expect(screen.getByRole('button', { name: /지출 0건 등록/ })).toBeDisabled();
  });
});

/** 한 표 안의 종류 선택 (기타 카드와 월 표에 같은 행이 있으면 표를 정해서 고른다) */
const selectIn = (table: HTMLElement, label: string, option: string) => {
  fireEvent.mouseDown(within(table).getByRole('combobox', { name: label }));
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
};

/** 2월 2건(행 2·5)·3월 2건(행 3·4), 기타는 2월 금융 수수료(행 5)와 3월 세금(행 4) */
const MONTH_ROWS: BanksaladRow[] = [
  { date: '2026-02-10', amount: -5000, content: '2월식당' },
  { date: '2026-03-05', amount: -12000, content: '3월식당' },
  { date: '2026-03-06', amount: -30000, category: '금융', subcategory: '세금/과태료', content: '가짜세금' },
  { date: '2026-02-20', amount: -80000, category: '금융', subcategory: '은행', content: '가짜수수료' },
];

describe('ExpensesPage 월 탭', () => {
  it('월 탭에 월·건수·등록 대상 합계를 보이고, 가장 이른 달의 거래만 표에 보인다', async () => {
    setup();
    await upload(MONTH_ROWS);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      '2026년 2월 · 2건 · 85,000원',
      '2026년 3월 · 2건 · 42,000원',
    ]);
    expect(screen.getByRole('tab', { name: /2026년 2월/ })).toHaveAttribute('aria-selected', 'true');
    const table = screen.getByRole('table', { name: '미리보기 거래' });
    expect(within(table).getByText('2월식당')).toBeInTheDocument();
    expect(within(table).queryByText('3월식당')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /2026년 3월/ }));
    expect(within(table).getByText('3월식당')).toBeInTheDocument();
    expect(within(table).queryByText('2월식당')).toBeNull();
  });

  it('탭 합계는 제외한 거래를 뺀다', async () => {
    setup();
    await upload(MONTH_ROWS);
    fireEvent.click(within(screen.getByRole('table', { name: '미리보기 거래' })).getByLabelText('5행 제외'));
    expect(screen.getByRole('tab', { name: /2026년 2월/ })).toHaveTextContent('2026년 2월 · 2건 · 5,000원');
    expect(screen.getByRole('tab', { name: /2026년 3월/ })).toHaveTextContent('2026년 3월 · 2건 · 42,000원');
  });

  it('달을 바꾸면 첫 쪽으로 돌아가고, 한 달 안에서는 100건씩 나눈다', async () => {
    setup();
    const rows: BanksaladRow[] = Array.from({ length: 101 }, (_, i) => ({ date: '2026-02-10', amount: -1000, content: `2월${i}` }));
    await upload([...rows, { date: '2026-03-05', amount: -2000, content: '3월식당' }]);
    expect(screen.getByText('1–100 / 101건')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /다음 페이지/ }));
    expect(screen.getByText('101–101 / 101건')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /2026년 3월/ }));
    expect(screen.getByText('1–1 / 1건')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /2026년 2월/ }));
    expect(screen.getByText('1–100 / 101건')).toBeInTheDocument();
  });
});

describe('ExpensesPage 기타 확인 카드', () => {
  it('처음 기타였던 거래만 최신순으로 보이고 건수를 제목에 적는다', async () => {
    setup();
    await upload(MONTH_ROWS);
    expect(screen.getByText('기타로 분류된 거래 2건 — 지출이 맞는지 먼저 확인하세요')).toBeInTheDocument();
    expect(screen.getByText(/세금 납부, 금융, 예금·투자 이동처럼 지출이 아닐 수 있는 거래입니다/)).toBeInTheDocument();
    const card = screen.getByRole('table', { name: '기타 거래 확인' });
    const bodyRows = within(card).getAllByRole('row').slice(1);
    expect(bodyRows).toHaveLength(2);
    expect(bodyRows[0]).toHaveTextContent('가짜세금');
    expect(bodyRows[1]).toHaveTextContent('가짜수수료');
    expect(within(card).queryByText('2월식당')).toBeNull();
    expect(within(card).queryByText('3월식당')).toBeNull();
  });

  it('기타 거래가 없으면 카드를 보이지 않는다', async () => {
    setup();
    await upload(FILE_ROWS);
    expect(screen.queryByRole('table', { name: '기타 거래 확인' })).toBeNull();
    expect(screen.queryByText(/기타로 분류된 거래/)).toBeNull();
  });

  it('카드에서 제외를 체크하면 월 표에도 반영되고, 월 표에서 풀면 카드도 풀린다', async () => {
    setup();
    await upload(MONTH_ROWS);
    fireEvent.click(screen.getByRole('tab', { name: /2026년 3월/ }));
    const card = screen.getByRole('table', { name: '기타 거래 확인' });
    const month = screen.getByRole('table', { name: '미리보기 거래' });
    expect(within(month).getByLabelText('4행 제외')).not.toBeChecked();

    fireEvent.click(within(card).getByLabelText('4행 제외'));
    expect(within(month).getByLabelText('4행 제외')).toBeChecked();
    expect(screen.getByText('지출 거래').nextSibling).toHaveTextContent('3건 (1건 제외 선택)');
    expect(screen.getByRole('tab', { name: /2026년 3월/ })).toHaveTextContent('2026년 3월 · 2건 · 12,000원');

    fireEvent.click(within(month).getByLabelText('4행 제외'));
    expect(within(card).getByLabelText('4행 제외')).not.toBeChecked();
  });

  it('카드에서 종류를 바꾸면 월 표에 반영되고 그 거래는 카드에 남는다', async () => {
    setup();
    await upload(MONTH_ROWS);
    fireEvent.click(screen.getByRole('tab', { name: /2026년 3월/ }));
    const card = screen.getByRole('table', { name: '기타 거래 확인' });
    const month = screen.getByRole('table', { name: '미리보기 거래' });

    selectIn(card, '4행 종류', '생활비');
    expect(within(month).getByRole('combobox', { name: '4행 종류' })).toHaveTextContent('생활비');
    expect(within(card).getByRole('combobox', { name: '4행 종류' })).toHaveTextContent('생활비');
    expect(screen.getByText('기타로 분류된 거래 2건 — 지출이 맞는지 먼저 확인하세요')).toBeInTheDocument();
    expect(within(card).getByText('가짜세금')).toBeInTheDocument();
    expect(screen.getByText('기타 합계').nextSibling).toHaveTextContent('80,000원');
  });

  it('카드에서 제외한 거래는 등록 본문에서 빠진다', async () => {
    setup({ 'POST /expense-transactions/import': { deletedCount: 0, insertedCount: 3 } });
    await upload(MONTH_ROWS);
    fireEvent.click(within(screen.getByRole('table', { name: '기타 거래 확인' })).getByLabelText('4행 제외'));
    fireEvent.click(screen.getByLabelText(/2026-02-10~2026-03-06 기간의 기존 지출 거래를 덮어씁니다/));
    fireEvent.click(screen.getByRole('button', { name: /지출 3건 등록/ }));
    await screen.findByText(/등록한 거래 3건/);
    const body = requestCalls('POST', '/expense-transactions/import')[0].body as { transactions: { content: string }[] };
    expect(body.transactions.map((t) => t.content).sort()).toEqual(['2월식당', '3월식당', '가짜수수료']);
  });

  it('저축·투자 거래는 카드에 제외된 상태로 보인다', async () => {
    setup();
    await upload([
      FILE_ROWS[0],
      { date: '2026-03-10', amount: -1000000, category: '금융', subcategory: '증권/투자', content: '6064152899286', paymentMethod: '은행B' },
    ]);
    const card = screen.getByRole('table', { name: '기타 거래 확인' });
    expect(within(card).getByText('6064152899286')).toBeInTheDocument();
    expect(within(card).getByLabelText('3행 제외')).toBeChecked();
  });
});

describe('ExpensesPage 저장된 내역', () => {
  it('월별 합계 표에 종류별 금액과 합계·월평균을 보인다', async () => {
    setup();
    const table = await screen.findByRole('table', { name: '월별 지출 합계' });
    expect(requestCalls('GET', '/expense-transactions/summary')[0].query).toEqual({ year: THIS_YEAR });
    const row3 = within(table).getByRole('button', { name: `${THIS_YEAR}년 3월` }).closest('tr') as HTMLElement;
    expect(within(row3).getByText('1,000,000원')).toBeInTheDocument(); // 합계
    expect(within(row3).getByText('700,000원')).toBeInTheDocument(); // 고정비
    expect(within(row3).getByText('300,000원')).toBeInTheDocument(); // 생활비
    const totalRow = within(table).getByRole('cell', { name: '합계' }).closest('tr') as HTMLElement;
    expect(within(totalRow).getByText('1,500,000원')).toBeInTheDocument();
    const averageRow = within(table).getByText('월평균 (2개월)').closest('tr') as HTMLElement;
    expect(within(averageRow).getByText('750,000원')).toBeInTheDocument();
    expect(within(averageRow).getByText('350,000원')).toBeInTheDocument();
    expect(within(averageRow).getByText('400,000원')).toBeInTheDocument();
  });

  it('거래가 없으면 업로드를 안내한다', async () => {
    setup({ 'GET /expense-transactions/summary': expenseSummaryResponse({ monthCount: 0, months: [], fillItems: [] }) });
    expect(await screen.findByText(`${THIS_YEAR}년에 저장된 지출 거래가 없어요`)).toBeInTheDocument();
    expect(screen.getByText(/위에서 뱅크샐러드 엑셀 파일을 올리면/)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: '월별 지출 합계' })).toBeNull();
  });

  it('연도를 바꾸면 그 연도의 합계를 다시 조회한다', async () => {
    setup({
      'GET /expense-transactions/summary': (o: { query?: Record<string, unknown> }) =>
        o.query?.year === THIS_YEAR - 1
          ? expenseSummaryResponse({ monthCount: 0, months: [], fillItems: [] })
          : expenseSummaryResponse(),
    });
    await screen.findByRole('table', { name: '월별 지출 합계' });
    selectOption('연도', `${THIS_YEAR - 1}년`);
    expect(await screen.findByText(`${THIS_YEAR - 1}년에 저장된 지출 거래가 없어요`)).toBeInTheDocument();
  });

  it('월을 고르면 그달 거래를 조회하고, 같은 일시 거래의 종류를 바꾸면 그 거래의 키로 저장한 뒤 다시 조회한다', async () => {
    let kind: 'FIXED' | 'OTHER' = 'FIXED';
    setup({
      // 일시가 같은 두 거래: 월세는 sequence 1, 관리비는 sequence 2
      'GET /expense-transactions': () => [
        expenseTransaction({ sequence: 2, content: '가짜관리비', amount: '50000', kind: 'FIXED' }),
        expenseTransaction({ kind }),
      ],
      'PATCH /expense-transactions': (o: { body?: unknown }) => {
        kind = (o.body as { kind: 'OTHER' }).kind;
        return expenseTransaction({ kind });
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    const list = await screen.findByRole('table', { name: `${THIS_YEAR}년 3월 거래` });
    expect(requestCalls('GET', '/expense-transactions')[0].query).toEqual({ year: THIS_YEAR, month: 3 });
    expect(within(list).getAllByText(`${THIS_YEAR}.03.05 19:08`)).toHaveLength(2);
    expect(within(list).getByText('가짜월세')).toBeInTheDocument();
    expect(within(list).getByText('700,000원')).toBeInTheDocument();

    selectOption(`${THIS_YEAR}.03.05 19:08 가짜월세 종류`, '기타');
    await waitFor(() => expect(requestCalls('PATCH', '/expense-transactions')).toHaveLength(1));
    expect(requestCalls('PATCH', '/expense-transactions')[0].body).toEqual({
      occurredAt: `${THIS_YEAR}-03-05T19:08:06`,
      sequence: 1,
      kind: 'OTHER',
    });
    // 변경 뒤 목록과 합계를 다시 조회한다
    await waitFor(() => expect(requestCalls('GET', '/expense-transactions')).toHaveLength(2));
    expect(requestCalls('GET', '/expense-transactions/summary').length).toBeGreaterThan(1);
    expect(screen.getByRole('combobox', { name: `${THIS_YEAR}.03.05 19:08 가짜월세 종류` })).toHaveTextContent('기타');
    expect(screen.getByRole('combobox', { name: `${THIS_YEAR}.03.05 19:08 가짜관리비 종류` })).toHaveTextContent('고정비');
  });

  it('종류를 저장하는 동안에는 일시가 같은 다른 거래가 아니라 그 거래의 선택만 비활성이다', async () => {
    let finish: () => void = () => undefined;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    setup({
      'GET /expense-transactions': [
        expenseTransaction({ sequence: 2, content: '가짜관리비', amount: '50000' }),
        expenseTransaction(),
      ],
      'PATCH /expense-transactions': () => pending.then(() => expenseTransaction({ kind: 'OTHER' })),
    });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    await screen.findByRole('table', { name: `${THIS_YEAR}년 3월 거래` });
    selectOption(`${THIS_YEAR}.03.05 19:08 가짜월세 종류`, '기타');

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: `${THIS_YEAR}.03.05 19:08 가짜월세 종류` })).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(screen.getByRole('combobox', { name: `${THIS_YEAR}.03.05 19:08 가짜관리비 종류` })).not.toHaveAttribute('aria-disabled', 'true');
    finish();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: `${THIS_YEAR}.03.05 19:08 가짜월세 종류` })).not.toHaveAttribute('aria-disabled', 'true'),
    );
  });

  it('삭제 아이콘을 누르고 확인하면 DELETE를 보내고 목록·합계를 다시 조회한다', async () => {
    let deleted = false;
    setup({
      'GET /expense-transactions': () => (deleted ? [] : [expenseTransaction({ content: '6064152899286', amount: '1000000' })]),
      'DELETE /expense-transactions': () => {
        deleted = true;
        return undefined;
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    const list = await screen.findByRole('table', { name: `${THIS_YEAR}년 3월 거래` });
    fireEvent.click(within(list).getByRole('button', { name: `${THIS_YEAR}.03.05 19:08 6064152899286 거래 삭제` }));

    const dialog = await screen.findByRole('dialog', { name: '지출 거래 삭제' });
    expect(within(dialog).getByText(`${THIS_YEAR}.03.05 19:08`)).toBeInTheDocument();
    expect(within(dialog).getByText('6064152899286')).toBeInTheDocument();
    expect(within(dialog).getByText('1,000,000원')).toBeInTheDocument();
    expect(within(dialog).getByText('같은 기간 파일을 다시 등록하면 이 거래도 다시 들어옵니다.')).toBeInTheDocument();
    expect(requestCalls('DELETE', '/expense-transactions')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(requestCalls('DELETE', '/expense-transactions')).toHaveLength(1));
    expect(requestCalls('DELETE', '/expense-transactions')[0].query).toEqual({
      occurredAt: `${THIS_YEAR}-03-05T19:08:06`,
      sequence: 1,
    });
    expect(await screen.findByText(/6064152899286 거래를 삭제했습니다/)).toBeInTheDocument();
    await waitFor(() => expect(requestCalls('GET', '/expense-transactions')).toHaveLength(2));
    expect(requestCalls('GET', '/expense-transactions/summary').length).toBeGreaterThan(1);
    expect(await screen.findByText('이 달에 저장된 거래가 없어요')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('삭제 확인에서 취소하면 DELETE를 보내지 않는다', async () => {
    setup({ 'GET /expense-transactions': [expenseTransaction()] });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}.03.05 19:08 가짜월세 거래 삭제` }));
    const dialog = await screen.findByRole('dialog', { name: '지출 거래 삭제' });
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requestCalls('DELETE', '/expense-transactions')).toHaveLength(0);
  });

  it('삭제가 실패하면 대화상자에 오류를 보이고 닫지 않는다', async () => {
    setup({
      'GET /expense-transactions': [expenseTransaction()],
      'DELETE /expense-transactions': apiError(404, '지출 거래를 찾을 수 없습니다.'),
    });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}.03.05 19:08 가짜월세 거래 삭제` }));
    const dialog = await screen.findByRole('dialog', { name: '지출 거래 삭제' });
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
    expect(await within(dialog).findByText('지출 거래를 찾을 수 없습니다.')).toBeInTheDocument();
  });

  it('종류 변경이 실패하면 오류를 알린다', async () => {
    setup({
      'GET /expense-transactions': [expenseTransaction()],
      'PATCH /expense-transactions': apiError(404, '거래를 찾을 수 없습니다.'),
    });
    fireEvent.click(await screen.findByRole('button', { name: `${THIS_YEAR}년 3월` }));
    await screen.findByRole('table', { name: `${THIS_YEAR}년 3월 거래` });
    selectOption(`${THIS_YEAR}.03.05 19:08 가짜월세 종류`, '기타');
    expect(await screen.findByText(/종류를 바꾸지 못했습니다/)).toBeInTheDocument();
  });
});
