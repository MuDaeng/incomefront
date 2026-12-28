import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { NotificationSettingsResponse, NotificationType } from '../../src/api/types';
import { NotificationsPage } from '../../src/pages/NotificationsPage';
import { notificationSettings } from '../fixtures';
import { NEW_ENDPOINT, OLD_ENDPOINT, removePushBrowser, stubPushBrowser } from '../mocks/push';
import { apiError, mockApi, renderPage, requestCalls } from '../testUtils';

vi.mock('../../src/api/client', async (importOriginal) => ({ ...(await importOriginal<object>()), request: vi.fn() }));
vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 1 } }) }));

const setup = (settings: NotificationSettingsResponse = notificationSettings(), extra: Record<string, unknown> = {}) => {
  // 동의를 바꾸면 다시 받는 설정에도 반영한다
  let current = settings;
  mockApi({
    'GET /notifications/settings': () => current,
    'PUT /notifications/consents': ({ body }: { body?: unknown }) => {
      const { type, agreed } = body as { type: NotificationType; agreed: boolean };
      const updated = { type, agreed, agreedAt: agreed ? '2026-12-28T00:00:00.000Z' : null };
      current = { ...current, types: current.types.map((t) => (t.type === type ? updated : t)) };
      return updated;
    },
    'PUT /notifications/subscriptions': undefined,
    'POST /notifications/subscriptions/delete': undefined,
    'POST /notifications/test': { sent: 2, expired: 0, failed: 0 },
    ...extra,
  });
  renderPage(<NotificationsPage />, { route: '/notifications' });
};

const toggle = (name: string) => screen.findByRole('switch', { name });
const deviceSwitch = () => toggle('이 기기에서 알림 받기');
const testButton = () => screen.getByRole('button', { name: '시험 알림 보내기' });

beforeEach(() => localStorage.clear());
afterEach(() => removePushBrowser());

describe('NotificationsPage', () => {
  it('일반 사용자에게는 배당 알림 세 가지만 보이고, 열기만 해서는 권한을 묻지 않는다', async () => {
    const browser = stubPushBrowser();
    setup();

    expect(await toggle('배당락일 전날')).not.toBeChecked();
    expect(await toggle('배당 지급일')).toBeInTheDocument();
    expect(await toggle('배당 감소')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: '배치 실패' })).toBeNull();
    expect(screen.getByText(/입금을 확인한 것은 아니고/)).toBeInTheDocument();
    expect(screen.getByText(/종목 이름과 배당 금액이 보일 수 있어요/)).toBeInTheDocument();
    expect(screen.getByText(/홈 화면에 추가/)).toBeInTheDocument();
    expect(browser.requestPermission).not.toHaveBeenCalled();
  });

  it('관리자에게는 배치 실패도 보인다', async () => {
    stubPushBrowser();
    setup(notificationSettings({}, { admin: true }));

    expect(await toggle('배치 실패')).toBeInTheDocument();
  });

  it('알림 종류를 켜면 동의를 저장한다', async () => {
    stubPushBrowser();
    setup();

    fireEvent.click(await toggle('배당 감소'));

    expect(await screen.findByText('배당 감소 알림을 받기로 저장했어요.')).toBeInTheDocument();
    expect(requestCalls('PUT', '/notifications/consents')[0].body).toEqual({ type: 'DIVIDEND_CUT', agreed: true });
    await waitFor(async () => expect(await toggle('배당 감소')).toBeChecked());
  });

  it('이 기기를 켜면 권한을 받아 구독을 등록하고, 끄면 지운다', async () => {
    const browser = stubPushBrowser();
    setup();
    await waitFor(async () => expect(await deviceSwitch()).toBeEnabled());

    fireEvent.click(await deviceSwitch());

    await waitFor(async () => expect(await deviceSwitch()).toBeChecked());
    expect(browser.requestPermission).toHaveBeenCalledTimes(1);
    expect(requestCalls('PUT', '/notifications/subscriptions')[0].body).toEqual({
      endpoint: NEW_ENDPOINT,
      keys: { p256dh: 'p256dh-value', auth: 'auth-value' },
    });

    await waitFor(async () => expect(await deviceSwitch()).toBeEnabled());
    fireEvent.click(await deviceSwitch());

    await waitFor(async () => expect(await deviceSwitch()).not.toBeChecked());
    expect(requestCalls('POST', '/notifications/subscriptions/delete')[0].body).toEqual({ endpoint: NEW_ENDPOINT });
  });

  it('권한 창에서 거절하면 푸는 방법을 안내하고 스위치를 막는다', async () => {
    stubPushBrowser({ requestResult: 'denied' });
    setup();
    await waitFor(async () => expect(await deviceSwitch()).toBeEnabled());

    fireEvent.click(await deviceSwitch());

    expect(await screen.findByText(/알림이 차단되어 있어요/)).toBeInTheDocument();
    await waitFor(async () => expect(await deviceSwitch()).toBeDisabled());
    expect(requestCalls('PUT', '/notifications/subscriptions')).toHaveLength(0);
  });

  it('지원하지 않는 브라우저는 기기 스위치를 막고 안내한다 (종류 동의는 가능)', async () => {
    setup();

    expect(await screen.findByText('이 브라우저는 알림을 지원하지 않아요.')).toBeInTheDocument();
    expect(await deviceSwitch()).toBeDisabled();
    expect(await toggle('배당 지급일')).toBeEnabled();
  });

  it('서버 알림이 꺼져 있으면 준비 중 안내를 보이고 기기 등록·시험 알림만 막는다', async () => {
    stubPushBrowser();
    setup(notificationSettings({ enabled: false, publicKey: null }));

    expect(await screen.findByText(/알림 기능을 준비 중이에요/)).toBeInTheDocument();
    expect(await deviceSwitch()).toBeDisabled();
    expect(testButton()).toBeDisabled();
    expect(await toggle('배당락일 전날')).toBeEnabled();
  });

  it('서버 알림이 꺼져도 이미 켠 기기는 끌 수 있다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    setup(notificationSettings({ enabled: false, publicKey: null }));

    await waitFor(async () => expect(await deviceSwitch()).toBeChecked());
    fireEvent.click(await deviceSwitch());

    await waitFor(async () => expect(await deviceSwitch()).not.toBeChecked());
    expect(requestCalls('POST', '/notifications/subscriptions/delete')[0].body).toEqual({ endpoint: OLD_ENDPOINT });
  });

  it('알림 API가 없는 서버(404)면 준비 중 안내만 보인다', async () => {
    stubPushBrowser();
    setup(undefined, { 'GET /notifications/settings': apiError(404, 'Cannot GET /notifications/settings') });

    expect(await screen.findByText('알림 기능을 준비 중이에요')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('시험 알림 결과를 보여준다', async () => {
    stubPushBrowser();
    setup();
    await deviceSwitch();

    fireEvent.click(testButton());

    expect(await screen.findByText('기기 2대에 보냈어요.')).toBeInTheDocument();
  });

  it('시험 알림이 실패하면 서버 메시지를 보여준다', async () => {
    stubPushBrowser();
    setup(undefined, { 'POST /notifications/test': apiError(429, '요청이 너무 많습니다.') });
    await deviceSwitch();

    fireEvent.click(testButton());

    expect(await screen.findByText('요청이 너무 많습니다.')).toBeInTheDocument();
  });
});
