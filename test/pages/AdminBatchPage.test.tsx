import { screen, waitFor } from '@testing-library/react';
import { AdminBatchPage } from '../../src/pages/AdminBatchPage';
import { mockApi, renderPage, requestCalls, selectOption } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));

describe('AdminBatchPage', () => {
  it.each([
    ['휴장일 (market-holidays)', 'market-holidays'],
    ['국내 배당·분할 (domestic-dividends)', 'domestic-dividends'],
  ])('잡 필터에서 %s를 고르면 그 이름으로 조회한다', async (label, name) => {
    mockApi({ 'GET /admin/batch-histories': [] });
    renderPage(<AdminBatchPage />, { route: '/admin/batches', path: '/admin/batches' });
    await screen.findByText('실행 기록이 없습니다.');

    selectOption('잡', label);

    await waitFor(() => expect(requestCalls('GET', '/admin/batch-histories').at(-1)?.query).toMatchObject({ name }));
  });
});
