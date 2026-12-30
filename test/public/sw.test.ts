import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { NOTIFICATION_CLICK_MESSAGE } from '../../src/lib/push';

const ORIGIN = 'https://app.example';
const code = readFileSync(resolve('public/sw.js'), 'utf8');

type Listener = (event: unknown) => void;

/** public/sw.js를 가짜 self에서 실행한다 */
function loadWorker(windows: { focus: () => Promise<unknown>; postMessage: (message: unknown) => void }[] = []) {
  const listeners: Record<string, Listener> = {};
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    registration: { showNotification: vi.fn(async () => undefined) },
    clients: { matchAll: vi.fn(async () => windows), openWindow: vi.fn(async () => undefined) },
  };
  runInNewContext(code, { self, URL });

  const dispatch = async (type: string, event: object) => {
    let pending: Promise<unknown> | undefined;
    listeners[type]({ ...event, waitUntil: (promise: Promise<unknown>) => (pending = promise) });
    await pending;
  };
  const push = (data: unknown) => dispatch('push', { data });
  const click = async (url: unknown) => {
    const close = vi.fn();
    await dispatch('notificationclick', { notification: { close, data: { url } } });
    expect(close).toHaveBeenCalled();
  };
  return { listeners, self, push, click };
}

const json = (payload: unknown) => ({ json: () => payload });

describe('service worker', () => {
  it('fetch를 처리하지 않는다', () => {
    expect(Object.keys(loadWorker().listeners)).toEqual(['push', 'notificationclick']);
  });

  it('payload의 제목·내용·경로로 알림을 띄운다', async () => {
    const worker = loadWorker();

    await worker.push(json({ title: '내일 배당락일', body: '삼성전자', url: '/dividends' }));

    expect(worker.self.registration.showNotification).toHaveBeenCalledWith('내일 배당락일', {
      body: '삼성전자',
      icon: '/logo192.png',
      data: { url: '/dividends' },
    });
  });

  it.each([
    ['없음', null],
    [
      'JSON이 아님',
      {
        json: () => {
          throw new SyntaxError('bad');
        },
      },
    ],
    ['객체가 아님', json('text')],
    ['값의 타입이 다름', json({ title: 1, body: {}, url: 3 })],
  ])('payload가 %s이면 기본 알림을 띄운다', async (_, data) => {
    const worker = loadWorker();

    await worker.push(data);

    expect(worker.self.registration.showNotification).toHaveBeenCalledWith('배당노트', {
      body: '새 알림이 있어요.',
      icon: '/logo192.png',
      data: { url: '/' },
    });
  });

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\\[',
    '/.//evil.example',
    'https://evil.example/',
    'javascript:alert(1)',
    'dividends',
    undefined,
  ])('앱 밖 경로 %s는 첫 화면으로 바꾼다', async (url) => {
    const worker = loadWorker();

    await worker.click(url);

    expect(worker.self.clients.openWindow).toHaveBeenCalledWith('/');
  });

  it('열린 탭이 없으면 새 창을 연다', async () => {
    const worker = loadWorker();

    await worker.click('/dividends?tab=forecast');

    expect(worker.self.clients.openWindow).toHaveBeenCalledWith('/dividends?tab=forecast');
  });

  it('열린 탭이 있으면 그 탭을 앞으로 가져와 경로를 알린다', async () => {
    const tab = { focus: vi.fn(async () => undefined), postMessage: vi.fn() };
    const worker = loadWorker([tab]);

    await worker.click('/dividends');

    expect(tab.focus).toHaveBeenCalled();
    expect(tab.postMessage).toHaveBeenCalledWith({ type: NOTIFICATION_CLICK_MESSAGE, url: '/dividends' });
    expect(worker.self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('탭을 앞으로 가져올 수 없으면 새 창을 연다', async () => {
    const tab = { focus: vi.fn(() => Promise.reject(new Error('not allowed'))), postMessage: vi.fn() };
    const worker = loadWorker([tab]);

    await worker.click('/dividends');

    expect(worker.self.clients.openWindow).toHaveBeenCalledWith('/dividends');
  });
});
