# 기간 수익률 (`ReturnsPage`, `/returns`)

백엔드 문서는 저장소 밖에 있다: 계산 규칙은 `../../../income/docs/api/returns.md`, 배당 세금은 `../../../income/docs/api/dividends.md`, 계좌 필터는 `../../../income/docs/api/accounts.md`. 여기에는 화면이 무엇을 어디에 어떤 조건으로 보여 주는지와, 화면이 기대는 서버 값만 적는다.

## 요청

- `usePeriodReturn` → `GET /balance/returns` (`from`/`to`는 선택, `accountId` 필터).
  - `from`을 빼면 전체 기간, `to`를 빼면 오늘(KST)이다. 응답 `from`은 생략했으면 null이고 `to`는 항상 평가일이다.
  - 화면은 null `from`을 "처음부터"로 보여 준다.
- `MonthlyTrendSection`은 `GET /balance/monthly`(`useMonthlyBalance`)를 쓴다 (아래).
- 기간은 `DateRangeBar`(프리셋·◀/▶는 `./common.md`)로 고른다. 계좌는 `AccountSelect`와 `?accountId=`(`./accounts.md`).

## 화면 구성 (위에서 아래로)

1. 헤더, `DateRangeBar`, 세전/세후 `TaxModeToggle`(배당금 페이지와 공유, `./common.md`).
2. 환율 한 줄: "기준환율 x원 (from − 1 환율 날짜) → 현재환율 y원 (날짜) ±z%".
   - `startExchangeRate` → `exchangeRate`, 변동률은 `exchangeRateChange`(`src/lib/exchangeRate.ts`).
   - `from`이 없으면 현재 환율만, 둘 다 없으면 숨긴다.
3. 요약 카드 (총수익, 배당금 등).
4. 종합·평가금액·배당금 탭의 표.
5. 맨 아래 `MonthlyTrendSection` (월별 추이).

## 총수익 카드

- 수익금·수익률 글자색은 `highlight`의 primary가 아니라 `profitColor`(수익 빨강, 손실 파랑, 0이면 기본 글자색)이다.

- 수익금/수익률은 서버의 실제 수익(배당을 전부 재투자한다고 보는 값)을 쓴다: 합계·종목별 `profit`/`returnRate`(+세후 필드)이고, 고르는 일은 `totalReturnView`가 한다. 화면에서 평가손익을 "평가금액 − 매입금액"으로 계산하지 않는다 (서버 `profit`을 쓰거나, total 항목은 평가금액 − `baseAmount`).
- `returnRate`가 null(실제 원금 ≤ 0)이면 `-`로 보이고 정렬에서 맨 뒤에 둔다.
- 카드 아래쪽 목록: 원금, 기준금액(`from`이 있을 때만), 평가금액, 배당금, 실제 원금.
- 배당금과 실제 원금(카드 아래쪽 "배당금(세후 누적)", "실제 원금", 각각 "x원 (원금 대비 y%)", 그리고 종합 표의 해당 열)은 기간 값이 아니라 누적 필드를 쓴다.
  - `cumulativeAfterTaxDividendAmount`, `cumulativePrincipalAmount`, `cumulativeDividendShare`, `cumulativePrincipalShare`. `from`과 세전/세후 토글에 상관없이 처음 매수부터 `to`까지의 세후 값이다.
  - share는 서버 값을 그대로 쓰고 다시 계산하지 않는다. null이면(원가 0) 금액만 보인다. 서버가 각각 버림해서 합이 99.99%일 수 있다.
  - 종합 표의 열은 금액 오른쪽에 작은 회색 글씨로 "(y%)"를 붙인다 (`AmountWithShare`). 정렬은 이 금액 기준이다.
- 별도의 배당금 카드는 기간 배당금과 `baseAmount` 대비 비율(화면에서 계산)을 보인다.

## 기준금액

- 기준금액은 매입원가가 아니라 기간 기준(서버 `baseAmount`)이다. 원가는 `purchaseAmount`로 따로 남는다 (정의는 `../../../income/docs/api/returns.md`의 "Profit is a period return against `baseAmount`").
- 기준금액을 쓰는 곳은 원금과 나란히 보인다. `from`이 없으면(전체) 모든 기준이 원가라서 기준금액 열과 카드 줄을 숨기고, 배당금 카드는 "원금 대비"라고 쓴다.
- `from`이 있으면 총수익 카드의 기준금액 아래에 작은 들여쓴 두 줄 (`BaseSplitLine`): "기존 보유분 (from − 1 평가)", "기간 중 매수분". 값은 서버 `heldBaseAmount`/`boughtBaseAmount`이고 합이 `baseAmount`와 같다.
- 종합 표의 기준금액 칸(행과 합계)은 "기존 보유 x원" / "기간 매수 x원" 보조 줄을 더한다 (`BaseAmountCell`).
- 평가금액 항목은 `krwBaseAmount`/`usdBaseAmount`, `startClosingPrice`/`startPriceDate`(시작 종가가 null이면 원가를 쓴 것)를 쓴다.
- 종가 조회일(하루 프리셋이 지난밤 미국장을 보여 주는 이유 포함)은 `../../../income/docs/api/returns.md`의 "Close lookup dates".

## 표 정렬

종합·평가금액·배당금 표는 머리글 클릭으로 정렬한다 (규칙은 `./common.md`의 표 정렬).

- 세전/세후 열은 보이는 값으로 정렬한다.
- 종료 종가 열은 정렬하지 않는다 (KRW와 USD가 섞임).
- 상태는 표마다 따로이고 탭을 바꾸면 초기화된다.

## 월별 추이 (`MonthlyTrendSection`)

- `GET /balance/monthly?from&to` (`useMonthlyBalance`). `from`/`to`는 둘 다 필수 `YYYY-MM`이다.
  - 화면의 `YYYY-MM-DD` 범위를 `monthsForDateRange`로 바꾸고, `to`는 현재 달, 길이는 120개월로 자른다. 남는 구간이 없으면 호출하지 않는다.
  - `from`이 null이면(처음부터) 최근 120개월을 요청하고 앞쪽의 빈 달을 `trimLeadingEmptyMonths`로 버린다. 둘 다 `src/lib/months.ts`.
- 차트는 평가금액(굵은 선), 실제 원금, 원금(점선)을 그린다. 표는 서버 `profit`/`returnRate`를 보이고 화면에서 수익률을 다시 계산하지 않는다.
- 매도한 종목은 보유 수량 0으로 배당이 있는 동안 `items`에 남는다. `dividendAmount`는 달별이 아니라 처음 배당부터의 누적이다 (`../../../income/docs/api/returns.md`).
- 같은 API의 이번 달 `profit`을 "배당으로 원금 회복" 카드도 쓴다 (`./dividends.md`).
