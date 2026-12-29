import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '../../src/pages/AdminLayout';

// App.tsx와 같은 admin 하위 라우트 구성. 각 화면은 stub으로 바꿔 탭 전환만 본다
const renderAdmin = (route: string) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="batches" replace />} />
          <Route path="batches" element={<p>배치 화면</p>} />
          <Route path="price-searches" element={<p>시세 화면</p>} />
          <Route path="client-tokens" element={<p>토큰 화면</p>} />
          <Route path="tax-free-dividends" element={<p>비과세 화면</p>} />
          <Route path="stock-splits" element={<p>분할 화면</p>} />
          <Route path="request-logs" element={<p>요청 기록 화면</p>} />
          <Route path="high-dividend-companies" element={<p>고배당 화면</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe('AdminLayout', () => {
  it('/admin은 배치 이력 탭으로 이동한다', () => {
    renderAdmin('/admin');

    expect(screen.getByText('배치 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '배치 이력' })).toHaveAttribute('aria-selected', 'true');
  });

  it('경로에 맞는 탭이 선택된다', () => {
    renderAdmin('/admin/client-tokens');

    expect(screen.getByText('토큰 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '토큰 갱신 이력' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '배치 이력' })).toHaveAttribute('aria-selected', 'false');
  });

  it('탭을 누르면 그 화면으로 바뀐다', () => {
    renderAdmin('/admin/batches');

    fireEvent.click(screen.getByRole('tab', { name: '시세 조회 이력' }));

    expect(screen.getByText('시세 화면')).toBeInTheDocument();
    expect(screen.queryByText('배치 화면')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '시세 조회 이력' })).toHaveAttribute('aria-selected', 'true');
  });

  it('감액배당(비과세) 탭으로 지정 화면을 연다', () => {
    renderAdmin('/admin/batches');

    fireEvent.click(screen.getByRole('tab', { name: '감액배당(비과세)' }));

    expect(screen.getByText('비과세 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '감액배당(비과세)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('주식 분할 탭으로 분할 화면을 연다', () => {
    renderAdmin('/admin/batches');

    fireEvent.click(screen.getByRole('tab', { name: '주식 분할' }));

    expect(screen.getByText('분할 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '주식 분할' })).toHaveAttribute('aria-selected', 'true');
  });

  it('고배당기업 탭으로 등록 화면을 연다', () => {
    renderAdmin('/admin/batches');

    fireEvent.click(screen.getByRole('tab', { name: '고배당기업' }));

    expect(screen.getByText('고배당 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '고배당기업' })).toHaveAttribute('aria-selected', 'true');
  });

  it('요청 기록 탭으로 요청 기록 화면을 연다', () => {
    renderAdmin('/admin/batches');

    fireEvent.click(screen.getByRole('tab', { name: '요청 기록' }));

    expect(screen.getByText('요청 기록 화면')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '요청 기록' })).toHaveAttribute('aria-selected', 'true');
  });
});
