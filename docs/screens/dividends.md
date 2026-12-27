# 배당금 (`DividendsPage`, `/dividends`)

백엔드 문서는 저장소 밖에 있다: 배당 내역·세금·배당 지표는 `../../../income/docs/api/dividends.md`, 종목 배당(`GET /dividends`)과 시세는 `../../../income/docs/api/securities.md`. 여기에는 화면이 무엇을 어디에 어떤 조건으로 보여 주는지와, 화면이 기대는 서버 값만 적는다.

## 요청

- `GET /balance/dividends` (`from`/`to`는 둘 다 선택, 안 주면 제한 없음, `accountId` 필터).
  - 응답 `to`는 항상 날짜다 (안 주면 오늘). `months`/`total`은 오늘까지 지급된 배당만, 이후 지급분은 `scheduled: { total, items }`(같은 형태, 지급일 순)로 따로 온다.
  - 그래서 기간 수익률·월별 추이에는 지급 전 배당이 섞이지 않는다.
- 미국 배당 중 계좌별 금액이 $0.01 미만인 것은 서버가 미지급으로 보고 항목에서 뺀다. 화면은 그 항목을 받지 못한다 (`../../../income/docs/api/dividends.md`의 "USD minimum payment").

## 화면 구성

헤더, `DateRangeBar`(기간 프리셋은 `./common.md`), 세전/세후 `TaxModeToggle`, 요약 카드 세 개는 위에 고정하고 그 아래 `Tabs`가 한 번에 한 섹션만 보여 준다.

| 탭 | URL | 내용 |
|---|---|---|
| 월별 내역 (기본) | 쿼리 없음 | "지급 예정" 카드, 월별 차트, 월별 아코디언 |
| 배당금 순위 | `?tab=ranking` | `DividendRankingTable` |
| 배당 지표 | `?tab=metrics` | `DividendMetricsSection` + `DividendRecoveryCard` |
| 예상 | `?tab=forecast` | `DividendForecastSection` (목표 카드, 12개월 합계, 월별 차트·종목 목록) |

- 탭은 `useTabParam`(`./common.md`)이 URL 쿼리로 관리하고 기본 탭은 키를 지운다. 열린 탭만 렌더하므로 `/balance/dividend-metrics`와 `/balance/monthly`는 배당 지표 탭을 열 때만 호출한다.
- "지급 예정" 카드(`scheduled`)는 월별 내역 탭 맨 위와 카드 하단 줄에 나온다.

## 배당금 순위

- 별도 API가 없다. `rankDividends`(`src/lib/dividendRanking.ts`)가 기간의 지급분(`months`, `scheduled` 제외)을 종목별로 합친다. 세전/세후 토글은 `dividendItemView`로 따른다.
- 열: 횟수, 종목 통화 금액, 원화 금액(환율이 없는 항목은 원화 합계에서 빠진다), 원화 합계 대비 비율(소수 둘째 자리 버림).
- 정렬: 원화 금액 내림차순, 같으면 종목명. 행은 종목 상세 페이지로 링크한다.

## 세전·세후

- 세금 규칙과 필드는 백엔드(`../../../income/docs/api/dividends.md`의 "After tax")에 있고, 화면은 토글(`./common.md`)에 따라 `src/lib/dividendTax.ts` helper로 필드를 고른다.
- 비과세(감액배당) 배당은 배당금 페이지의 종목명 옆에 "비과세" 칩이 붙는다.

## 권리락일

- 배당 항목은 `exDividendDate`(nullable)를 가진다. 배당금 페이지는 기준일(`noticeDate`)과 권리락일 두 날짜를 모두 보여 주고, 권리락일이 null이면 `-`와 툴팁을 보인다.
- 서버가 어느 날짜를 기준으로 배당을 세는지는 `../../../income/docs/api/dividends.md`의 "Rules".

## 배당 지표 탭

- `GET /balance/dividend-metrics?accountId` (`useDividendMetrics`, 키는 `['balance']` 아래). 오늘 기준이고 페이지 기간과 무관하다. 필드 의미는 `../../../income/docs/api/dividends.md`.
- 표시하는 곳:
  - 배당금 페이지의 `DividendMetricsSection` (종목별 배당 지표 표)
  - 대시보드의 "예상 연배당" 카드 (`./dashboard.md`)
  - 종목 상세의 `DividendHistoryCard` 지표 상자 (`./security-detail.md`)
- `growthBasis`가 `PER_PAYMENT`이면 상세 상자에 `growthBasisNote`로 "상장 1년 미만 · 회당 평균 a → b"를, `DividendMetricsSection`에는 "회당 평균" 설명을 붙인다.
- helper는 `src/lib/dividendMetrics.ts`. 부호 없는 퍼센트는 `formatPercent`.

## 예상 탭 (`DividendForecastSection`)

- `GET /balance/dividend-forecast?accountId` (`useDividendForecast`, 키는 `['balance']` 아래라 매수·매도·분할·비과세 변경 때 다시 받는다). 이번 달부터 12개월이고 페이지 기간과 무관하다. 계산 규칙과 필드는 `../../../income/docs/api/dividends.md`.
- 위에서부터: 월 배당 목표 카드, "추정은 … 다를 수 있어요" 안내, 카드 둘("12개월 합계"(토글을 따름, 받음·확정·추정 내역) · "세후 월평균"(항상 세후)), 월별 누적 막대(`FORECAST_COLORS`, 추정은 옅게), "달별 종목" 아코디언 12개, "추정에서 뺀 종목".
- 세후의 상태별 금액은 서버에 없어 `items`의 `afterTaxKrwAmount`를 더한다 (`forecastAmounts`, `src/lib/dividendForecast.ts`).
- 아코디언은 배당이 있는 첫 달만 처음에 펼친다. 표의 열은 종목 · 상태 칩(받음/확정/추정) · 지급일(추정은 "예상 1월 15일쯤") · 주당 배당금(종목 통화) · 수량 · 금액(원화, 토글을 따름). 배당락일은 보이지 않는다.
- 12개월 동안 배당이 없으면(보유가 없을 때 포함) 빈 안내만 보이고, 뺀 종목이 있으면 그 카드는 남는다.
- 오류는 `ErrorAlert` + 다시 시도. 환율이 없는 404는 서버 문구 그대로, 아직 배포 전 서버의 404(`Cannot GET …`)는 "준비 중" 문구로 바꾼다 (`forecastError`).

## 월 배당 목표 (`DividendGoalCard`)

- `GET /dividend-goal`, `PUT /dividend-goal { monthlyAmount }` (null이면 삭제). 예상 탭에서는 설정·수정(`DividendGoalDialog`, 1원 이상 12자리까지)·삭제(`ConfirmDeleteDialog`)를 하고, 대시보드(`./dashboard.md`)에서는 예상 탭 링크만 있다.
- 달성률 = `afterTaxMonthlyAverage` ÷ 목표 (`goalProgress`, 소수 1자리 아래 버림). 목표는 전체 계좌 기준이라 계좌 필터를 골라도 `accountId` 없이 부른 예상 배당으로 계산한다.
- 목표액, 예상 월평균(세후), 모자라는 금액(넘으면 "넘는 금액"과 "목표 달성" 칩), 진행 막대(100%에서 멈춤)를 보인다.
- 목표가 없으면 한 줄 안내와 "목표 정하기"만 보이고 예상 배당을 부르지 않는다.
- `GET /dividend-goal`이 404(배포 전 서버)면 카드를 숨긴다. 예상 배당만 실패하면 목표액과 수정·삭제는 남고 그 아래에 오류를 보인다.

## 배당으로 원금 회복 (`DividendRecoveryCard`)

별도 백엔드 API가 없고 두 응답을 화면에서 조합한다.

- 대상: 보유 종목(수량 0인 다 판 종목 제외) 중 `GET /balance/monthly`의 이번 달 하나만 본 `profit − realizedProfit`(평가손익 + 배당)이 음수인 종목. 손실은 그 절댓값이고, 실제 원금은 `principalAmount + realizedProfit`(= 원금 − 누적 세후 배당)이다. 이미 판 매매의 손익은 넣지 않는다 (`withoutRealized`).
- 회복 개월 수 = ceil(손실 ÷ `krwAnnualDividend` × 12) (`/balance/dividend-metrics`). 배당이 없으면 null.
- 표시 위치:
  - `DividendRecoveryCard`: 배당 지표 탭의 종목별 배당 지표 아래 (보유 종목이 있을 때만; 손실 종목이 없으면 안내 문구, 월별 호출이 실패하면 `ErrorAlert`).
  - 종목 상세의 지표 상자 아래 전체 폭 상자 (보유 중일 때만; 손실이 없으면 "배당 포함 손실이 없어요 (+gain)", 월별 호출이 실패하면 오류 줄).
- 주의 문구 `RECOVERY_NOTE`: 현재 가격과 배당이 유지된다는 가정, 세전, `dividendAmount`에는 이미 판 로트에서 받은 배당도 들어 있다.
- helper는 `src/lib/dividendRecovery.ts`.
