# 계좌 (`AccountsPage`, `/accounts`) 와 계좌 필터

백엔드 문서는 저장소 밖에 있다: 계좌 API와 계좌 해석 규칙은 `../../../income/docs/api/accounts.md`, 로트 이동은 `../../../income/docs/api/purchases.md`. 여기에는 화면 동작만 적는다.

## 계좌 관리 페이지

- 사이드 메뉴의 "계좌 관리". 계좌 목록을 보고 만들고, 유형을 바꾸고, 지운다.
- 훅: `useAccounts`(`GET /accounts?securityCompany`, id 순), `useCreateAccount`(`POST /accounts`, 유형을 안 주면 서버가 `NORMAL`), `useUpdateAccountType`(`PATCH /accounts/:id/type`), `useDeleteAccount`(`DELETE /accounts/:id`).
- 로트(판 것 포함)가 남은 계좌는 서버가 400으로 지우지 못하게 한다 (`../../../income/docs/api/accounts.md`).
- 계좌 목록 쿼리 키는 `['balance','accounts',…]`다. 매수 등록이 계좌를 새로 만들 수 있어 `['balance']` 접두사 무효화로 함께 갱신되게 한 것이다.
- 계좌 유형 `NORMAL`·`ISA`·`IRP`·`PS` = 일반·ISA·IRP·연금저축은 `src/lib/account.ts`에 라벨이 있다. 증권사(`SecurityCompany`, 한국 증권사 + `ETC`)는 `src/lib/securityCompany.ts`에 있고 증권사마다 구분되는 `color`를 가진다 (주요 증권사는 브랜드 색에 가깝게). 두 목록은 백엔드 enum과 같아야 한다 (`CLAUDE.md`).

## 계좌 이름

- `accountLabel`: "토스증권 · ISA". `accountShortLabel`: "토스", "토스 ISA" (둘 다 `src/lib/account.ts`).
- 같은 증권사+유형 계좌가 둘 이상일 때만 ` #id` 접미사를 붙인다.

## 계좌 필터 (모든 페이지 공통)

- 선택한 계좌는 URL 쿼리 `?accountId=`에 둔다 (`useAccountParam`, `src/lib/useAccountParam.ts`). 값이 없으면 전체 계좌.
- 화면은 `AccountSelect`("전체 계좌" + `GET /accounts`의 모든 계좌)로 보여 주고 요청에 `accountId`를 붙인다. 필터는 서버의 `GET /balance`, `/balance/purchases`, `/balance/dividends`, `/balance/returns`, `/balance/monthly`, `/balance/dividend-metrics`에 적용된다 (배당은 그 계좌가 가진 수량만으로 계산된다).
- 상세 페이지 링크에는 `securityDetailPath`(`src/lib/account.ts`)로 필터를 넘긴다.
- 필터가 걸린 동안 상세 페이지는 남은 로트가 하나여도 그것을 종목의 마지막 로트로 보지 않는다 (삭제 후 `/`로 돌아가는 처리가 다르다, `./security-detail.md`).

## 계좌 칩

- `AccountChip`(`src/components/SecurityCompanySelect.tsx`): 증권사 색을 입힌 칩. 상세 페이지 로트 표가 `GET /balance/purchases` 항목의 `accountId`·`securityCompany`·`accountType`으로 보인다.
- `AccountAmountChips`(같은 파일): `GET /balance` 항목과 `GET /balance/purchases`의 `accountAmounts`(`[{ accountId, securityCompany, accountType, amount }]`)를 증권사 색 칩("토스 3", "토스 ISA 2")으로 보인다.
  - 대시보드는 보유 수량 아래, 상세 페이지는 "보유 수량" 카드에서 계좌가 하나여도 보인다.
  - 대시보드는 `hideSingleAmount`를 주어 계좌가 하나면 이름만 보인다.
- 서버가 주는 `accountAmounts`는 미판매 로트만, 수량 > 0인 계좌만, `accountId` 필터 뒤의 값이고 계좌 id 순이다.

## 로트의 계좌 이동 (`MovePurchaseAccountDialog` "계좌 이동")

- 상세 페이지 로트 표에서 한 로트를 사용자의 다른 계좌로 옮긴다 (다른 증권사로 이관한 경우 등). 판 로트도 옮길 수 있고 `sequence`는 그대로다. 훅은 `useUpdatePurchaseAccount` (`PATCH /balance/purchases/account`).
- 이미 있는 계좌만 고를 수 있고, 새 계좌는 "계좌 관리"로 가는 링크로 만들게 한다.
