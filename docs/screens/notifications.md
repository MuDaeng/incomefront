# 알림 설정 (`/notifications`)

웹 푸시 알림의 동의와 기기 등록. 백엔드 동작(발송 시각·조건, payload, VAPID 키)은 `../../../income/docs/api/notifications.md`. 여기에는 화면 동작만 적는다.

상단 헤더의 로그아웃 왼쪽 종 아이콘으로 연다 (`Layout`). 사이드 메뉴에는 없다.

## 두 가지 상태

- **동의(계정)**: 알림 종류별 스위치. `PUT /notifications/consents`. 어느 기기에서 바꿔도 같다. 브라우저가 푸시를 지원하지 않아도, 서버 알림이 꺼져 있어도 저장할 수 있다.
- **기기 등록(이 브라우저)**: "이 기기에서 알림 받기" 스위치. 브라우저 권한 + push 구독을 만들고 `PUT /notifications/subscriptions`로 등록한다.
- 켜짐 표시 = 권한 `granted` + 구독 있음 + 그 구독을 다른 사용자가 등록하지 않음 (`isDevicePushOn`).

## 화면

| 상태 | 표시 | 막는 것 |
|---|---|---|
| `enabled: false` | "알림 기능을 준비 중이에요. …" 안내 | 기기 켜기, 시험 알림 (이미 켠 기기는 끌 수 있다) |
| 설정 API가 404 (알림 API가 없는 옛 서버) | 준비 중 카드만 | 전부 |
| 푸시 미지원 브라우저 | "이 브라우저는 알림을 지원하지 않아요." | 기기 켜기 |
| 권한 `denied` | 사이트 설정에서 허용하는 방법 | 기기 켜기 |

- 카드 두 개: "이 기기"(기기 스위치, 시험 알림과 결과, 안내 문구), "받을 알림"(`types` 순서대로). `배치 실패`는 서버가 관리자에게만 준다.
- 권한 창(`Notification.requestPermission`)은 기기 스위치를 켤 때만 띄운다. 앱 동기화와 페이지 열기에서는 띄우지 않는다.
- 시험 알림은 내 모든 기기에 보내고 `{ sent, expired, failed }`를 문장으로 보인다 (`testResultView`). 409·429는 서버 메시지·429 안내를 보인다.
- iPhone·iPad는 홈 화면에 추가한 앱에서만 푸시 API가 있다 (manifest `display: standalone`).

## 코드

- 브라우저 API: `src/lib/push.ts`. 서버 호출은 `PushApi`(`pushApi`, `src/api/queries.ts`)로 받는다. 테스트의 가짜 브라우저는 `test/mocks/push.ts`.
- service worker: `public/sw.js` (순수 JS, `push`·`notificationclick`만. **fetch 핸들러·캐시를 넣지 않는다** — 앱 로딩·배포에 영향을 주지 않기 위해서다). 처음 기기를 켤 때 등록한다.
  - 알림을 누르면 열린 탭을 앞으로 가져와 `postMessage`로 경로를 보내고 `Layout`이 라우터로 이동한다 (새로고침 없음). 탭이 없으면 새로 연다.
  - `url`은 같은 origin의 상대 경로만 연다. 그 밖은 `/`.

## 로그인·로그아웃

- 로그인 상태가 되면 `syncPushDevice`: 권한이 `granted`이고 구독이 있을 때만 `PUT`으로 다시 등록한다. 서버 공개 키가 바뀌었으면 옛 구독을 해지하고 새로 구독한다. `enabled: false`거나 실패하면 조용히 넘어간다.
- 로그아웃(`releasePushDevice`): access token이 있을 때 서버의 구독을 지우고 브라우저 구독을 해지한다. 실패하거나 3초를 넘겨도 로그아웃은 된다 (서버에 남은 행은 다음 발송 때 410으로 지워진다).
- 401로 자동 로그아웃될 때는 token이 없어 지울 수 없으므로 그대로 둔다. 같은 사용자가 다시 로그인하면 계속 받는다. 다른 사용자가 로그인하면 동기화가 구독을 해지하고 새 계정으로 옮기지 않는다 (구독을 등록한 사용자 id를 localStorage `income.pushUserId`에 둔다). 해지된 구독의 서버 행은 다음 발송 때 410으로 지워진다. 해지되지 않은 구독을 다른 사용자가 등록하면 서버가 그 사용자에게 옮긴다.
