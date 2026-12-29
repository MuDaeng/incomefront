import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { HighDividendCompanyItem } from '../../src/api/types';
import { AdminHighDividendPage } from '../../src/pages/AdminHighDividendPage';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls, selectOption } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const ITEMS: HighDividendCompanyItem[] = [
  {
    securityId: 'KR7316140003',
    name: '우리금융지주',
    symbol: '316140',
    year: 2026,
    memo: '2026-03-20 공시',
    createdAt: '2026-11-30T01:00:00.000Z',
    updatedAt: '2026-11-30T01:00:00.000Z',
  },
];

const SECURITIES = [
  { id: 'KR7316140003', symbol: '316140', name: '우리금융지주', currency: 'KRW', closingPrice: '25000', priceDate: '2026-11-28' },
  { id: 'US7561091049', symbol: 'O', name: '리얼티 인컴', currency: 'USD', closingPrice: '57.12', priceDate: '2026-11-28' },
];

const render = () =>
  renderPage(<AdminHighDividendPage />, {
    route: '/admin/high-dividend-companies',
    path: '/admin/high-dividend-companies',
  });

/** 등록 창을 열고 종목 검색에서 이름으로 고른다 */
const openAndPick = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: '종목 등록' }));
  const dialog = screen.getByRole('dialog');
  fireEvent.change(within(dialog).getByRole('combobox', { name: '종목' }), { target: { value: name } });
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(name) }));
  return dialog;
};

describe('AdminHighDividendPage', () => {
  it('등록 목록을 종목명·심볼·지급 연도·메모로 보여 주고 ISIN은 보여 주지 않는다', async () => {
    mockApi({ 'GET /admin/high-dividend-companies': ITEMS });
    render();

    const name = await screen.findByText('우리금융지주');
    expect(screen.getByText('316140')).toBeInTheDocument();
    expect(screen.getByText('2026년')).toBeInTheDocument();
    expect(screen.getByText('2026-03-20 공시')).toBeInTheDocument();
    expect(screen.queryByText('KR7316140003')).toBeNull();
    expect(columnHeaderTexts(screen.getByRole('table'))[0]).toBe('종목');
    expect(name.closest('td')).toHaveStyle({ position: 'sticky', left: '0px' });
  });

  it('대상 확인처를 새 창 링크로 보여 준다', async () => {
    mockApi({ 'GET /admin/high-dividend-companies': [] });
    render();

    const link = screen.getByRole('link', { name: 'KIND 기업 밸류업 정보 → 고배당기업' });
    expect(link).toHaveAttribute('href', 'https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(await screen.findByText('등록한 고배당기업이 없습니다.')).toBeInTheDocument();
  });

  it('종목·지급 연도·메모를 보낸다', async () => {
    mockApi({
      'GET /admin/high-dividend-companies': [],
      'GET /securities': SECURITIES,
      'POST /admin/high-dividend-companies': ITEMS[0],
    });
    render();

    const dialog = await openAndPick('우리금융지주');
    selectOption('배당 지급 연도', '2027년');
    fireEvent.change(within(dialog).getByLabelText('메모'), { target: { value: ' 2027 공시 ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '등록' }));

    await waitFor(() => expect(requestCalls('POST', '/admin/high-dividend-companies')).toHaveLength(1));
    expect(requestCalls('POST', '/admin/high-dividend-companies')[0].body).toEqual({
      securityId: 'KR7316140003',
      year: 2027,
      memo: '2027 공시',
    });
  });

  it('서버가 ETF·리츠를 거절하면 그 문구를 창에 보여 준다', async () => {
    const message = '고배당기업은 원화(KRW) 개별주식만 지정할 수 있습니다. (ETF·리츠 등 제외)';
    mockApi({
      'GET /admin/high-dividend-companies': [],
      'GET /securities': SECURITIES,
      'POST /admin/high-dividend-companies': apiError(400, message),
    });
    render();

    const dialog = await openAndPick('우리금융지주');
    fireEvent.click(within(dialog).getByRole('button', { name: '등록' }));

    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });

  it('미국 종목은 고르자마자 안내하고 등록할 수 없다', async () => {
    mockApi({ 'GET /admin/high-dividend-companies': [], 'GET /securities': SECURITIES });
    render();

    const dialog = await openAndPick('리얼티 인컴');

    expect(within(dialog).getByText('국내 종목만 등록할 수 있어요.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '등록' })).toBeDisabled();
  });

  it('삭제를 확인하면 종목·연도로 지운다', async () => {
    mockApi({ 'GET /admin/high-dividend-companies': ITEMS, 'DELETE /admin/high-dividend-companies': null });
    render();

    fireEvent.click(await screen.findByRole('button', { name: '우리금융지주 2026년 삭제' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(requestCalls('DELETE', '/admin/high-dividend-companies')).toHaveLength(1));
    expect(requestCalls('DELETE', '/admin/high-dividend-companies')[0].query).toEqual({
      securityId: 'KR7316140003',
      year: 2026,
    });
    // 지운 뒤 목록을 다시 받는다
    await waitFor(() => expect(requestCalls('GET', '/admin/high-dividend-companies').length).toBeGreaterThan(1));
  });
});
