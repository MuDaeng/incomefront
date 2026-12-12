import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { TaxFreeDividendItem } from '../../src/api/types';
import { AdminTaxFreeDividendPage } from '../../src/pages/AdminTaxFreeDividendPage';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const ITEMS: TaxFreeDividendItem[] = [
  {
    securityId: 'KR7316140003',
    name: '우리금융지주',
    from: '2026-01-01',
    to: null,
    memo: '자본준비금 감액배당',
    createdAt: '2026-11-30T01:00:00.000Z',
    updatedAt: '2026-11-30T01:00:00.000Z',
  },
];

const SECURITIES = [
  { id: 'KR7316140003', symbol: '316140', name: '우리금융지주', currency: 'KRW', closingPrice: '25000', priceDate: '2026-11-28' },
  { id: 'US7561091049', symbol: 'O', name: '리얼티 인컴', currency: 'USD', closingPrice: '57.12', priceDate: '2026-11-28' },
];

const render = () =>
  renderPage(<AdminTaxFreeDividendPage />, { route: '/admin/tax-free-dividends', path: '/admin/tax-free-dividends' });

/** 종목 검색에서 이름으로 고른다 */
const pickSecurity = async (name: string) => {
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('combobox', { name: '종목' }), { target: { value: name } });
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(name) }));
};

/** MUI X 날짜 필드는 숨은 input에 값을 넣어 바꾼다 */
const setDate = (label: string, value: string) => {
  const group = screen.getByRole('group', { name: label });
  const input = group.parentElement!.querySelector('input') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
};

describe('AdminTaxFreeDividendPage', () => {
  it('지정 목록을 종목명으로 보여 주고 ISIN은 보여 주지 않는다', async () => {
    mockApi({ 'GET /admin/tax-free-dividends': ITEMS });
    render();

    expect(await screen.findByText('우리금융지주')).toBeInTheDocument();
    expect(screen.getByText('2026.01.01')).toBeInTheDocument();
    expect(screen.getByText('끝 없음')).toBeInTheDocument();
    expect(screen.getByText('자본준비금 감액배당')).toBeInTheDocument();
    expect(screen.queryByText('KR7316140003')).toBeNull();
  });

  it('지정이 없으면 빈 상태', async () => {
    mockApi({ 'GET /admin/tax-free-dividends': [] });
    render();
    expect(await screen.findByText('비과세로 지정한 배당이 없습니다.')).toBeInTheDocument();
  });

  it('기간을 등록하면 종목·시작일·메모를 보내고 마지막일을 비우면 보내지 않는다', async () => {
    mockApi({
      'GET /admin/tax-free-dividends': [],
      'GET /securities': SECURITIES,
      'POST /admin/tax-free-dividends': ITEMS[0],
    });
    render();
    fireEvent.click(await screen.findByRole('button', { name: '기간 등록' }));

    await pickSecurity('우리금융지주');
    setDate('시작 기준일', '2026.01.01');
    fireEvent.change(screen.getByRole('textbox', { name: '메모' }), { target: { value: ' 감액배당 ' } });
    fireEvent.click(screen.getByRole('button', { name: '등록' }));

    await waitFor(() => expect(requestCalls('POST', '/admin/tax-free-dividends')).toHaveLength(1));
    expect(requestCalls('POST', '/admin/tax-free-dividends')[0].body).toEqual({
      securityId: 'KR7316140003',
      from: '2026-01-01',
      memo: '감액배당',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('미국 종목을 고르면 안내하고 등록할 수 없다', async () => {
    mockApi({ 'GET /admin/tax-free-dividends': [], 'GET /securities': SECURITIES });
    render();
    fireEvent.click(await screen.findByRole('button', { name: '기간 등록' }));

    await pickSecurity('리얼티 인컴');

    expect(screen.getByText(/^국내 종목만 지정할 수 있어요/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '등록' })).toBeDisabled();
  });

  it('시작일 없이 등록을 누르면 요청하지 않고 안내한다', async () => {
    mockApi({ 'GET /admin/tax-free-dividends': [], 'GET /securities': SECURITIES });
    render();
    fireEvent.click(await screen.findByRole('button', { name: '기간 등록' }));

    await pickSecurity('우리금융지주');
    fireEvent.click(screen.getByRole('button', { name: '등록' }));

    expect(screen.getByText('시작 기준일을 입력하세요.')).toBeInTheDocument();
    expect(requestCalls('POST', '/admin/tax-free-dividends')).toHaveLength(0);
  });

  it('삭제를 확인하면 종목·시작일로 지우고, 실패하면 서버 메시지를 보여 준다', async () => {
    mockApi({
      'GET /admin/tax-free-dividends': ITEMS,
      'DELETE /admin/tax-free-dividends': apiError(404, '비과세 배당 지정을 찾을 수 없습니다.'),
    });
    render();

    fireEvent.click(await screen.findByRole('button', { name: '우리금융지주 2026.01.01 삭제' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('2026.01.01 ~ 끝 없음')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));

    expect(await within(dialog).findByText('비과세 배당 지정을 찾을 수 없습니다.')).toBeInTheDocument();
    expect(requestCalls('DELETE', '/admin/tax-free-dividends')[0].query).toEqual({
      securityId: 'KR7316140003',
      from: '2026-01-01',
    });
  });
});

describe('AdminTaxFreeDividendPage 표의 고정 열', () => {
  it('종목이 첫 열이고 왼쪽에 고정된다', async () => {
    mockApi({ 'GET /admin/tax-free-dividends': ITEMS });
    render();
    const name = await screen.findByText('우리금융지주');
    const table = screen.getByRole('table');
    expect(columnHeaderTexts(table)[0]).toBe('종목');
    expect(screen.getByRole('columnheader', { name: '종목' })).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(name.closest('td')).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(name.closest('tr')?.firstElementChild).toBe(name.closest('td'));
  });
});
