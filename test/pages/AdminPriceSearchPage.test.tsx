import { screen } from '@testing-library/react';
import type { PriceSearchItem } from '../../src/api/types';
import { AdminPriceSearchPage } from '../../src/pages/AdminPriceSearchPage';
import { columnHeaderTexts, mockApi, renderPage } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

const ITEMS: PriceSearchItem[] = [
  {
    securityId: 'KR7005930003',
    name: '삼성전자',
    lastSearchDate: '2026-11-27',
    createdAt: '2026-11-27T07:00:00.000Z',
    updatedAt: '2026-11-27T07:00:00.000Z',
  },
];

describe('AdminPriceSearchPage', () => {
  it('종목이 첫 열이고 왼쪽에 고정된다', async () => {
    mockApi({ 'GET /admin/security-searches/price': ITEMS });
    renderPage(<AdminPriceSearchPage />, { route: '/admin/price-searches', path: '/admin/price-searches' });

    const name = await screen.findByText('삼성전자');
    expect(columnHeaderTexts(screen.getByRole('table')).slice(0, 2)).toEqual(['종목', '마지막 확인일']);
    expect(screen.getByRole('columnheader', { name: '종목' })).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(name.closest('td')).toHaveStyle({ position: 'sticky', left: '0px' });
    expect(screen.queryByText('KR7005930003')).toBeNull();
  });
});
