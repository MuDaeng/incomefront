import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Mock } from 'vitest';
import { setAccessToken } from '../../src/api/client';
import { AuthProvider, useAuth } from '../../src/auth/AuthProvider';
import { notificationSettings } from '../fixtures';
import { OLD_ENDPOINT, removePushBrowser, stubPushBrowser } from '../mocks/push';
import { apiError, mockApi, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  request: vi.fn(),
  issueAccessToken: vi.fn(async () => 'token'),
  setAccessToken: vi.fn(),
}));

function Status() {
  const { status, logout } = useAuth();
  return (
    <>
      <p>{status}</p>
      <button type="button" onClick={() => void logout()}>
        로그아웃
      </button>
    </>
  );
}

const setup = (extra: Record<string, unknown> = {}) => {
  mockApi({
    'GET /auth/me': { id: 1 },
    'GET /notifications/settings': notificationSettings(),
    'PUT /notifications/subscriptions': undefined,
    'POST /notifications/subscriptions/delete': undefined,
    ...extra,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Status />
      </AuthProvider>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  localStorage.clear();
  (setAccessToken as unknown as Mock).mockClear();
});
afterEach(() => removePushBrowser());

describe('AuthProvider와 푸시 구독', () => {
  it('로그인 상태로 열면 이 기기의 구독을 다시 등록한다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    setup();

    await waitFor(() => expect(requestCalls('PUT', '/notifications/subscriptions')).toHaveLength(1));
  });

  it('동기화가 실패해도 로그인 상태는 그대로다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    setup({ 'GET /notifications/settings': apiError(404, 'Not Found') });

    await waitFor(() => expect(requestCalls('GET', '/notifications/settings')).toHaveLength(1));
    expect(screen.getByText('authenticated')).toBeInTheDocument();
  });

  it('로그아웃은 access token을 지우기 전에 서버의 구독을 지우고 브라우저 구독을 해지한다', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    let clearedBeforeDelete: boolean | undefined;
    setup({
      'POST /notifications/subscriptions/delete': () => {
        clearedBeforeDelete = (setAccessToken as unknown as Mock).mock.calls.length > 0;
      },
    });
    await screen.findByText('authenticated');

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(clearedBeforeDelete).toBe(false);
    expect(requestCalls('POST', '/notifications/subscriptions/delete')[0].body).toEqual({ endpoint: OLD_ENDPOINT });
    expect(browser.state.subscription).toBeNull();
  });

  it('구독 삭제가 실패해도 로그아웃된다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    setup({ 'POST /notifications/subscriptions/delete': apiError(500, 'Internal Server Error') });
    await screen.findByText('authenticated');

    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(localStorage.getItem('income.loggedOut')).toBe('1');
  });
});
