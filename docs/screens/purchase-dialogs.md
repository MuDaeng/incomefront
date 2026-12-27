# 매수·매도 대화상자

백엔드 문서는 저장소 밖에 있다: `../../../income/docs/api/purchases.md` (등록·매도·환율·삭제·이동), `../../../income/docs/api/accounts.md` (계좌 선택 규칙). 여기에는 대화상자가 무엇을 보여 주고 어떻게 검증하는지만 적는다. 이 대화상자들은 종목 상세 페이지(`./security-detail.md`)와 사이드 메뉴에서 연다.

## 매수 등록 (`RegisterPurchaseDialog`)

- `Layout`이 전역 "매수 등록" 대화상자를 소유하고 페이지에는 outlet context로 연다: `useLayout().openRegister(security?, accountId?)`.
- 증권사 선택 아래에, 그 증권사에 계좌가 있으면 계좌 선택을 보인다. 계좌가 없으면 "새 일반 계좌가 만들어진다"는 안내를 보인다. 요청에는 `securityCompany`를 항상 보내고 `accountId`는 선택이다 (생략하면 서버가 그 증권사 첫 계좌, 없으면 일반 계좌를 만든다).
- 처음 선택값은 페이지의 계좌 필터이고, 없으면 마지막으로 쓴 증권사·계좌다 (localStorage `income.lastAccount`, `initialRegisterAccount`).
- 환율(`exchangeRate`, 원/달러, USD 종목만 보임)은 선택이고 KRW 종목에서는 무시된다. 비우면 서버가 매수일의 USD 환율을 저장한다. 환율을 조회하는 GET이 없어서 대화상자는 필드를 미리 채우지 않고 비워 둔다.
- 매수일에 일별 시세가 없으면 서버가 거절하므로, 대화상자는 그 날짜의 `/daily-securities`를 먼저 확인한다. 이 조회는 429를 피하려고 debounce한다 (`useDebounced`, 제한 수치는 `../../../income/docs/api/rate-limit.md`).
- 검증은 서버 Zod를 따른다 (`CLAUDE.md`): 양수 소수 문자열(`isPositiveDecimal`).

## 매도 (`SellDialog`)

- 한 로트를 판다. 수량은 그 로트의 보유 수량 이하의 양수, 매도일은 매수일 이후여야 한다 (클라이언트 검증이 서버 스키마를 따른다).
- 보유 수량·매수 단가는 분할 반영 값(`purchaseView`)이다. 수량을 직접 고치기 전에는 전량이 채워지고, 매도일을 바꾸면 따라 바뀐다.
- 서버는 매도일 기준 주식 수로 검증한다. 고른 매도일 뒤에 분할이 있으면(`splits`) "보유 수량 (매도일 기준)"과 그날 기준 단가를 보이고, 초과 여부는 화면에서 막지 않고 서버 오류로 알린다.
- 매도 단가·환율은 아래 "매도 단가와 매도 환율".

## 계좌별 일괄매도 (`BulkSellDialog`)

- 상세 페이지의 "일괄매도" 버튼이 연다. 훅은 `useBulkSellBalance`.
- 계좌 목록은 `accountAmounts`에서 오고, 요청에는 계좌의 증권사와 `accountId`를 함께 보낸다.
- 서버는 그 계좌의 매도일 이전 미판매 로트에서 최근 매수분부터(LIFO) 판다. 대화상자는 계좌의 총 보유 수량만 확인하고, 매도일 때문에 부족한 경우는 서버 400 메시지를 그대로 보인다.
- 고른 매도일 뒤에 분할이 있으면 그날까지 산 매수분의 매도일 기준 수량(`accountSharesOn`)을 "보유 수량 (매도일 기준)"으로 보이고, 초과 여부는 서버가 판단한다.

## 매도 단가와 매도 환율 (`SaleTermsFields`, 매도·일괄매도 공통)

- "매도 단가 (1주)"는 매도일 이전 최근 종가(`/daily-securities`, 14일 전부터 조회, debounce)로 채운다. 매도일 기준 원래 가격이고, 그 종가 뒤 매도일까지 분할이 있으면 환산한다 (`closeForSale`, `src/lib/saleClose.ts`).
- 직접 고친 값만 `salePrice`로 보낸다. 종가 기본값은 실제 체결가가 아니므로 보내지 않아 "추정"으로 남는다. 고친 값은 매도일을 바꿔도 유지되고, 비우면 추정이다.
- "매도 환율 (선택)"은 USD 종목만. 비우면 보내지 않아 서버가 매도일 환율로 계산한다.

## 매도가 수정 (`EditSaleDialog`)

- 판 행(출고 제외) 하나의 매도 단가·환율을 고친다. 훅은 `useUpdateSale` (`PATCH /balance/purchases/sale`).
- 저장된 값만 칸에 채운다. 추정값·대체 환율은 안내 문구로만 보인다. 바꾼 것이 있을 때만 저장할 수 있다.
- `salePrice`는 항상 보낸다(비우면 null = 추정). `saleExchangeRate`는 USD만 보내고 비우면 null.
- "추정값으로 되돌리기"는 저장된 매도가가 있을 때만 보이며 `salePrice: null`만 보낸다 (환율은 유지).

## 구매 환율 수정 (`EditExchangeRateDialog`)

- 한 로트의 저장된 매수 환율을 바꾼다 (판 로트도 가능). 훅은 `useUpdateExchangeRate`.
- "삭제" 버튼은 `exchangeRate: null`을 보내 저장값을 지우고 매수일 환율로 되돌린다. 키를 빼면 서버가 400이므로 항상 보낸다 (KRW 종목도 400).

## 계좌 이동 (`MovePurchaseAccountDialog`)

`./accounts.md`의 "로트의 계좌 이동" 참고.

## 로트 삭제 (`DeletePurchaseDialog`)

- 잘못 등록한 한 로트를 지운다 (판 로트도 가능, `useDeletePurchase`). "삭제하면 되돌릴 수 없습니다" 확인 대화상자를 거친다.
- 그 종목의 마지막 로트였으면 상세 페이지가 `/`로 돌아간다 (`./security-detail.md`).
