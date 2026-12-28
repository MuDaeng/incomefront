import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { StockSplitItem } from '../../src/api/types';
import { AdminStockSplitPage } from '../../src/pages/AdminStockSplitPage';
import { apiError, columnHeaderTexts, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const item = (overrides: Partial<StockSplitItem>): StockSplitItem => ({
  securityId: 'US0378331005',
  name: '애플',
  symbol: 'AAPL',
  effectiveDate: '2026-05-04',
  ratioFrom: '1',
  ratioTo: '4',
  source: 'MASSIVE',
  createdAt: '2026-05-01T01:00:00.000Z',
  updatedAt: '2026-05-01T01:00:00.000Z',
  ...overrides,
});

const ITEMS = [
  item({}),
  item({ securityId: 'KR7005930003', name: '삼성전자', symbol: '005930', effectiveDate: '2026-03-02', ratioFrom: '10', ratioTo: '1', source: 'MANUAL' }),
];

const SECURITIES = [
  { id: 'US0378331005', symbol: 'AAPL', name: '애플', currency: 'USD', closingPrice: '190', priceDate: '2026-11-28' },
];

const render = () =>
  renderPage(<AdminStockSplitPage />, { route: '/admin/stock-splits', path: '/admin/stock-splits' });

describe('AdminStockSplitPage', () => {
  it('목록을 종목명·비율·출처로 보여 주고, 직접 등록분만 삭제할 수 있다', async () => {
    mockApi({ 'GET /admin/stock-splits': ITEMS });
    render();

    expect(await screen.findByText('애플')).toBeInTheDocument();
    expect(columnHeaderTexts(screen.getByRole('table')).slice(0, 4)).toEqual(['종목', '적용일', '비율', '출처']);
    expect(screen.getByRole('columnheader', { name: '종목' })).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(screen.getByText('AAPL')).toBeInTheDocument();
    expect(screen.getByText('2건')).toBeInTheDocument();
    expect(screen.getByText('1주 → 4주')).toBeInTheDocument();
    expect(screen.getByText('10주 → 1주')).toBeInTheDocument();
    expect(screen.getByText('자동 (Massive)')).toBeInTheDocument();
    expect(screen.getByText('직접 등록')).toBeInTheDocument();
    expect(screen.queryByText('US0378331005')).toBeNull();
    expect(screen.getAllByRole('button', { name: /삭제$/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      '삼성전자 2026.03.02 삭제',
    ]);
  });

  it('종목명이나 심볼로 검색하고, 맞는 것이 없으면 안내한다', async () => {
    mockApi({ 'GET /admin/stock-splits': ITEMS });
    render();
    await screen.findByText('애플');
    const search = screen.getByRole('textbox', { name: '종목 검색' });

    fireEvent.change(search, { target: { value: '삼성' } });
    expect(screen.getByText('삼성전자')).toBeInTheDocument();
    expect(screen.queryByText('애플')).toBeNull();
    expect(screen.getByText('1 / 2건')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'aapl' } });
    expect(screen.getByText('애플')).toBeInTheDocument();
    expect(screen.queryByText('삼성전자')).toBeNull();

    fireEvent.change(search, { target: { value: '없는 종목' } });
    expect(screen.getByText('검색 결과가 없습니다.')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByText('애플')).toBeInTheDocument();
    expect(screen.getByText('삼성전자')).toBeInTheDocument();
    expect(requestCalls('GET', '/admin/stock-splits')).toHaveLength(1);
  });

  it('없으면 빈 상태', async () => {
    mockApi({ 'GET /admin/stock-splits': [] });
    render();
    expect(await screen.findByText('등록된 주식 분할이 없습니다.')).toBeInTheDocument();
  });

  it('안내를 보여 주고, 빠진 값이 있으면 요청하지 않으며, 입력하면 등록한다', async () => {
    mockApi({
      'GET /admin/stock-splits': [],
      'GET /securities': SECURITIES,
      'POST /admin/stock-splits': undefined,
    });
    render();
    fireEvent.click(await screen.findByRole('button', { name: '분할 등록' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('이미 분할된 수량으로 입력한 매수분은 두 번 환산되니 확인하세요.')).toBeInTheDocument();
    expect(within(dialog).getByText(/ETF 분할과 무상증자는 자동으로 수집되지 않아/)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole('combobox', { name: '종목' }), { target: { value: '애플' } });
    fireEvent.click(await screen.findByRole('option', { name: /애플/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: '등록' }));
    expect(within(dialog).getByText('적용일을 입력하세요.')).toBeInTheDocument();
    expect(requestCalls('POST', '/admin/stock-splits')).toHaveLength(0);

    const group = within(dialog).getByRole('group', { name: '적용일' });
    fireEvent.change(group.parentElement!.querySelector('input') as HTMLInputElement, {
      target: { value: '2026.05.04' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: '분할 전 주식 수' }), { target: { value: '1' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: '분할 후 주식 수' }), { target: { value: '4' } });
    expect(within(dialog).getByText('1주 → 4주')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '등록' }));

    await waitFor(() => expect(requestCalls('POST', '/admin/stock-splits')).toHaveLength(1));
    expect(requestCalls('POST', '/admin/stock-splits')[0].body).toEqual({
      securityId: 'US0378331005',
      effectiveDate: '2026-05-04',
      ratioFrom: '1',
      ratioTo: '4',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('삭제를 확인하면 종목·적용일로 지우고, 실패하면 서버 메시지를 보여 준다', async () => {
    mockApi({
      'GET /admin/stock-splits': ITEMS,
      'DELETE /admin/stock-splits': apiError(400, '자동 수집한 분할은 삭제할 수 없습니다.'),
    });
    render();

    fireEvent.click(await screen.findByRole('button', { name: '삼성전자 2026.03.02 삭제' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('10주 → 1주')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제' }));

    expect(await within(dialog).findByText('자동 수집한 분할은 삭제할 수 없습니다.')).toBeInTheDocument();
    expect(requestCalls('DELETE', '/admin/stock-splits')[0].query).toEqual({
      securityId: 'KR7005930003',
      effectiveDate: '2026-03-02',
    });
  });
});
