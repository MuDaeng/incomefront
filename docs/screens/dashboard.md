# 대시보드 (`DashboardPage`, `/`)

백엔드 문서는 저장소 밖에 있다: 보유 목록(`GET /balance`)은 `../../../income/docs/api/purchases.md`, 계좌별 수량은 `../../../income/docs/api/accounts.md`, 원금 탭의 `GET /balance/returns`는 `../../../income/docs/api/returns.md`, 예상 연배당은 `../../../income/docs/api/dividends.md`. 여기에는 화면 동작만 적는다.

## 구성

- 계좌 필터 `AccountSelect`(`?accountId=`, `./accounts.md`)와 요약 카드(`StatCard`; `highlight`인 총 평가금액은 일반 외곽선 카드에 값만 크고 primary 색), "예상 연배당 (세전)" 카드, 자산 구성 카드, 보유 종목 표.
- 요약 카드 배치: 총 평가금액이 넓고 나머지 셋(국내 주식·미국 주식·예상 연배당)이 좁다. xs는 한 줄씩, sm은 2열, md 이상은 총 평가금액이 한 줄을 다 쓰고 나머지 셋이 3열, xl은 총 평가금액 6칸 + 나머지 각 2칸이다.
- 국내 주식·미국 주식 카드 라벨 앞에는 지름 8px 점(`KRW_COLOR`/`USD_COLOR`)이 있다. 자산 구성 시장 탭의 줄 라벨 앞에도 같은 점이 있고, 다른 곳에는 쓰지 않는다 (`MarketDot`).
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

종목·시장·원금 토글이 있다. 도넛 차트 없이 줄마다 "라벨 / 비율 % 금액 / 얇은 가로 막대"를 순위대로 세운다 (`AllocationRow`, 줄 간격 12px, 막대 높이 6px, 트랙은 `action.selected`).

- **종목 탭**: 평가금액 상위 6개 + 기타. 1위 막대만 `primary.main`이고 나머지는 글자색을 옅게 깐 중립 단계(2~3위 40%, 4~6위 28%, 기타 16% 불투명도)라 라이트·다크 모두 따라간다. 비율은 합계 대비 소수 1자리.
- **시장 탭**: 국내 `KRW_COLOR`, 미국 `USD_COLOR` 막대와 같은 색 점.

- **원금 탭**: 취득 원가 중 실제 원금과 세후 배당금이 얼마씩인지 보여 준다.
  - 이 탭이 선택된 동안에만 `GET /balance/returns`를 부른다: `from` 없음(처음부터), `to` = 오늘(`PRESETS.sinceStart.range().to`), 페이지의 `accountId`. `usePeriodReturn`의 4번째 인자 `enabled`로 막는다. 읽는 값은 `total.total`.
  - 줄: 맨 위 "원금 `purchaseAmount`", 그 아래 실제 원금(`cumulativePrincipalAmount`, `PRINCIPAL_COLOR`)과 배당금(세후)(`cumulativeAfterTaxDividendAmount`, `DIVIDEND_COLOR`)을 "y% x원"으로 보인다. y%는 서버 `cumulativePrincipalShare`/`cumulativeDividendShare`이고, 둘이 null이면 금액만 보인다. 다시 계산하지 않는다.
  - 0 이하인 값은 막대를 채우지 않는다. 실제 원금이 0 이하이면 배당금 막대만 채우고(폭 100%), 줄에는 서버 값(음수 포함)을 그대로 보인다. 채울 막대가 없으면 줄 아래에 짧은 빈 상태 문구("표시할 원금이 없어요").
  - 계산은 `principalAllocation`(`src/lib/principalAllocation.ts`).
