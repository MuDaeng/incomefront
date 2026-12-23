# 공통 화면 요소

여러 화면이 함께 쓰는 UI 규칙과 helper. 백엔드 문서는 이 저장소 밖(`income` 저장소, 이 저장소와 같은 부모 폴더)에 있고 `../../../income/docs/api/`로 링크한다.

## 기간 선택 (`DateRangeBar`)

- 기간 프리셋은 `DateRangeBar.tsx`의 `PRESETS`에 있다. 화면마다 자기 프리셋 목록을 고르고, 짧은 기간부터 긴 기간 순으로 놓는다.
  - 기간 수익률: `last1d` "하루"(= 오늘 ~ 오늘)로 시작해 `sinceStart` "전체"(= `from` 없음 ~ 오늘)로 끝난다.
  - 배당금: `today`를 유지하고 `all`(= `from`/`to` 없음)로 끝난다.
  - 하루가 "오늘 ~ 오늘"인 이유: 서버는 `from` 이전에 산 매수분을 `from − 1`의 종가로 평가하므로 `from` = `to` = 오늘이 어제 종가 대비 오늘의 변동이다 (`../../../income/docs/api/returns.md`).
- 날짜는 `'YYYY-MM-DD'` 문자열로 주고받고, 문자열 그대로 비교해도 순서가 맞다.
- `step`이 있는 프리셋(`PeriodStep`: day·week·month·quarter·year·rolling-year, 전체는 없음)은 버튼 아래에 ◀/▶("이전 기간"/"다음 기간")를 보인다.
  - ◀는 직전 단위 전체로 옮긴다: 주는 월~일, 월·분기·연은 그 전체 기간, 일은 하루씩, 최근 1년은 양 끝을 1년씩.
  - ▶는 앞으로 옮기되 프리셋 자체의 범위(`preset.range()`)에서 멈추고 거기서 비활성이 된다 (그래서 작년에서 올해로는 못 간다).
  - 프리셋 키는 선택된 채로 남는다. 로직은 `src/lib/periodShift.ts`.
- 'YYYY-MM-DD' 날짜 계산은 `addIsoDays`(`src/lib/isoDate.ts`)를 쓴다. `tossImport.ts`와 `ReturnsPage`가 함께 쓰므로 개인 사본을 만들지 않는다.

## 세전·세후 토글

- 기간 수익률과 배당금 페이지에 `TaxModeToggle`이 있다. 선택은 localStorage `income.taxMode`에 기억하고(`useTaxMode`, 두 페이지가 공유, 기본 세전) 값을 고르는 일은 `src/lib/dividendTax.ts`의 view helper(`dividendItemView`, `totalReturnView` 등)가 맡는다.
- 페이지에서 `afterTax*` 필드를 직접 고르지 않는다. 필드가 어긋나기 쉽다.
- 월별 추이(`/balance/monthly`)와 배당 지표(`/balance/dividend-metrics`)는 세전만 있어 토글의 영향을 받지 않는다.
- 비과세(감액배당)로 표시된 배당(`taxFree: true`)은 배당금 페이지의 종목명 옆에 "비과세" 칩이 붙는다.
- 세금 계산 규칙(일반 계좌만 과세 등)은 `../../../income/docs/api/dividends.md` (After tax).

## 표 정렬 (`SortableHeaderCell`)

- 열 머리글을 눌러 정렬한다 (`SortableHeaderCell`, MUI `TableSortLabel`). 처음 누르면 내림차순, 같은 열을 다시 누를 때마다 방향이 바뀌고, 다른 열을 누르면 다시 내림차순으로 시작한다.
- 합계 행은 항상 맨 뒤, 값이 없는 행은 방향과 상관없이 맨 뒤, 같은 값은 서버 순서를 유지한다.
- 로직은 `src/lib/tableSort.ts`(`nextSort`/`applySort`), 상태 훅은 `useTableSort(initial?)`(`src/lib/useTableSort.ts`, `{ sort, onSort }` 반환, `initial`을 생략하면 정렬 없음).
- 쓰는 곳: 기간 수익률의 종합·평가금액·배당금 표, 대시보드의 보유 종목 표.

## 탭 URL (`useTabParam`)

탭은 URL 쿼리(`?tab=`)에 둔다 (`src/lib/useTabParam.ts`). 기본 탭은 키를 지운다. 열린 탭만 렌더하므로 탭 안의 API는 그 탭을 열 때만 호출한다.

## 종목 표 규칙 (종목이 나오는 표 공통)

- 종목 열은 맨 앞 열이고, 가로로 스크롤해도 왼쪽에 고정(`position: sticky`)된다.
  - 순위 표는 순위+종목, 월별 추이(`MonthlyTrendSection`)는 펼침 아이콘+년월, 대여 출고 표는 체크박스+종목을 함께 고정한다.
  - 앞 열 폭을 고정값으로 두고 뒤 열의 `left`를 그 폭에 맞춘다. 체크박스·아이콘 칸은 `stickyCheckboxCellSx`/`CHECKBOX_COLUMN_WIDTH`.
  - 고정 칸은 불투명 배경(`background.paper`)이고 `TableRow hover` 색도 같이 덮는다. 합계 행처럼 hover 색 배경이 필요한 칸은 `ROW_HOVER_OVERLAY`를 불투명 배경 위에 얹는다.
- 종목 칸 내용은 `SecurityLabel`(`src/components/SecurityLabel.tsx`)로 그리며 위에서 아래로 종목명 → 통화 칩(국내/미국) → 심볼 칩(심볼이 있는 표만) 순이다.
  - 칩은 종목명 옆이 아니라 아래 줄에 놓고, 좁으면 칩끼리 줄바꿈한다. 비과세 칩 같은 부가 칩은 칩 줄 끝.
  - 종목명은 모바일(sm 미만)에서 최대 `30vw`까지 쓰고 넘치면 다음 줄로 줄바꿈, 데스크톱은 한 줄 말줄임 (`noWrap` prop 대신 `sx`).
- 기간 수익률(종합·평가금액·배당금 탭)·배당금 페이지의 종목 표(월별 내역·배당금 순위·종목별 배당 지표·원금 회복 표)는 종목 열 헤더 칸에 `securityColumnSx`를, 그 표의 `TableContainer`에 `securityTableContainerSx`를 준다.
  - 모바일(sm 미만)은 화면 폭의 30%(`30vw`)로 고정한다. 최소 폭이라 열이 많으면 가로 스크롤한다. 지정하지 않으면 열 많은 표에서 가장 긴 단어 폭까지 줄어든다.
  - 데스크톱(sm 이상)은 폭을 고정하지 않고 종목명 길이에 맞춘다(공간을 덜 차지하게).
  - 종목명은 `desktopMaxWidth={SECURITY_NAME_WIDTH}`(240)까지 한 줄로 보인다.
- 스타일은 모두 `src/lib/stickyColumn.ts`의 `stickyCellSx`(칸)·`securityNameSx`(종목명)를 쓰고 새로 만들지 않는다.
- 종목 열이 없는 표(계좌·배치 이력·토큰·매수 내역·계좌별 대상 표)에는 해당하지 않는다.

## primary 색 사용처

색은 `src/lib/brandColors.ts` 한 곳에서만 바꾼다 (규칙은 `CLAUDE.md`).

- MUI가 나머지 단계를 만든다: 라이트에서 `primary.contrastText`는 #fff, 다크에서는 `rgba(0, 0, 0, 0.87)`(채운 primary 위 검은 글자).
- `THEME_COLOR`(= 라이트 primary)는 브라우저·PWA 색이다. `index.html`의 `<meta name="theme-color" content="%THEME_COLOR%">`를 `vite.config.ts`의 `themeColorPlugin`이 채우고, 같은 플러그인이 `/manifest.json`을 개발 서버에서 응답하고 빌드에 내보낸다(`buildWebManifest()`, `public/manifest.json`은 없다).
- 명시적으로 쓰는 곳: `StatCard`의 `highlight`(`common.tsx`; 대시보드·배당금 요약 카드, `DividendMetricsSection`)의 값 글자색 (기간 수익률 총수익 카드는 손익 색으로 덮는다)(카드 배경은 채우지 않는다), `Layout`의 ₩ 로고 상자와 활성 메뉴, `LoginPage`의 로고 상자와 기능 제목, `SecurityDetailPage`의 "보유 중" 칩, `SecuritySearch`의 KRW 칩(USD는 secondary).
- 암묵적으로 쓰는 곳(MUI 기본 `color="primary"`): 색 없는 Button, 포커스된 TextField·Select·DatePicker 윤곽선과 라벨, Tabs 표시선과 선택된 탭, Checkbox, Switch, LinearProgress, CircularProgress(`Loading`), Link.
- primary가 아닌 곳: ToggleButtonGroup(표준), IconButton, TableSortLabel, `color="inherit"`/`"error"` 버튼, 차트 `KRW_COLOR`(#1B9E77, `src/lib/chart.ts`의 별도 초록).

## 로딩 (스켈레톤)

- 처음 불러올 때(데이터가 아직 없을 때)는 스피너 대신 그 화면 모양의 스켈레톤을 보인다. 공용 부품은 `src/components/skeletons.tsx`(`SkeletonArea`·`StatCardSkeleton`·`CardSkeleton`·`RowsSkeleton`·`TableCardSkeleton`·`BarChartSkeleton`)이고, 한 화면에만 맞는 조합은 그 페이지 파일에 둔다.
- 제목·필터·버튼처럼 데이터가 필요 없는 부분은 그대로 보이고 내용 자리만 채운다. 카드 폭과 차트 높이는 실제 화면과 같은 상수를 써서 불러온 뒤 자리가 바뀌지 않게 한다.
- `SkeletonArea`가 `role="status"`와 "… 불러오는 중" 이름을 붙인다.
- 로그인 확인 중(`RequireAuth`·`LoginPage`·`AuthCallbackPage`)은 어떤 화면이 나올지 아직 모르므로 스피너(`Loading`)를 쓴다.
- 기간을 바꿔 다시 조회할 때의 표시(배당금·기간 수익률의 `LinearProgress`, 관리자 표의 흐려짐)는 스켈레톤이 아니다.

## 429 (요청 제한)

- `apiErrorMessage`(`src/lib/apiError.ts`)가 모든 429를 "1분 뒤 다시 시도" 한국어 메시지로 바꾼다. 서버 본문은 "ThrottlerException: Too Many Requests"다.
- 자동 로그인(silent login)이 429면 `autoLoginError`에 담아 로그인 페이지에 보여 준다.
- 매수 등록 창은 같은 이유로 매수일 시세 조회를 debounce한다 (`./purchase-dialogs.md`). 쿼리 재시도는 4xx를 건너뛴다.
- 제한 수치는 `../../../income/docs/api/rate-limit.md`.
