# 관리자 (`/admin/*`)

백엔드 문서는 저장소 밖에 있다: `../../../income/docs/api/admin.md` (관리자 API), `../../../income/docs/api/auth.md` (사용자 rules), `../../../income/docs/api/batch.md` (배치 잡), `../../../income/docs/api/dividends.md` (감액배당 계산). 여기에는 화면 동작만 적는다.

## 접근과 구조

- 액세스 토큰 payload는 `{ sub, rules }`다 (`rules`: `'user' | 'admin'`, rules가 생기기 전에 발급된 토큰에는 없다). `/auth/me`에는 rules가 없어서 `AuthProvider`가 `/auth/access`가 준 토큰을 직접 해독해(`isAdminToken`, `src/lib/jwt.ts`, 서명 검증 없음 — 표시용) `isAdmin`을 만든다. 서버가 API를 따로 지키므로 화면 가드는 표시용이다.
- rules 변경은 다음 토큰 발급(재로그인)부터 적용된다. 관리자는 백엔드 DB에서만 지정한다.
- `Layout`은 `isAdmin`일 때만 "관리자" 메뉴 하나를 보인다 (`ADMIN_NAV`, `/admin`; `/admin/*` 어느 경로에서든 강조).
- `/admin`은 `AdminLayout`(`src/pages/AdminLayout.tsx`)이 그린다. 위쪽에 탭(`ADMIN_TABS`), 선택된 페이지는 `Outlet`에 나온다. 중첩 라우트는 `App.tsx`에 있고, 탭마다 URL이 있어 선택은 경로를 따른다. `/admin`은 `/admin/batches`로 리다이렉트한다.

| 탭 | 경로 | 페이지 |
|---|---|---|
| 배치 이력 | `/admin/batches` | `AdminBatchPage` |
| 시세 조회 이력 | `/admin/price-searches` | `AdminPriceSearchPage` |
| 토큰 갱신 이력 | `/admin/client-tokens` | `AdminClientTokenPage` |
| 감액배당(비과세) | `/admin/tax-free-dividends` | `AdminTaxFreeDividendPage` |

관리자 페이지를 추가하려면 `admin` 아래 라우트와 `ADMIN_TABS` 항목이 함께 필요하다.

## 배치 이력 (`AdminBatchPage`, `useBatchHistories`)

- `GET /admin/batch-histories?name&status&limit`. 사용자가 관리자가 아니면 서버가 403 "관리자만 사용할 수 있습니다."를 준다.
- 필터의 잡 이름 목록 `JOBS`는 백엔드 `apps/batch/src/scheduler/batch.jobs.ts`와 같아야 한다 (`CLAUDE.md`). `us-daily-prices`는 미국 시세와 배당을 모두 가져오고, `us-dividends-backfill`은 스케줄이 없어 `--run`으로만 돈다 (`../../../income/docs/api/batch.md`).
- `status`는 `RUNNING|SUCCESS|FAILED`, `limit` 1–100(기본 20). 새 것부터. `RUNNING`으로 남은 행은 실행 중이거나 프로세스가 죽은 것이다.
- `result`는 `<pre>` 안에 React 텍스트로 그린다 (XSS 규칙, `CLAUDE.md`).

## 시세 조회 이력 (`AdminPriceSearchPage`, `usePriceSearches`)

- `GET /admin/security-searches/price`는 파라미터와 페이지네이션 없이 전부 준다. 국내(KRW) 종목 조회가 KIS에서 하루치 시세를 보충할 때 쓰인 기록이다.
- 응답에 아직 `symbol`이 없어 타입에서는 선택 필드로 두고, 있으면 보인다. 종목명만 보이고 `securityId`는 화면에 쓰지 않는다 (`name`이 null일 수 있다).
- 이름·심볼 검색은 클라이언트에서 한다 (`filterPriceSearches`, `src/lib/priceSearches.ts`).

## 토큰 갱신 이력 (`AdminClientTokenPage`, `useClientTokens`)

- `GET /admin/client-tokens` → `[{ clientType, updatedAt }]`. 토큰 값은 오지 않는다.
- `clientType` `TOSS`·`KAKAO`·`NAVER`·`KIS`는 백엔드 `libs/common/src/client/client-type.enum.ts`와 같아야 한다 (`CLAUDE.md`). 모르는 값은 원문을 그대로 보인다.
- `updatedAt`은 토큰을 새로 발급해 저장할 때만 바뀐다 (저장된 토큰을 재사용한 호출은 그대로). 라벨과 경과 시간 문구는 `src/lib/clientTokens.ts`.

## 감액배당(비과세) (`AdminTaxFreeDividendPage`)

- 감액배당(자본준비금)을 표시하는 외부 API가 없어서 관리자가 종목과 기준일 범위를 직접 등록한다. 서버의 적용 규칙(기준일 `noticeDate` 비교, 모든 계좌 세금 0, `taxFree: true`)은 `../../../income/docs/api/dividends.md`, API는 `../../../income/docs/api/admin.md`.
- 훅: `useTaxFreeDividends`, `useRegisterTaxFreeDividend`, `useDeleteTaxFreeDividend`. 키는 `['admin','tax-free-dividends']`이고 등록·삭제는 `['balance']`도 무효화한다 (세후 배당과 수익률이 바뀌므로).
- 목록은 종목명만 보인다 (`securityId` 없음). 등록은 `RegisterTaxFreeDividendDialog`(`SecuritySearch`, KRW 종목만, 검증은 `src/lib/taxFreeDividends.ts`), 삭제는 확인 대화상자를 거친다.
- 같은 (종목, from)을 다시 등록하면 `to`/`memo`를 덮어쓴다. `to`가 null이면 끝이 열린 범위다.

## 지원하지 않는 것

백엔드에서 제거한 데이터 수집 일괄 등록 API(`/daily-securities/import*`, `/exchange-rates/import`, `/admin/domestic-daily-prices/import`)의 화면은 만들지 않는다 (수집은 배치 전용). 버튼·대화상자·훅은 이미 지웠다.
