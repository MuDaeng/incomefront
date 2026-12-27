# 종목 상세 (`SecurityDetailPage`, `/securities/:securityId`)

백엔드 문서는 저장소 밖에 있다: 시세·종목 배당은 `../../../income/docs/api/securities.md`, 주식 분할은 `../../../income/docs/api/stock-splits.md`, 로트(매수·매도·수정·삭제)는 `../../../income/docs/api/purchases.md`, 배당 지표는 `../../../income/docs/api/dividends.md`. 여기에는 화면 동작만 적는다. 대화상자 동작은 `./purchase-dialogs.md`.

## 헤더와 카드

- 헤더: 종목명, 통화 칩, 심볼 칩(`security.symbol`, `securityId`는 화면에 쓰지 않는다). 오른쪽에 "추가 매수"(매수 등록 창을 이 종목·현재 계좌 필터로 연다)와 "일괄매도"(보유 계좌가 없으면 비활성) 버튼.
- 카드 네 장: "보유 수량"(아래에 계좌별 수량 칩 `AccountAmountChips`, 계좌가 하나여도 보임, `./accounts.md`), "평균 매수가", "보유 원금", "매수 / 매도 건".
- "평균 매수가" 카드는 현재가와 평균 매수가 대비 변동을 함께 보인다. 현재가는 `/daily-securities`의 마지막 종가다 (`GET /balance/purchases`에는 가격이 없다). 최근 한 달만 먼저 받고 그 안에 시세가 없으면 `from` 없이 전체를 받아, 오래된 시세라도 통합잔고와 같은 값을 쓴다. "보유 원금" 카드도 같은 현재가로 현재금액과 변동을 보인다.

## 주식 분할

분할·병합한 종목은 화면의 수량·가격·주당 배당을 현재 주식 수 기준으로 보인다. 분할이 없으면 저장값·원래 값과 같다. 환산 함수는 `src/lib/stockSplit.ts`다.

- 매수분(`purchaseView`): `adjustedAmount`가 `amount`와 다를 때만 `adjustedAmount`·`adjustedPrice`를 쓴다 (분할이 없어도 `adjustedPrice`는 자릿수가 더 많을 수 있다). 원금·매수금액은 서버의 `purchaseAmount`(배포 전 응답에 없으면 `amount × price`)다 (`purchaseCost`). 카드의 보유 수량·평균 매수가, 매수 내역 표, 환율 수정·계좌 이동·삭제 대화상자가 같은 값을 쓴다.
- 시세(`toCurrentPrices`): `/daily-securities`의 `prices`는 그날 실제 가격이라 `splits`로 환산해 캔들 차트, 시세 카드의 현재가·기간 변동률, 카드와 매수 내역의 현재가에 쓴다. 매수 등록 대화상자의 "이날 종가"는 매수 당시 가격이어야 해서 환산하지 않는다.
- 배당 이력은 `adjustedAmount`(`toCurrentDividends`).
- 분할 이력: `splits`가 있으면 시세 카드 아래에 "주식 분할" + "2026.05.04 · 1주 → 3주" 칩(적용일 오름차순). 없으면 아무것도 안 보인다.
- 백엔드 응답에 새 필드가 없으면(배포 전) 기존 값을 그대로 쓴다.

## 매수 내역 표

- `GET /balance/purchases?securityId` (판 로트 포함, 최근 매수일 순). 열: 매수일, 계좌(`AccountChip` + "계좌 이동" 아이콘), 수량, 매수가, 매수금액, 매도가(판 행이 있을 때만), 수익금, 수익률, 구매 환율(USD 종목만, "구매 환율 수정" 아이콘), 상태("보유 중" 칩, primary 색), 매도 버튼과 "매수 내역 삭제" 아이콘.
- 분할로 저장값과 다른 매수분은 수량 아래에 "매수 당시 2주 · 300,000원"을 작게 보인다. 분할 뒤 매도로 다시 저장된 행(`basisDate` ≠ 매수일)은 "분할 전 …"이다.
- 수익금·수익률(`src/lib/purchaseProfit.ts`)은 위 카드와 같은 현재가로 매수분마다 계산한다: 수익금 = (현재가 − 매수가) × 수량, 수익률 = (현재가 − 매수가) ÷ 매수가 (분할한 매수분은 매수가 = 원금 ÷ 분할 반영 수량). 종목 통화 기준이라 USD 종목은 달러로 보이고 환차익과 배당은 들어 있지 않다. 현재가가 없으면 "-". 카드 제목 아래에 "수익은 YYYY.MM.DD 종가 N 기준"을 보인다(현재가가 없으면 숨김).
- 판 행: 매도가 칸은 `salePrice`(추정이면 "추정" 칩)와 "매도가 수정" 아이콘. 수익금·수익률 칸은 서버의 `realizedProfit`·`realizedReturnRate`이고 아래에 "매매손익"(USD는 `realizedKrwProfit` 원화, 환차익 포함)을 적는다. 값이 없으면 "-".
- 출고 행(`saleKind: TRANSFER_OUT`)은 상태가 "YYYY.MM.DD 출고"이고 매도가·손익이 "-"이며 수정할 수 없다.
- 구매 환율 칸은 `exchangeRateDate`가 null이면 매수 때 저장한 환율, 날짜가 있으면 그날 종가 환율로 대체한 값이라는 툴팁이 붙는다.
- `price`는 서버가 소수 둘째 자리로 버림한 값이다.
- 로트는 `(securityId, purchaseDate, sequence)`로 식별한다 (`/balance/purchases`가 준 값 그대로).

## 시세 차트 (`CandleChart`)

- 손으로 그린 캔들 차트다. MUI X Charts community에는 OHLC 시리즈가 없어서 `ChartsContainer` 위에 band x축과 숨은 `line` 시리즈(축 툴팁에 필요)로 그린다.
- 캔들 색은 `RISE_COLOR`/`FALL_COLOR`. 일봉을 주봉으로 합치는 일은 `src/lib/candles.ts`.

## 배당 이력 카드 (`DividendHistoryCard`)

- `GET /dividends?securityId` (`useSecurityDividends`, 공개 API, 보유와 무관해 키가 `['balance']` 아래가 아니다). 응답은 `{ security, months: [{ month, amount, adjustedAmount, count }] }`다 (지급월별 주당 합계, 지급이 있는 달만, 예정분 포함).
- 빈 달 채우기와 최근 12개월 합계는 `src/lib/dividends.ts`.
- 카드의 지표 상자는 `GET /balance/dividend-metrics`에서 `findMetricsItem`으로 이 종목을 찾아 보인다 (보유 중이 아니면 숨김). `growthBasis`가 `PER_PAYMENT`이면 상자에 `growthBasisNote`("상장 1년 미만 · 회당 평균 a → b").
- 지표 상자 아래 전체 폭 "배당으로 원금 회복" 상자 (보유 중일 때만, `./dividends.md`).

## 로트 작업

- 매도 / 일괄매도("일괄매도" 버튼, `BulkSellDialog`) / 환율 수정(`EditExchangeRateDialog`) / 매도가 수정(`EditSaleDialog`) / 계좌 이동(`MovePurchaseAccountDialog`) / 삭제(`DeletePurchaseDialog`). 상세는 `./purchase-dialogs.md`.
- 삭제한 로트가 종목의 마지막 로트였으면(서버가 보유에서도 지움) 상세 페이지가 `/`로 돌아간다. 남은 로트의 `sequence`는 그대로다.
- 계좌 필터가 걸린 동안은 남은 로트 하나를 종목의 마지막 로트로 보지 않는다 (`./accounts.md`).
