/**
 * jsdom에 없는 service worker·Push API·Notification을 가짜로 만든다. 끝나면 removePushBrowser()로 지운다.
 */
import { vi } from 'vitest';

/** 서버 공개 키 (base64url). 바이트로는 [1, 2, 3], [4, 5, 6] */
export const SERVER_KEY = 'AQID';
export const NEW_SERVER_KEY = 'BAUG';
export const OLD_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/old';
export const NEW_ENDPOINT = 'https://fcm.googleapis.com/fcm/send/new';

export function stubPushBrowser({
  permission = 'default' as NotificationPermission,
  requestResult = 'granted' as NotificationPermission,
  subscribed = false,
} = {}) {
  const state: { permission: NotificationPermission; subscription: ReturnType<typeof subscription> | null } = {
    permission,
    subscription: null,
  };
  const subscription = (endpoint: string, key: Uint8Array) => ({
    endpoint,
    options: { applicationServerKey: new Uint8Array(key).buffer },
    unsubscribe: vi.fn(async () => {
      state.subscription = null;
      return true;
    }),
    toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } }),
  });
  if (subscribed) state.subscription = subscription(OLD_ENDPOINT, new Uint8Array([1, 2, 3]));

  const pushManager = {
    getSubscription: vi.fn(async () => state.subscription),
    subscribe: vi.fn(async (options: { applicationServerKey: Uint8Array }) => {
      state.subscription = subscription(NEW_ENDPOINT, options.applicationServerKey);
      return state.subscription;
    }),
  };
  const registration = { pushManager };
  const serviceWorker = Object.assign(new EventTarget(), {
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
    getRegistration: vi.fn(async () => registration),
    startMessages: vi.fn(),
  });
  const requestPermission = vi.fn(async () => {
    state.permission = requestResult;
    return requestResult;
  });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    get permission() {
      return state.permission;
    },
    requestPermission,
  });
  return { state, pushManager, serviceWorker, requestPermission };
}

export function removePushBrowser() {
  Reflect.deleteProperty(navigator, 'serviceWorker');
  vi.unstubAllGlobals();
}
