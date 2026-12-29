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
| 주식 분할 | `/admin/stock-splits` | `AdminStockSplitPage` |
| 고배당기업 | `/admin/high-dividend-companies` | `AdminHighDividendPage` |
| 요청 기록 | `/admin/request-logs` | `AdminRequestLogPage` |

관리자 페이지를 추가하려면 `admin` 아래 라우트와 `ADMIN_TABS` 항목이 함께 필요하다. 감액배당·주식 분할·고배당기업처럼 "새로고침 + 등록 + 종목 표 + 삭제"인 화면은 `AdminListPage`(`src/components/AdminListPage.tsx`)를 쓴다. 등록 대화상자의 틀(안내·오류·취소/등록)과 메모 칸은 `RegisterDialog`·`MemoField`(`src/components/RegisterDialog.tsx`)를 쓴다.

## 배치 이력 (`AdminBatchPage`, `useBatchHistories`)

- `GET /admin/batch-histories?name&status&limit`. 사용자가 관리자가 아니면 서버가 403 "관리자만 사용할 수 있습니다."를 준다.
- 필터의 잡 이름 목록 `JOBS`는 백엔드 `apps/batch/src/scheduler/batch.jobs.ts`와 같아야 한다 (`CLAUDE.md`). `market-holidays`(휴장일, 매일 07:30)와 `domestic-dividends`(국내 배당·분할, 매일 07:45)를 포함한다. `us-daily-prices`는 미국 시세와 배당을 모두 가져오고, `us-dividends-backfill`·`us-daily-prices-backfill`은 스케줄이 없어 `--run`으로만 돈다 (`../../../income/docs/api/batch.md`).
- `status`는 `RUNNING|SUCCESS|FAILED`, `limit` 1–100(기본 20). 새 것부터. `RUNNING`으로 남은 행은 실행 중이거나 프로세스가 죽은 것이다.
- `result`는 `<pre>` 안에 React 텍스트로 그린다 (XSS 규칙, `CLAUDE.md`).

## 시세 조회 이력 (`AdminPriceSearchPage`, `usePriceSearches`)

- `GET /admin/security-searches/price`는 파라미터와 페이지네이션 없이 전부 준다. 국내(KRW) 종목 조회가 KIS에서 하루치 시세를 보충할 때 쓰인 기록이다.
- 종목명 아래에 `symbol`을 보인다. `securityId`는 화면에 쓰지 않는다 (`name`·`symbol`은 종목 마스터에 없으면 null).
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

## 주식 분할 (`AdminStockSplitPage`)

- 분할·병합 목록(`GET /admin/stock-splits`, 적용일 최신순)과 직접 등록·삭제. 계산 규칙은 `../../../income/docs/api/stock-splits.md`, API는 `../../../income/docs/api/admin.md`.
- 훅: `useStockSplits`, `useRegisterStockSplit`, `useDeleteStockSplit`. 키는 `['admin','stock-splits']`이고 등록·삭제는 `['balance']`, `['daily-prices']`, `['securities']`도 무효화한다.
- 종목명·심볼 검색은 클라이언트에서 한다 (`filterBySecurity`, `src/lib/securityFilter.ts`). 표 위에 건수("3건", 검색 중에는 "1 / 3건")를 보인다.
- 열: 종목(종목명, 심볼 칩), 적용일, 비율("1주 → 3주"), 출처(자동 (KIS)·자동 (Massive)·직접 등록). 삭제 버튼은 직접 등록분(`MANUAL`)에만 있다 (자동 수집분은 서버가 400).
- 등록은 `RegisterStockSplitDialog`(국내·미국 종목, 적용일, 분할 전·후 주식 수; 검증은 `src/lib/stockSplit.ts`). ETF 분할·무상증자는 직접 등록해야 한다는 안내와, 이미 분할된 수량으로 입력한 매수분은 두 번 환산된다는 경고를 보인다. 같은 (종목, 적용일)은 덮어쓴다.

## 고배당기업 (`AdminHighDividendPage`)

- 고배당기업 여부를 주는 API가 없어 관리자가 종목과 배당 지급 연도(2026~2029)를 직접 등록한다. 등록한 종목의 그 해 배당이 세금 적립의 분리과세 비교 대상이다 (`tax-reserve.md`). API는 `../../../income/docs/api/admin.md`.
- 훅: `useHighDividendCompanies`, `useRegisterHighDividendCompany`, `useDeleteHighDividendCompany`. 키는 `['admin','high-dividend-companies']`이고 등록·삭제는 `['tax-reserve']`도 무효화한다.
- 머리글에 확인처 링크 "KIND 기업 밸류업 정보 → 고배당기업"(고정 주소 `HIGH_DIVIDEND_SOURCE_URL`, 새 창)을 둔다.
- 열: 종목(종목명, 심볼 칩. `securityId`는 보이지 않는다), 지급 연도, 메모, 수정 시각, 삭제.
- 등록은 `RegisterHighDividendDialog`(`SecuritySearch`, 연도 선택은 올해가 처음 값, 검증은 `src/lib/highDividend.ts`). 미국 종목은 화면에서 막고, ETF·리츠는 서버가 400으로 거절해 그 문구를 창에 보인다. 같은 (종목, 연도)는 메모를 덮어쓴다(비우면 지워진다). 삭제는 확인 대화상자를 거친다.

## 요청 기록 (`AdminRequestLogPage`, `useRequestLogs`)

- `GET /admin/request-logs`로 백엔드 API 호출 기록(누가·어느 IP로·언제·무엇을·결과 상태코드)을 id 내림차순(최신순)으로 본다. 쿼리: `from`·`to`(`YYYY-MM-DD`, KST, 양 끝 포함, from > to면 400), `ip`(정확히 일치, 1~45자), `userId`(양의 정수), `statusGroup`(`2`|`3`|`4`|`5`), `path`(url 앞부분 일치, 1~2048자), `beforeId`(커서), `limit`(1~200, 화면은 50 고정). 서버 쪽 동작은 `../../../income/docs/api/admin.md`.
- `useInfiniteQuery`로 쪽을 이어 붙인다. 다음 쪽은 마지막 항목 id를 `beforeId`로 보내고, 받은 건수가 50보다 적으면 끝이다 ("더 보기" 버튼이 사라지고 "마지막 기록입니다."). 필터가 바뀌면 처음부터 다시 받는다. 쿼리 키는 `['admin','request-logs', 필터]`.
- 필터 카드: 시작일·종료일(`DatePicker`), IP, 사용자 ID, 상태(전체·2xx·3xx·4xx·5xx), 경로. 입력은 "조회"(또는 Enter)를 눌러야 적용되고, "초기화"는 모두 비우고 조건 없이 조회한다. 사용자 ID가 양의 정수가 아니거나 IP·경로가 길이 제한을 넘으면 안내하고 조회를 막는다 (`requestLogFilterError`, `src/lib/requestLogs.ts`). 시작일 > 종료일은 서버가 400으로 알려 주고 오류 알림으로 보인다 (날짜 선택기는 서로의 범위를 막는다).
- 표 열: 시각(`formatDateTime`, `2026-12-19 00:53:22`, 브라우저 로컬 시각), IP, 사용자 ID, 메서드, URL, 상태(칩), 처리 시간(ms), User-Agent(한 줄 말줄임, 전체는 툴팁). 값이 없으면(비로그인 요청의 사용자 ID, IP·User-Agent null) `-`.
- IP·사용자 ID 칸을 누르면 그 값으로 해당 필터를 채우고 (다른 입력 중인 조건은 유지) 바로 다시 조회한다.
- 상태 칩 색(`requestStatusColor`): 2xx success, 3xx default, 4xx warning, 5xx error. 한국 시장 색(상승 빨강)과 무관한 상태 표시라 MUI 색을 쓴다.
- 기록되지 않는 것: nginx에서 끝나는 요청(301·502 등)과 OPTIONS. `/auth`로 시작하는 url은 쿼리가 제거돼 있다.

## 지원하지 않는 것

백엔드에서 제거한 데이터 수집 일괄 등록 API(`/daily-securities/import*`, `/exchange-rates/import`, `/admin/domestic-daily-prices/import`)의 화면은 만들지 않는다 (수집은 배치 전용). 버튼·대화상자·훅은 이미 지웠다.
