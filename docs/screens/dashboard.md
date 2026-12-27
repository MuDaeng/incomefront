# 대시보드 (`DashboardPage`, `/`)

백엔드 문서는 저장소 밖에 있다: 보유 목록(`GET /balance`)은 `../../../income/docs/api/purchases.md`, 계좌별 수량은 `../../../income/docs/api/accounts.md`, 원금 탭의 `GET /balance/returns`는 `../../../income/docs/api/returns.md`, 예상 연배당은 `../../../income/docs/api/dividends.md`. 여기에는 화면 동작만 적는다.

## 구성

- 계좌 필터 `AccountSelect`(`?accountId=`, `./accounts.md`)와 요약 카드(`StatCard`; `highlight`인 총 평가금액은 일반 외곽선 카드에 값만 크고 primary 색, 그 아래 손익·수익률은 다른 카드처럼 `ProfitText`로 상승 빨강·하락 파랑), "예상 연배당 (세전)" 카드, 자산 구성 카드, 보유 종목 표.
- 요약 카드 배치: 총 평가금액이 넓고 나머지 셋(국내 주식·미국 주식·예상 연배당)이 좁다. xs는 한 줄씩, sm은 2열, md 이상은 총 평가금액이 한 줄을 다 쓰고 나머지 셋이 3열, xl은 총 평가금액 6칸 + 나머지 각 2칸이다.
- 국내 주식·미국 주식 카드 라벨 앞에는 지름 8px 점(`KRW_COLOR`/`USD_COLOR`)이 있다. 자산 구성 범례의 줄 라벨 앞에도 조각 색의 같은 점이 있고, 다른 곳에는 쓰지 않는다 (`ColorDot`).
- "예상 연배당" 카드는 `GET /balance/dividend-metrics`(`useDividendMetrics`)의 값이다 (`./dividends.md`).
- 요약 카드와 자산 구성·보유 종목 사이에 "월 배당 목표" 카드(`DividendGoalCard`, 동작은 `./dividends.md`)가 있다. 계좌 필터와 상관없이 전체 계좌 값이고, 로딩·오류는 카드 안에서만 처리한다. 고른 계좌에 보유 종목이 없어도 보이고, 보유 종목이 하나도 없는 첫 화면에는 보이지 않는다.
- 종목 표의 종목명 아래에는 `GET /balance` 항목의 `symbol`이 보인다 (`securityId`는 보이지 않는다).
- 로딩은 스켈레톤이다 (`./common.md`의 로딩). 잔고를 처음 불러올 때(계좌를 바꿔 새로 불러올 때 포함) 제목·계좌 선택·매수 등록은 그대로 두고 그 아래만 `DashboardSkeleton`으로 채운다. 배당 지표만 늦으면 "예상 연배당" 카드의 값만, 원금 탭은 도넛·범례 자리만 스켈레톤이다. 요약 카드 폭은 실제 카드와 같은 상수(`TOTAL_CARD_SIZE`, `SUMMARY_CARD_SIZE`)를 쓴다.

## 보유 종목 표

- 전체·국내·미국 필터가 있다. 필터는 `DashboardPage`에 있어 필터를 바꿔도 정렬이 유지된다.
- 열 머리글(종목·보유수량·매입평균가·평가금액·평가손익·수익률)로 정렬한다. 규칙은 기간 수익률 표와 같다 (`./common.md`의 표 정렬: `SortableHeaderCell` + `nextSort`/`applySort`).
  - 처음에는 평가금액 내림차순이고 그 머리글에 표시가 이미 있다. 상태는 `useTableSort(DEFAULT_HOLDINGS_SORT)`.
  - 키 타입과 값 함수는 `src/lib/holdingsSort.ts`.
  - 현재가 열은 정렬하지 않는다 (KRW와 USD가 섞임).
  - 평가손익과 매입평균가는 KRW 값으로 정렬한다 (`krwEvaluationAmount − krwPurchaseAmount`, `krwAveragePrice`).
- 보유 수량 아래에 계좌별 수량 칩 (`AccountAmountChips`, `./accounts.md`). 대시보드는 `hideSingleAmount`를 줘서 계좌가 하나면 수량 없이 계좌 이름만 보인다 (총 수량과 같으므로).

## 자산 구성 카드

종목·시장·원금 토글이 있고, 세 탭 모두 얇은 도넛(`AllocationDonut`: 높이 `DONUT_HEIGHT` 240px, 반지름은 그리는 영역 기준 안쪽 70%·바깥 100%라 카드가 좁아지면 같은 비례로 줄어든다, 조각 사이는 1.5도 틈과 반경 4의 둥근 모서리로 나눈다) 아래에 범례(`Legend`/`LegendRow`, 줄 간격 12px)를 둔다. 툴팁은 "금액 (x.x%)". 범례는 라벨(조각 색 점 + 이름) | 비율 % | 원화 금액 세 열의 grid이고(줄마다 subgrid), %와 금액은 오른쪽 정렬로 열이 맞는다. 비율은 모든 탭에서 소수 1자리(`formatPercent(v, 1)`).

도넛 조각이나 범례 줄에 마우스를 올리면 그 조각과 줄만 강조되고 나머지 조각·줄은 흐려진다 (강조 상태는 `AllocationCard`의 `highlightedId` 하나를 도넛 `highlightedItem`/`onHighlightChange`와 범례가 같이 쓴다, 탭을 바꾸면 지운다).

- **종목 탭**: 평가금액 상위 6개 + 기타(회색), 조각마다 `CHART_COLORS`. 가운데는 비어 있다(합계는 요약 카드의 총 평가금액). 비율은 합계 대비 소수 1자리.
- **시장 탭**: 국내 `KRW_COLOR`, 미국 `USD_COLOR`. 가운데는 비어 있다.

- **원금 탭**: 취득 원가 중 실제 원금과 세후 배당금이 얼마씩인지 보여 준다.
  - 이 탭이 선택된 동안에만 `GET /balance/returns`를 부른다: `from` 없음(처음부터), `to` = 오늘(`PRESETS.sinceStart.range().to`), 페이지의 `accountId`. `usePeriodReturn`의 4번째 인자 `enabled`로 막는다. 읽는 값은 `total.total`.
  - 도넛 가운데는 "원금 `purchaseAmount`"이다(`DonutCenter`, `useDrawingArea`; 종목·시장 탭 가운데는 비어 있다). 범례는 실제 원금(`cumulativePrincipalAmount`, `PRINCIPAL_COLOR`)과 배당금(세후)(`cumulativeAfterTaxDividendAmount`, `DIVIDEND_COLOR`)을 "y% x원"으로 보인다. y%는 서버 `cumulativePrincipalShare`/`cumulativeDividendShare`이고, 둘이 null이면 금액만 보인다. 다시 계산하지 않고 소수 1자리로만 보인다.
  - 0 이하인 조각은 그리지 않는다. 실제 원금이 0 이하이면 배당금 조각만 그리고, 범례에는 서버 값(음수 포함)을 그대로 보인다. 그릴 조각이 없으면 도넛 자리(도넛과 같은 `DONUT_HEIGHT`)에 도넛 가운데와 같은 모양의 "원금 x원"(`CenterText`)과 짧은 빈 상태 문구("표시할 원금이 없어요")를 보인다.
  - 계산은 `principalAllocation`(`src/lib/principalAllocation.ts`).
