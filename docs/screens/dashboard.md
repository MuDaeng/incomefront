# 대시보드 (`DashboardPage`, `/`)

백엔드 문서는 저장소 밖에 있다: 보유 목록(`GET /balance`)은 `../../../income/docs/api/purchases.md`, 계좌별 수량은 `../../../income/docs/api/accounts.md`, 원금 탭의 `GET /balance/returns`는 `../../../income/docs/api/returns.md`, 예상 연배당은 `../../../income/docs/api/dividends.md`. 여기에는 화면 동작만 적는다.

## 구성

- 계좌 필터 `AccountSelect`(`?accountId=`, `./accounts.md`)와 요약 카드(`StatCard`, `highlight`는 primary 색), "예상 연배당 (세전)" 카드, 자산 구성 카드, 보유 종목 표.
- "예상 연배당" 카드는 `GET /balance/dividend-metrics`(`useDividendMetrics`)의 값이다 (`./dividends.md`).
- 종목 표의 종목명 아래에는 `GET /balance` 항목의 `symbol`이 보인다 (`securityId`는 보이지 않는다).

## 보유 종목 표

- 전체·국내·미국 필터가 있다. 필터는 `DashboardPage`에 있어 필터를 바꿔도 정렬이 유지된다.
- 열 머리글(종목·보유수량·매입평균가·평가금액·평가손익·수익률)로 정렬한다. 규칙은 기간 수익률 표와 같다 (`./common.md`의 표 정렬: `SortableHeaderCell` + `nextSort`/`applySort`).
  - 처음에는 평가금액 내림차순이고 그 머리글에 표시가 이미 있다. 상태는 `useTableSort(DEFAULT_HOLDINGS_SORT)`.
  - 키 타입과 값 함수는 `src/lib/holdingsSort.ts`.
  - 현재가 열은 정렬하지 않는다 (KRW와 USD가 섞임).
  - 평가손익과 매입평균가는 KRW 값으로 정렬한다 (`krwEvaluationAmount − krwPurchaseAmount`, `krwAveragePrice`).
- 보유 수량 아래에 계좌별 수량 칩 (`AccountAmountChips`, `./accounts.md`). 대시보드는 `hideSingleAmount`를 줘서 계좌가 하나면 수량 없이 계좌 이름만 보인다 (총 수량과 같으므로).

## 자산 구성 카드

종목·시장·원금 토글이 있다.

- **원금 탭**: 취득 원가 중 실제 원금과 세후 배당금이 얼마씩인지 보여 준다.
  - 이 탭이 선택된 동안에만 `GET /balance/returns`를 부른다: `from` 없음(처음부터), `to` = 오늘(`PRESETS.sinceStart.range().to`), 페이지의 `accountId`. `usePeriodReturn`의 4번째 인자 `enabled`로 막는다. 읽는 값은 `total.total`.
  - 범례: 맨 위 "원금 `purchaseAmount`", 그 아래 실제 원금(`cumulativePrincipalAmount`)과 배당금(세후)(`cumulativeAfterTaxDividendAmount`)을 "x원 y%"로 보인다. y%는 서버 `cumulativePrincipalShare`/`cumulativeDividendShare`이고, 둘이 null이면 금액만 보인다. 다시 계산하지 않는다.
  - 0 이하인 조각은 그리지 않는다. 실제 원금이 0 이하이면 배당금 조각만 그리고, 범례에는 서버 값(음수 포함)을 그대로 보인다. 그릴 것이 없으면 짧은 빈 상태 문구("표시할 원금이 없어요").
  - 계산은 `principalAllocation`(`src/lib/principalAllocation.ts`).
