import { ApiError } from '../../src/api/client';
import type { NotificationSettingsResponse } from '../../src/api/types';
import {
  currentSubscription,
  enablePushDevice,
  isDevicePushOn,
  isPushSupported,
  NOTIFICATION_CLICK_MESSAGE,
  onNotificationClick,
  RELEASE_TIMEOUT_MS,
  releasePushDevice,
  syncPushDevice,
  testResultView,
} from '../../src/lib/push';
import { NEW_ENDPOINT, NEW_SERVER_KEY, OLD_ENDPOINT, removePushBrowser, SERVER_KEY, stubPushBrowser } from '../mocks/push';

const settings = (overrides: Partial<NotificationSettingsResponse> = {}): NotificationSettingsResponse => ({
  enabled: true,
  publicKey: SERVER_KEY,
  types: [],
  ...overrides,
});

const fakeApi = (response: NotificationSettingsResponse = settings()) => ({
  settings: vi.fn(async () => response),
  register: vi.fn(async () => undefined),
  remove: vi.fn(async (_endpoint: string, _signal?: AbortSignal) => undefined),
});

const body = (endpoint: string) => ({ endpoint, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } });

beforeEach(() => localStorage.clear());
afterEach(() => {
  removePushBrowser();
  vi.useRealTimers();
});

describe('지원하지 않는 브라우저', () => {
  it('구독이 없는 것으로 보고 동기화·해제는 아무것도 하지 않는다', async () => {
    const api = fakeApi();

    expect(isPushSupported()).toBe(false);
    expect(await currentSubscription()).toBeNull();
    expect(await isDevicePushOn(1)).toBe(false);
    await syncPushDevice(1, api);
    await releasePushDevice(api);

    expect(api.settings).not.toHaveBeenCalled();
    expect(api.remove).not.toHaveBeenCalled();
    expect(onNotificationClick(vi.fn())).toBeUndefined();
  });
});

describe('enablePushDevice', () => {
  it('권한을 받고 서버 키로 구독해 서버에 등록한다', async () => {
    const browser = stubPushBrowser();
    const api = fakeApi();

    expect(await enablePushDevice(1, SERVER_KEY, api)).toBe('granted');

    expect(browser.serviceWorker.register).toHaveBeenCalledWith('/sw.js');
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: new Uint8Array([1, 2, 3]),
    });
    expect(api.register).toHaveBeenCalledWith(body(NEW_ENDPOINT));
    expect(await isDevicePushOn(1)).toBe(true);
    expect(await isDevicePushOn(2)).toBe(false);
  });

  it.each(['denied', 'default'] as const)('권한이 %s면 구독하지 않는다', async (requestResult) => {
    const browser = stubPushBrowser({ requestResult });
    const api = fakeApi();

    expect(await enablePushDevice(1, SERVER_KEY, api)).toBe(requestResult);

    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('서버 등록이 실패하면 브라우저 구독도 해지한다', async () => {
    const browser = stubPushBrowser();
    const api = fakeApi();
    api.register.mockRejectedValue(new ApiError(409, '알림 기능이 꺼져 있습니다.'));

    await expect(enablePushDevice(1, SERVER_KEY, api)).rejects.toThrow('알림 기능이 꺼져 있습니다.');

    expect(browser.state.subscription).toBeNull();
  });
});

describe('syncPushDevice', () => {
  it('권한이 허용돼 있고 구독이 있으면 다시 등록한다 (권한 창은 띄우지 않는다)', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();

    await syncPushDevice(1, api);

    expect(api.register).toHaveBeenCalledWith(body(OLD_ENDPOINT));
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    expect(browser.requestPermission).not.toHaveBeenCalled();
  });

  it.each([
    ['권한을 묻지 않은 상태', { subscribed: true }],
    ['구독이 없는 상태', { permission: 'granted' as const }],
  ])('%s면 서버를 부르지 않는다', async (_, options) => {
    const browser = stubPushBrowser(options);
    const api = fakeApi();

    await syncPushDevice(1, api);

    expect(api.settings).not.toHaveBeenCalled();
    expect(api.register).not.toHaveBeenCalled();
    expect(browser.requestPermission).not.toHaveBeenCalled();
  });

  it('서버 알림이 꺼져 있으면 아무것도 하지 않는다', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi(settings({ enabled: false, publicKey: null }));

    await syncPushDevice(1, api);

    expect(api.register).not.toHaveBeenCalled();
    expect(browser.state.subscription?.endpoint).toBe(OLD_ENDPOINT);
  });

  it('서버 키가 바뀌었으면 옛 구독을 지우고 새로 구독한다', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    const old = browser.state.subscription;
    const api = fakeApi(settings({ publicKey: NEW_SERVER_KEY }));

    await syncPushDevice(1, api);

    expect(old?.unsubscribe).toHaveBeenCalled();
    expect(api.remove).toHaveBeenCalledWith(OLD_ENDPOINT);
    expect(api.register).toHaveBeenCalledWith(body(NEW_ENDPOINT));
  });

  it('다른 사용자가 등록한 구독은 넘겨받지 않고 해지한다', async () => {
    const browser = stubPushBrowser();
    await enablePushDevice(1, SERVER_KEY, fakeApi());
    const api = fakeApi();

    await syncPushDevice(2, api);

    expect(api.register).not.toHaveBeenCalled();
    expect(browser.state.subscription).toBeNull();
  });

  it('알림 API가 없는 서버(404)여도 조용히 넘어간다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();
    api.settings.mockRejectedValue(new ApiError(404, 'Cannot GET /notifications/settings'));

    await expect(syncPushDevice(1, api)).resolves.toBeUndefined();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('동기화 중에 로그아웃하면 다시 구독하거나 등록하지 않는다', async () => {
    stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();
    let answer: (value: NotificationSettingsResponse) => void = () => undefined;
    api.settings.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    const syncing = syncPushDevice(1, api);
    await vi.waitFor(() => expect(api.settings).toHaveBeenCalled());
    await releasePushDevice(api);
    answer(settings());
    await syncing;

    expect(api.register).not.toHaveBeenCalled();
    expect(await currentSubscription()).toBeNull();
  });
});

describe('releasePushDevice', () => {
  it('서버에서 지우고 브라우저 구독을 해지한다', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();

    await releasePushDevice(api);

    expect(api.remove).toHaveBeenCalledWith(OLD_ENDPOINT, expect.any(AbortSignal));
    expect(browser.state.subscription).toBeNull();
  });

  it('서버 삭제가 실패해도(404) 예외 없이 해지한다', async () => {
    const browser = stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();
    api.remove.mockRejectedValue(new ApiError(404, 'Not Found'));

    await expect(releasePushDevice(api)).resolves.toBeUndefined();
    expect(browser.state.subscription).toBeNull();
  });

  it('서버 응답이 없으면 시간 제한 뒤에 요청을 중단하고 끝낸다', async () => {
    vi.useFakeTimers();
    stubPushBrowser({ permission: 'granted', subscribed: true });
    const api = fakeApi();
    api.remove.mockReturnValue(new Promise<undefined>(() => undefined));
    let done = false;

    void releasePushDevice(api).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(RELEASE_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(done).toBe(true);
    expect(api.remove.mock.calls[0][1]?.aborted).toBe(true);
  });
});

describe('onNotificationClick', () => {
  it('service worker가 보낸 앱 안 경로만 연다', () => {
    const browser = stubPushBrowser();
    const open = vi.fn();
    const stop = onNotificationClick(open);
    const send = (data: unknown) => browser.serviceWorker.dispatchEvent(new MessageEvent('message', { data }));

    send({ type: NOTIFICATION_CLICK_MESSAGE, url: '/dividends' });
    send({ type: NOTIFICATION_CLICK_MESSAGE, url: '//evil.example' });
    send({ type: 'other', url: '/returns' });
    stop?.();
    send({ type: NOTIFICATION_CLICK_MESSAGE, url: '/accounts' });

    expect(open.mock.calls).toEqual([['/dividends']]);
  });
});

describe('testResultView', () => {
  it.each([
    [{ sent: 2, expired: 0, failed: 0 }, 'success', '기기 2대에 보냈어요.'],
    [{ sent: 0, expired: 0, failed: 0 }, 'info', '알림을 받을 기기가 없어요.'],
    [{ sent: 1, expired: 1, failed: 0 }, 'warning', '연결이 끊긴 기기 1대는 목록에서 지웠어요.'],
    [{ sent: 0, expired: 0, failed: 1 }, 'warning', '기기 1대에는 보내지 못했어요.'],
  ])('%o', (result, severity, message) => {
    const view = testResultView(result);
    expect(view.severity).toBe(severity);
    expect(view.message).toContain(message);
  });
});
