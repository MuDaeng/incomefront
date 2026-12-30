// 웹 푸시 알림만 처리하는 service worker. fetch 핸들러와 캐시를 두지 않아 앱 로딩·배포에 영향이 없다.
// 서버가 보내는 payload는 { title, body, url }이고 url은 앱 안 상대 경로다.

const DEFAULT_TITLE = '배당노트';
const DEFAULT_BODY = '새 알림이 있어요.';
/** 열린 탭에 이동할 경로를 알리는 메시지 type (src/lib/push.ts의 NOTIFICATION_CLICK_MESSAGE와 같아야 한다) */
const CLICK_MESSAGE = 'income.notificationClick';

/** payload가 없거나 JSON 객체가 아니면 빈 객체 (기본 알림을 띄운다) */
function readPayload(data) {
  try {
    const payload = data.json();
    return payload && typeof payload === 'object' ? payload : {};
  } catch {
    return {};
  }
}

const textOr = (value, fallback) => (typeof value === 'string' && value ? value : fallback);

/** 같은 origin의 상대 경로만 통과시키고, 나머지('//host', 절대 주소 등)는 첫 화면으로 */
function safePath(url) {
  if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return '/';
  try {
    const target = new URL(url, self.location.origin);
    if (target.origin !== self.location.origin || target.pathname.startsWith('//')) return '/';
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

/** 열린 탭이 있으면 그 탭을 앞으로 가져와 이동시키고, 없으면 새로 연다 */
async function openApp(path) {
  const [client] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!client) return self.clients.openWindow(path);
  try {
    await client.focus();
    client.postMessage({ type: CLICK_MESSAGE, url: path });
  } catch {
    return self.clients.openWindow(path);
  }
}

self.addEventListener('push', (event) => {
  const { title, body, url } = readPayload(event.data);
  event.waitUntil(
    self.registration.showNotification(textOr(title, DEFAULT_TITLE), {
      body: textOr(body, DEFAULT_BODY),
      icon: '/logo192.png',
      data: { url: safePath(url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openApp(safePath(event.notification.data?.url)));
});
