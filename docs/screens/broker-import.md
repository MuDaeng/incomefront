# 일괄등록 (`TossImportPage`, `/toss-import`): 토스·한국투자·키움

백엔드 문서는 저장소 밖에 있다: `../../../income/docs/api/broker-import.md` (계좌를 다시 만드는 방식, 매수·매도 처리, 주식 빌려주기 정산, 거래일 계산, 건너뛴 항목의 사유), `../../../income/docs/api/accounts.md` (계좌 해석). 여기에는 화면 동작과, 화면이 기대는 서버 값만 적는다.

## 진입과 공통

- 사이드 메뉴의 "매수 등록" 아래 "일괄등록" 버튼이 `/toss-import`로 간다.
- 맨 위 증권사 선택이 토스증권(이 페이지의 흐름), 한국투자증권, 키움증권을 고른다. 한국투자·키움은 `BrokerImportFlow`(`src/components/BrokerImportFlow.tsx`)가 그린다. 증권사를 바꾸면 흐름이 다시 마운트된다.
- 입력은 파일 또는 붙여 넣은 JSON이다. 미리보기는 클라이언트에서만 계산하고(서버 호출 없음), 등록하려면 확인 체크박스가 필요하다.
- 한 번의 요청은 계좌 하나를 통째로 다시 만든다 (그 계좌의 로트를 지우고 다시 등록). 확인 단계에 경고(기존 기록을 지우고 다시 등록, 매도할 수량이 모자라면 아무것도 바뀌지 않음)를 보이고 확인 체크박스를 요구한다.

## 토스 (`useBulkRegisterToss`, `POST /balance/toss`)

- 요청: `{ accountId?, transactionList, confirmedTransfersOut? }`. 응답은 `{ accountId, deletedCount, boughtCount, soldCount, skipped, lentTransfers }`다. 건너뛴 사유는 서버 문서 참고. 화면은 `skipped`와 `lentTransfers`를 목록으로 보인다.
- 파싱은 서버가 읽는 13개 필드만 남긴다. 헬퍼는 `src/lib/tossImport.ts` (`parseTossImport`, `tossTransferKeyId`, `mergeTransferKeys`).
- 미리보기의 거래일 `tossTradeDate`는 주말만 건너뛰며 센다 (휴장일 목록 API가 없다). 서버가 거래일 데이터가 없을 때 쓰는 주말 기준과 같아야 한다. 휴일이 끼면 서버 날짜가 더 이를 수 있다고 페이지에 안내한다.
- 입력 단계에 토스 계좌 선택이 있다. 선택하지 않으면 "첫 토스증권 계좌", 계좌가 없으면 "새 일반 계좌"로 표시한다.
- **주식 빌려주기**: 결과 단계가 `lentTransfers`를 체크박스 목록으로 보인다. "선택한 출고 n건을 매도로 다시 등록"을 누르면 같은 거래 목록을 응답의 `accountId`와 누적된 `confirmedTransfersOut`과 함께 다시 보낸다. 키는 받은 그대로 되돌려 보내야 한다 (`tossTransferKeyId`/`mergeTransferKeys`).

### 토스 계좌가 여러 개일 때

- trgetter(`GET /tr/toss`, 커밋 2ee7eea 이후)는 토스 계좌마다 `[{ accountSeq, transactionList }, …]`를 준다. `parseTossImport`가 이를 그룹으로 나눈다 (거래가 있는 계좌마다 하나). 거래 배열만 있는 형식은 `accountSeq: null`인 그룹 하나다.
- 이 형식이면 입력 단계의 계좌 선택 대신 표를 보인다.
  - 토스 계좌마다 체크박스(거래 0건은 비활성)와 필수 대상 열: 이미 있는 TOSS 계좌 하나 또는 "새 일반 계좌 만들기".
  - 같은 기존 계좌를 두 번 고를 수 없다 (나중 재구축이 앞의 것을 덮어쓰므로). 토스 `accountSeq`는 우리 계좌 id가 아니다.
- 미리보기와 결과는 그룹마다 `Tabs`로 나눈다.
- 등록은 그룹 순서대로 `POST /balance/toss`를 그룹마다 한 번씩 부른다. "새 일반 계좌"면 먼저 `POST /accounts`로 TOSS `NORMAL` 계좌를 만들고, 재시도에서 또 만들지 않도록 기억한다.
- 서버는 요청 단위로만 롤백하므로 실패하면 거기서 멈추고, 끝낸 그룹은 적용된 채로 남는다. "남은 계좌 다시 시도"가 처음 끝나지 않은 그룹부터 이어 간다.

## 한국투자·키움 (`BrokerImportFlow`)

- 훅: `useBulkRegisterKis`(`POST /balance/kis`), `useBulkRegisterKiwoom`(`POST /balance/kiwoom`). 응답은 `{ accountId, deletedCount, boughtCount, soldCount, skipped }`이고 `skipped` 항목의 모양과 사유(매매 구분 없음 / 종목을 찾을 수 없음 / 수량 또는 단가 없음)는 서버 문서와 같다.
- 입력은 trgetter의 `GET /tr/kis`·`/tr/kiwoom` 응답 `[{ accountNo, transactionList }, …]`(키움은 항상 하나), 단일 `{ accountNo?, transactionList }`, 또는 거래 배열이다.
- 계좌가 둘 이상이면 토스와 같은 계좌별 대상 표를 보인다 (위치 기준 키, "계좌 {accountNo}" 라벨). 계좌마다 순서대로 한 번씩 보내고 "남은 계좌 다시 시도"를 쓴다. 하나면 `AccountSelect` 하나를 보인다.
- 파싱·검증(서버 Zod 스키마를 따르고 서버가 읽는 필드만 남김)과 미리보기 행·건너뛴 항목 helper는 `src/lib/brokerImport.ts`.
- 날짜와 종목 매칭 규칙(한국투자는 주문일과 심볼+통화(+거래소), 키움은 체결일 우선과 ISIN)은 서버 문서에 있다. 화면의 미리보기가 이를 따른다.
