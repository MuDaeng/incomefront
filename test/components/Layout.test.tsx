import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from '../../src/components/Layout';
import { renderPage } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  request: vi.fn(),
}));
vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ logout: vi.fn(), isAdmin: false }),
}));

const renderLayout = () =>
  renderPage(
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<p>잔고 화면</p>} />
        <Route path="notifications" element={<p>알림 화면</p>} />
      </Route>
    </Routes>,
  );

describe('Layout', () => {
  it('알림 설정은 사이드 메뉴가 아니라 헤더의 로그아웃 왼쪽에 있고, 누르면 화면이 열린다', () => {
    renderLayout();

    const header = within(screen.getByRole('banner'));
    const link = header.getByRole('link', { name: '알림 설정' });
    expect(within(screen.getByRole('navigation')).queryByText('알림 설정')).toBeNull();
    expect(link.compareDocumentPosition(header.getByRole('button', { name: '로그아웃' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    fireEvent.click(link);

    expect(screen.getByText('알림 화면')).toBeInTheDocument();
    expect(link).toHaveAttribute('aria-current', 'page');
  });
});
