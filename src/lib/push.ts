import type {
  NotificationSettingsResponse,
  NotificationTestResponse,
  PushSubscriptionBody,
} from '../api/types';

/**
 * 웹 푸시의 브라우저 쪽 처리 (service worker, 알림 권한, 이 브라우저의 구독).
 * 서버 호출은 PushApi(src/api/queries.ts의 pushApi)로 받는다. 동작 설명은 docs/screens/notifications.md
 */
export interface PushApi {
  settings: () => Promise<NotificationSettingsResponse>;
  register: (body: PushSubscriptionBody) => Promise<unknown>;
  remove: (endpoint: string, signal?: AbortSignal) => Promise<unknown>;
}

const SERVICE_WORKER_URL = '/sw.js';
/** public/sw.js가 알림을 눌렀을 때 열린 탭에 보내는 메시지 type (두 곳의 값이 같아야 한다) */
export const NOTIFICATION_CLICK_MESSAGE = 'income.notificationClick';
/** 이 브라우저의 구독을 마지막으로 등록한 사용자 id */
const OWNER_KEY = 'income.pushUserId';
const READY_TIMEOUT_MS = 10_000;
/** 구독 해제(로그아웃 포함)를 기다리는 최대 시간 */
export const RELEASE_TIMEOUT_MS = 3_000;

export const isPushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const owner = {
  get: (): number | null => {
    try {
      const value = localStorage.getItem(OWNER_KEY);
      return value === null ? null : Number(value);
    } catch {
      return null;
    }
  },
  set: (userId: number | null) => {
    try {
      if (userId === null) localStorage.removeItem(OWNER_KEY);
      else localStorage.setItem(OWNER_KEY, String(userId));
    } catch {
      /* storage 사용 불가 환경은 무시 */
    }
  },
};

const withTimeout = <T>(promise: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('시간이 초과되었습니다.')), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

/** VAPID 공개 키(base64url)를 applicationServerKey 바이트로 */
const decodeServerKey = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** 구독이 이 키로 만든 것인지. 브라우저가 키를 알려 주지 않으면 같다고 본다 */
const usesServerKey = (subscription: PushSubscription, key: Uint8Array) => {
  const current = subscription.options.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((byte, i) => byte === key[i]);
};

const toBody = (subscription: PushSubscription): PushSubscriptionBody => {
  const { keys } = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' },
  };
};

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** 이 브라우저에서 이 사용자가 알림을 받는 상태인지 (권한 허용 + 구독) */
export async function isDevicePushOn(userId: number): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== 'granted') return false;
  const subscription = await currentSubscription();
  const registeredBy = owner.get();
  return !!subscription && (registeredBy === null || registeredBy === userId);
}

/** 서버 공개 키로 만든 구독을 돌려준다. 키가 바뀐 옛 구독은 해지하고(서버에서도 지움) 새로 구독한다 */
async function subscribe(publicKey: string, api: PushApi) {
  await navigator.serviceWorker.register(SERVICE_WORKER_URL);
  const registration = await withTimeout(navigator.serviceWorker.ready, READY_TIMEOUT_MS);
  const key = decodeServerKey(publicKey);
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    if (usesServerKey(existing, key)) return existing;
    await existing.unsubscribe();
    // 기다리지 않는다: Safari는 구독을 사용자가 누른 직후에만 허용한다
    void api.remove(existing.endpoint).catch(() => undefined);
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** 사용자가 켤 때만 부른다 (권한 창이 뜬다). 허용되지 않으면 그 권한 상태를 돌려주고 끝낸다 */
export async function enablePushDevice(
  userId: number,
  publicKey: string,
  api: PushApi,
): Promise<NotificationPermission> {
  // 권한 창은 사용자가 누른 직후에만 뜨므로 다른 작업보다 먼저 요청한다
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission;
  const subscription = await subscribe(publicKey, api);
  try {
    await api.register(toBody(subscription));
  } catch (error) {
    await subscription.unsubscribe().catch(() => undefined);
    throw error;
  }
  owner.set(userId);
  return permission;
}

/** 해제한 횟수. 진행 중인 동기화가 로그아웃 뒤에 다시 구독하지 않게 한다 */
let releaseCount = 0;

/**
 * 앱을 로그인 상태로 열 때 이 브라우저의 구독을 서버와 다시 맞춘다. 권한 창을 띄우지 않고 실패해도 조용히 넘어간다.
 * 다른 사용자가 등록한 구독(예: 세션이 만료된 뒤 다른 계정으로 로그인)이면 넘겨받지 않고 해지한다
 */
export async function syncPushDevice(userId: number, api: PushApi): Promise<void> {
  const startedAt = releaseCount;
  try {
    if (!isPushSupported() || Notification.permission !== 'granted') return;
    const existing = await currentSubscription();
    if (!existing) return;
    const { enabled, publicKey } = await api.settings();
    if (!enabled || !publicKey || releaseCount !== startedAt) return;
    const registeredBy = owner.get();
    if (registeredBy !== null && registeredBy !== userId) {
      await existing.unsubscribe();
      owner.set(null);
      return;
    }
    const subscription = await subscribe(publicKey, api);
    await api.register(toBody(subscription));
    owner.set(userId);
  } catch {
    /* 다음에 앱을 열 때 다시 맞춘다 */
  }
}

/**
 * 이 브라우저의 구독을 서버에서 지우고 해지한다 (알림 끄기·로그아웃). 로그아웃을 막지 않도록
 * 실패하거나 RELEASE_TIMEOUT_MS를 넘겨도 예외 없이 끝낸다. 서버에 남은 행은 다음 발송 때 지워진다
 */
export async function releasePushDevice(api: PushApi): Promise<void> {
  releaseCount += 1;
  const controller = new AbortController();
  const release = async () => {
    const subscription = await currentSubscription();
    if (subscription) {
      const [, unsubscribed] = await Promise.allSettled([
        api.remove(subscription.endpoint, controller.signal),
        subscription.unsubscribe(),
      ]);
      // 해지하지 못한 구독은 주인을 남겨, 다른 사용자가 로그인하면 다시 해지를 시도한다
      if (unsubscribed.status === 'rejected') return;
    }
    owner.set(null);
  };
  try {
    await withTimeout(release(), RELEASE_TIMEOUT_MS);
  } catch {
    controller.abort();
  }
}

/** 알림을 눌러 service worker가 보낸 이동 요청을 받는다. 돌려주는 함수로 해제한다 */
export function onNotificationClick(open: (path: string) => void): (() => void) | undefined {
  if (!('serviceWorker' in navigator)) return undefined;
  const { serviceWorker } = navigator;
  const handle = (event: MessageEvent) => {
    const data = event.data as { type?: unknown; url?: unknown } | null;
    if (data?.type !== NOTIFICATION_CLICK_MESSAGE || typeof data.url !== 'string') return;
    if (data.url.startsWith('/') && !data.url.startsWith('//')) open(data.url);
  };
  serviceWorker.addEventListener('message', handle);
  serviceWorker.startMessages();
  return () => serviceWorker.removeEventListener('message', handle);
}

/** 시험 알림 결과(기기 수) 안내 문구 */
export function testResultView({ sent, expired, failed }: NotificationTestResponse): {
  severity: 'success' | 'info' | 'warning';
  message: string;
} {
  if (sent + expired + failed === 0) {
    return { severity: 'info', message: '알림을 받을 기기가 없어요. 받을 기기에서 알림을 켜 주세요.' };
  }
  const message = [
    sent > 0 && `기기 ${sent}대에 보냈어요.`,
    expired > 0 && `연결이 끊긴 기기 ${expired}대는 목록에서 지웠어요. 그 기기에서는 알림을 다시 켜 주세요.`,
    failed > 0 && `기기 ${failed}대에는 보내지 못했어요.`,
  ]
    .filter(Boolean)
    .join(' ');
  return { severity: expired > 0 || failed > 0 ? 'warning' : 'success', message };
}
