import type { AccountType } from '../lib/account';
import type { SecurityCompany } from '../lib/securityCompany';

/**
 * 백엔드(income API) 응답 타입.
 * 금액·수량·수익률은 모두 decimal 문자열 (KRW 정수, USD 소수 6자리, 수익률은 소수 2자리 %).
 */
export type Currency = 'KRW' | 'USD';

/* ---------- 알림 (웹 푸시) ---------- */
/** 백엔드 libs/common/src/notification/notification-type.enum.ts. BATCH_FAILED는 관리자에게만 온다 */
export type NotificationType = 'EX_DIVIDEND' | 'DIVIDEND_PAID' | 'DIVIDEND_CUT' | 'BATCH_FAILED';

/** PUT /notifications/consents의 응답이자 요청(agreedAt 제외) */
export interface NotificationConsent {
  type: NotificationType;
  agreed: boolean;
  /** ISO 시각. 동의하지 않았거나 철회했으면 null */
  agreedAt: string | null;
}

/** GET /notifications/settings */
export interface NotificationSettingsResponse {
  /** false면 서버가 알림을 보낼 수 없다 (기기 등록·시험 알림은 409) */
  enabled: boolean;
  /** pushManager.subscribe()의 applicationServerKey. enabled가 false면 null */
  publicKey: string | null;
  types: NotificationConsent[];
}

/** PUT /notifications/subscriptions */
export interface PushSubscriptionBody {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** POST /notifications/test. 기기 수 */
export interface NotificationTestResponse {
  sent: number;
  expired: number;
  failed: number;
}

export interface User {
  id: number;
  createdAt?: string;
  updatedAt?: string;
}

/* ---------- 종목 / 시세 ---------- */
export interface SecuritySearchItem {
  id: string;
  symbol: string;
  name: string;
  currency: Currency;
  closingPrice: string | null;
  priceDate: string | null;
}

export interface SecurityInfo {
  id: string;
  symbol: string;
  name: string;
  currency: Currency;
}

export interface DailyPrice {
  date: string;
  openingPrice: string;
  closingPrice: string;
  highestPrice: string;
  lowestPrice: string;
}

/** 주식 분할·병합 한 건: 옛 ratioFrom주가 새 ratioTo주가 된다 */
export interface StockSplit {
  /** 새 주식 수·가격으로 거래를 시작한 날 'YYYY-MM-DD' (미국은 미국 날짜) */
  effectiveDate: string;
  ratioFrom: string;
  ratioTo: string;
}

export interface DailyPriceResponse {
  security: SecurityInfo;
  from: string | null;
  /** 입력값, 생략하면 오늘 (조회는 끝까지) */
  to: string;
  /** 분할을 반영하지 않은 그날의 실제 가격 */
  prices: DailyPrice[];
  /** 오늘까지 적용된 분할 전부 (적용일 오름차순, from·to와 무관). 백엔드 배포 전에는 없다 */
  splits?: StockSplit[];
}

/** GET /dividends: 지급월별 1주당 현금배당 합계 (지급 있는 달만, 월 오름차순) */
export interface SecurityMonthlyDividend {
  /** 지급월 YYYY-MM */
  month: string;
  /** 1주당 현금배당 합계 (KRW 정수, USD 소수 6자리) */
  amount: string;
  /** amount를 오늘 주식 수 기준으로 환산한 값. 백엔드 배포 전에는 없다 */
  adjustedAmount?: string;
  /** 그 달 지급 횟수 */
  count: number;
}

export interface SecurityMonthlyDividendResponse {
  security: SecurityInfo;
  months: SecurityMonthlyDividend[];
}

/* ---------- 관리자 ---------- */
/** 배치 실행 상태. RUNNING으로 남아 있으면 실행 중이거나 프로세스가 중간에 죽은 것 */
export type BatchStatus = 'RUNNING' | 'SUCCESS' | 'FAILED';

/** GET /admin/batch-histories 항목 (startedAt 최신순) */
export interface BatchHistoryItem {
  id: number;
  /** 잡 이름 (예: us-daily-prices) */
  name: string;
  status: BatchStatus;
  /** ISO 시각 */
  startedAt: string;
  /** 실행 중이면 null */
  finishedAt: string | null;
  durationMs: number | null;
  /** 성공: 잡 결과 JSON, 실패: 에러 메시지 (최대 10,000자) */
  result: string | null;
}

/**
 * GET /admin/security-searches/price 항목 (lastSearchDate 최신순, 같으면 securityId순).
 * 국내 종목 조회 때 KIS로 하루치 시세를 보충하며 남긴 기록
 */
export interface PriceSearchItem {
  /** 키 전용 (화면에는 보여 주지 않는다) */
  securityId: string;
  /** 종목 마스터에 없으면 null. 백엔드 배포 전에는 없다 */
  symbol?: string | null;
  /** 종목 마스터에 없으면 null */
  name: string | null;
  /** 일별 시세를 마지막으로 확인한 날짜 'YYYY-MM-DD' (15:30 KST 전이면 어제, 후면 오늘) */
  lastSearchDate: string;
  /** ISO 시각 */
  createdAt: string;
  /** ISO 시각 */
  updatedAt: string;
}

/** 외부 API 종류 (백엔드 libs/common/src/client/client-type.enum.ts와 맞춘다) */
export type ClientType = 'TOSS' | 'KAKAO' | 'NAVER' | 'KIS';

/**
 * GET /admin/client-tokens 항목 (updatedAt 최신순, 같으면 clientType순). 토큰 값은 내려오지 않는다.
 * updatedAt은 토큰을 새로 발급해 저장할 때만 바뀐다 (저장된 토큰을 재사용하는 호출은 바꾸지 않음)
 */
/**
 * GET /admin/tax-free-dividends 항목 (securityId, from 순). 배당 기준일(noticeDate)이 [from, to]인 그 종목 배당은 모든 계좌에서 세금 0.
 * KRW 종목만 지정할 수 있다
 */
export interface TaxFreeDividendItem {
  /** 키 전용 (화면에는 보여 주지 않는다) */
  securityId: string;
  /** 종목 마스터에 없으면 null */
  name: string | null;
  /** 비과세 시작 배당 기준일 'YYYY-MM-DD' (포함) */
  from: string;
  /** 비과세 마지막 배당 기준일 'YYYY-MM-DD' (포함). null이면 끝 없음 */
  to: string | null;
  memo: string | null;
  /** ISO 시각 */
  createdAt: string;
  /** ISO 시각 */
  updatedAt: string;
}

/**
 * GET /admin/high-dividend-companies 항목 (지급 연도 최신순, 같으면 종목 id순).
 * 등록한 종목이 그 해에 지급한 배당은 세금 적립의 고배당기업 분리과세 비교 대상이다
 */
export interface HighDividendCompanyItem {
  /** 키 전용 (화면에는 보여 주지 않는다) */
  securityId: string;
  /** 종목 마스터에 없으면 null */
  name: string | null;
  symbol: string | null;
  /** 배당 지급 연도 (2026~2029) */
  year: number;
  memo: string | null;
  /** ISO 시각 */
  createdAt: string;
  /** ISO 시각 */
  updatedAt: string;
}

/** POST /admin/high-dividend-companies 본문. 국내 개별주식만, 같은 종목·연도가 있으면 메모를 덮어쓴다(생략하면 비운다) */
export interface RegisterHighDividendCompanyRequest {
  securityId: string;
  year: number;
  memo?: string;
}

/** DELETE /admin/high-dividend-companies 쿼리 */
export interface HighDividendCompanyKey {
  securityId: string;
  year: number;
}

/** POST /admin/tax-free-dividends 본문. 같은 종목·시작일이 있으면 to·memo를 덮어쓴다 (생략 = null) */
export interface RegisterTaxFreeDividendRequest {
  securityId: string;
  from: string;
  to?: string;
  /** 255자 이하 */
  memo?: string;
}

/** DELETE /admin/tax-free-dividends 쿼리 */
export interface TaxFreeDividendKey {
  securityId: string;
  from: string;
}

export interface ClientTokenItem {
  clientType: ClientType;
  /** ISO 시각 */
  updatedAt: string;
}

/** 요청 기록 상태 묶음: '2'는 2xx, '3'은 3xx, '4'는 4xx, '5'는 5xx */
export type RequestLogStatusGroup = '2' | '3' | '4' | '5';

/**
 * GET /admin/request-logs 항목 (id 내림차순 = 최신순). 다음 쪽은 마지막 id를 beforeId로 보낸다.
 * `/auth`로 시작하는 url은 쿼리가 제거돼 있다. nginx에서 끝난 요청(301·502 등)과 OPTIONS는 기록되지 않는다
 */
export interface RequestLogItem {
  id: number;
  /** ISO 시각 */
  requestedAt: string;
  ip: string | null;
  /** 로그인하지 않은 요청이면 null */
  userId: number | null;
  method: string;
  url: string;
  /** HTTP 상태코드 */
  status: number;
  durationMs: number;
  userAgent: string | null;
}

/** 분할 출처. KIS·MASSIVE는 자동 수집, MANUAL은 관리자 등록 */
export type StockSplitSource = 'KIS' | 'MASSIVE' | 'MANUAL';

/** GET /admin/stock-splits 항목 (적용일 최신순, 같으면 securityId순) */
export interface StockSplitItem extends StockSplit {
  /** 키 전용 (화면에는 보여 주지 않는다) */
  securityId: string;
  /** 종목 마스터에 없으면 null */
  name: string | null;
  /** 종목 마스터에 없으면 null. 백엔드 배포 전에는 없다 */
  symbol?: string | null;
  source: StockSplitSource;
  /** ISO 시각 */
  createdAt: string;
  /** ISO 시각 */
  updatedAt: string;
}

/** DELETE /admin/stock-splits 쿼리 (MANUAL만 삭제할 수 있고 자동 수집분은 400) */
export interface StockSplitKey {
  securityId: string;
  effectiveDate: string;
}

/** POST /admin/stock-splits 본문. 비율은 0보다 큰 소수 6자리 이하. 같은 종목·적용일은 덮어쓴다 */
export interface RegisterStockSplitRequest extends StockSplit {
  securityId: string;
}

/* ---------- 계좌 ---------- */
/** GET /accounts 항목. id는 사용자별 순번 */
export interface Account {
  id: number;
  securityCompany: SecurityCompany;
  accountType: AccountType;
}

export interface AccountListResponse {
  /** id 순 */
  accounts: Account[];
}

/** POST /accounts 본문. accountType을 생략하면 일반(NORMAL) */
export interface CreateAccountRequest {
  securityCompany: SecurityCompany;
  accountType?: AccountType;
}

/* ---------- 통합잔고 ---------- */
/** 계좌 하나의 보유 수량 (미매도 매수분 합). 수량 있는 계좌만, 계좌 id 순 */
export interface AccountAmount {
  accountId: number;
  securityCompany: SecurityCompany;
  accountType: AccountType;
  amount: string;
}

export interface BalanceItem {
  securityId: string;
  /** 종목 심볼 (티커/종목코드) */
  symbol: string;
  name: string;
  currency: Currency;
  /** 총 보유 수량 (계좌별 수량의 합) */
  amount: string;
  /** 계좌별 보유 수량 (accountId 필터를 주면 그 계좌만) */
  accountAmounts: AccountAmount[];
  currentPrice: string;
  krwAveragePrice: string;
  usdAveragePrice: string | null;
  krwPurchaseAmount: string;
  usdPurchaseAmount: string | null;
  krwEvaluationAmount: string;
  usdEvaluationAmount: string | null;
  returnRate: string;
}

export interface BalanceSummary {
  purchaseAmount: string;
  evaluationAmount: string;
  returnRate: string;
}

export interface UsdBalanceSummary {
  usdPurchaseAmount: string;
  usdEvaluationAmount: string;
  krwPurchaseAmount: string;
  krwEvaluationAmount: string;
  returnRate: string;
}

export interface IntegratedBalanceResponse {
  items: BalanceItem[];
  krwTotal: BalanceSummary;
  usdTotal: UsdBalanceSummary;
  total: BalanceSummary;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
}

/* ---------- 매수 / 매도 ---------- */
/** 매도 종류: TRADE 매매, TRANSFER_OUT 출고(매매손익 없음) */
export type SaleKind = 'TRADE' | 'TRANSFER_OUT';

export interface PurchaseHistoryItem {
  purchaseDate: string;
  sequence: number;
  /** 매수한 계좌 */
  accountId: number;
  /** 계좌의 증권사 */
  securityCompany: SecurityCompany;
  accountType: AccountType;
  /** 저장된 수량·단가 (basisDate의 주식 수 기준, 분할 미반영) */
  amount: string;
  price: string;
  /** 원금 (종목 통화). 있으면 amount × price 대신 쓴다. 백엔드 배포 전에는 없다 */
  purchaseAmount?: string;
  /** amount·price가 기준으로 하는 날짜 (보통 매수일, 분할 뒤에 판 행은 매도일). 백엔드 배포 전에는 아래 세 필드가 없다 */
  basisDate?: string;
  /** 분할을 반영한 수량. 보유 행은 오늘 기준(오늘 팔 수 있는 수량), 매도 행은 매도일 기준 */
  adjustedAmount?: string;
  /** 분할을 반영한 매수 단가 (표시용, 원금 계산에 쓰지 않는다) */
  adjustedPrice?: string;
  saleDate: string | null;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
  /*
   * 아래 매도 필드는 백엔드 배포 전에는 없다. 보유 행은 salePriceEstimated만 false이고 나머지는 null,
   * 출고 행은 saleKind만 있다
   */
  saleKind?: SaleKind | null;
  /** 매도일 기준 1주당 매도가 (종목 통화): 저장값, 없으면 매도일 종가로 추정. 종가도 없으면 null */
  salePrice?: string | null;
  /** salePrice가 추정값이면 true */
  salePriceEstimated?: boolean;
  /** 매도 환율: 저장값, 없으면 매도일 환율 (KRW 종목은 null) */
  saleExchangeRate?: string | null;
  /** 매도일 환율로 채웠을 때 그 환율의 날짜 (저장값이면 null) */
  saleExchangeRateDate?: string | null;
  /** 매매손익 (종목 통화) */
  realizedProfit?: string | null;
  /** 매매손익 (원화, 환차익 포함) */
  realizedKrwProfit?: string | null;
  /** 매매손익률(%) = realizedProfit / 원금 */
  realizedReturnRate?: string | null;
}

export interface PurchaseHistoryResponse {
  security: SecurityInfo;
  /** 총 보유 수량 (미매도 매수분 합, accountId 필터 적용) */
  amount: string;
  /** 계좌별 보유 수량 (미매도분, 수량 있는 계좌만, 계좌 id 순) */
  accountAmounts: AccountAmount[];
  items: PurchaseHistoryItem[];
}

export interface RegisterBalanceRequest {
  securityId: string;
  /** 매수한 증권사 (필수) */
  securityCompany: SecurityCompany;
  /** 매수한 내 계좌. 생략하면 그 증권사의 첫 계좌, 없으면 일반 계좌를 새로 만든다 */
  accountId?: number;
  purchaseDate: string;
  amount: string;
  price: string;
  saleDate?: string | null;
  /** 구매 환율(1 USD당 원화). KRW 종목은 무시, USD에서 생략하면 매수일(이전 최근) USD 종가 환율 */
  exchangeRate?: string | null;
}

export interface SellBalanceRequest {
  securityId: string;
  purchaseDate: string;
  sequence: number;
  /** 매도일 기준 주식 수 */
  amount: string;
  saleDate: string;
  /** 매도일 기준 1주당 매도가 (종목 통화). 생략하면 매도일 종가로 추정 */
  salePrice?: string | null;
  /** 매도 환율 (USD 종목만). 생략하면 매도일 환율 */
  saleExchangeRate?: string | null;
}

/** 계좌별 일괄매도 (POST /balance/sale/bulk 본문). 그 계좌의 미매도 매수분 중 saleDate 이전(당일 포함) 매수분을 최근 순(LIFO)으로 amount만큼 매도 */
export interface BulkSellBalanceRequest {
  securityId: string;
  securityCompany: SecurityCompany;
  /** 생략하면 그 증권사의 첫 계좌 */
  accountId?: number;
  /** 매도일 기준 주식 수 */
  amount: string;
  saleDate: string;
  /** SellBalanceRequest와 같다. 매도하는 모든 매수분에 적용 */
  salePrice?: string | null;
  saleExchangeRate?: string | null;
}

/** 매도 행 하나의 매도가·매도 환율 수정 (PATCH /balance/purchases/sale 본문). 미매도·출고 행은 400 */
export interface UpdateSaleRequest {
  securityId: string;
  purchaseDate: string;
  sequence: number;
  /** null이면 지워서 다시 매도일 종가로 추정 */
  salePrice: string | null;
  /** 생략하면 그대로, null이면 지워서 매도일 환율 (KRW 종목은 무시) */
  saleExchangeRate?: string | null;
}

/**
 * Toss 거래내역 한 건 (POST /balance/toss). 금액·수량은 `currency` 통화의 부호 없는 decimal 문자열.
 * enum 필드는 Toss가 값을 늘릴 수 있어 백엔드가 모르는 문자열도 받으므로 string
 */
export interface TossTransaction {
  /** BUY · SELL · SECURITIES_TRANSFER_IN · SECURITIES_TRANSFER_OUT · DEPOSIT · DIVIDEND … */
  transactionType: string;
  /** KR | US */
  marketCountry: string;
  /** KRW | USD */
  currency: string;
  symbol: string | null;
  /** STOCK | BOND | OPTION */
  assetClass: string | null;
  isinCode: string | null;
  quantity: string | null;
  filledPrice: string | null;
  exchangeRate: string | null;
  /** KST 결제일 'YYYY-MM-DD' */
  settlementDate: string;
  settled: boolean;
  /** ISO 8601. 미결제는 null */
  transactionTime: string | null;
  isCancellation: boolean;
}

/** 출고 한 건의 키 (거래 id가 없어 ISIN·결제일·수량·순번으로 구분). 서버가 준 값을 그대로 돌려보낸다 */
export interface TossTransferKey {
  isinCode: string;
  settlementDate: string;
  quantity: string;
  /** 같은 (ISIN, 결제일, 수량) 출고 안에서의 순번 (0부터, 처리일시 순) */
  index: number;
}

export interface BulkRegisterTossRequest {
  /** 등록할 내 Toss 계좌. 생략하면 첫 Toss 계좌, 없으면 일반 계좌를 새로 만든다 */
  accountId?: number;
  transactionList: TossTransaction[];
  /** 매도로 처리할 출고(실제로 나간 주식). 출고는 기본으로 주식 빌려주기로 보고 매도하지 않는다 */
  confirmedTransfersOut?: TossTransferKey[];
}

export interface TossSkippedTransaction {
  transactionType: string;
  isinCode: string | null;
  reason: string;
}

/** 아직 반환되지 않은 빌려주기 출고 (대여 중으로 보고 매도하지 않은 출고) */
export interface TossLentTransfer {
  key: TossTransferKey;
  /** 아직 반환되지 않은 수량 (부분 반환이면 출고 수량보다 적다) */
  remainingQuantity: string;
}

/** POST /balance/toss 결과 */
export interface BulkRegisterTossResponse {
  /** 등록한 계좌 id */
  accountId: number;
  /** 삭제한 그 계좌의 기존 매수분(매도분 포함) 행 수 */
  deletedCount: number;
  /** 등록한 BUY·SECURITIES_TRANSFER_IN 거래 수 (빌려주기 반환으로 전량 상쇄된 입고 제외) */
  boughtCount: number;
  /** 매도 처리한 SELL·실제 출고(confirmedTransfersOut) 거래 수 */
  soldCount: number;
  skipped: TossSkippedTransaction[];
  /** 대여 중으로 보고 무시한 출고 */
  lentTransfers: TossLentTransfer[];
}

/** 한국투자증권 주문체결 한 건 (trgetter `GET /tr/kis`의 transactionList 원소 중 백엔드가 읽는 필드) */
export interface KisOrderExecution {
  /** DOMESTIC·OVERSEAS (모르는 값도 올 수 있음) */
  market: string;
  /** 주문일 YYYY-MM-DD (해외는 현지 날짜). 매수일·매도일로 쓴다 */
  orderDate: string;
  orderNo?: string | null;
  /** BUY·SELL (그 외는 서버가 건너뜀) */
  side: string;
  /** 국내 6자리 / 해외 티커 (클래스주는 'BRK/B') */
  symbol: string;
  /** 거래소 (KRX·NXT, NASD·NYSE·AMEX 등) */
  exchange?: string | null;
  /** KRW·USD */
  currency: string;
  executedQuantity: string | null;
  /** 체결 평균가 */
  executedPrice: string | null;
}

/** POST /balance/kis 본문 (계좌 하나) */
export interface BulkRegisterKisRequest {
  /** 등록할 내 한국투자증권 계좌. 생략하면 첫 한국투자증권 계좌, 없으면 일반 계좌를 새로 만든다 */
  accountId?: number;
  /** trgetter 응답의 계좌번호 (서버는 저장하지 않음) */
  accountNo?: string;
  transactionList: KisOrderExecution[];
}

export interface KisSkippedTransaction {
  side: string;
  symbol: string;
  orderDate: string;
  orderNo: string | null;
  reason: string;
}

/** 키움증권 매매 거래 한 건 (trgetter `GET /tr/kiwoom`의 transactionList 원소 중 백엔드가 읽는 필드) */
export interface KiwoomTransaction {
  /** DOMESTIC·US */
  market: string;
  /** 키움 원장 거래일자 YYYY-MM-DD (국내는 결제일) */
  tradeDate: string;
  /** 체결일 YYYY-MM-DD (국내만). 있으면 tradeDate 대신 매수일·매도일로 쓴다 */
  executionDate?: string | null;
  tradeNo?: string | null;
  /** BUY·SELL, 그 외는 키움 적요명 그대로 */
  side?: string | null;
  symbol?: string | null;
  /** 종목은 ISIN으로 찾는다 */
  isinCode?: string | null;
  quantity?: string | null;
  price?: string | null;
}

/** POST /balance/kiwoom 본문 (계좌 하나) */
export interface BulkRegisterKiwoomRequest {
  /** 등록할 내 키움증권 계좌. 생략하면 첫 키움증권 계좌, 없으면 일반 계좌를 새로 만든다 */
  accountId?: number;
  accountNo?: string;
  transactionList: KiwoomTransaction[];
}

export interface KiwoomSkippedTransaction {
  side: string | null;
  symbol: string | null;
  isinCode: string | null;
  /** 서버가 쓴 날짜 (체결일, 없으면 거래일자) */
  tradeDate: string;
  tradeNo: string | null;
  reason: string;
}

/** POST /balance/kis·/balance/kiwoom 결과 */
export interface BulkRegisterTradesResponse<S> {
  accountId: number;
  deletedCount: number;
  boughtCount: number;
  soldCount: number;
  skipped: S[];
}

export type BulkRegisterKisResponse = BulkRegisterTradesResponse<KisSkippedTransaction>;
export type BulkRegisterKiwoomResponse = BulkRegisterTradesResponse<KiwoomSkippedTransaction>;

/** 매수분 하나를 내 다른 계좌로 이동 (PATCH /balance/purchases/account 본문) */
export interface UpdatePurchaseAccountRequest {
  securityId: string;
  purchaseDate: string;
  sequence: number;
  accountId: number;
}

/** 잘못 등록한 매수분 하나 삭제 (DELETE /balance/purchases 쿼리) */
export interface DeletePurchaseRequest {
  securityId: string;
  purchaseDate: string;
  sequence: number;
}

/** 매수분 하나의 구매 환율 수정 (PATCH /balance/purchases 본문). null이면 저장 환율 삭제 */
export interface UpdateExchangeRateRequest {
  securityId: string;
  purchaseDate: string;
  sequence: number;
  exchangeRate: string | null;
}

/** 매매손익 (기간 수익률·월별 추이 공통). 백엔드 배포 전에는 없다 */
export interface RealizedFields {
  /** 매매손익 (원화). 수익금·실제 원금·수익률에 이미 반영돼 있다 */
  realizedProfit?: string;
  /** 매도가를 매도일 종가로 추정한 매도 행 수 */
  estimatedSaleCount?: number;
  /** 매도가나 환율을 몰라 매매손익에서 뺀 매도 행 수 */
  missingSaleCount?: number;
}

/* ---------- 월별 추이 (GET /balance/monthly) — 금액은 모두 원화 정수 decimal 문자열 ---------- */
export interface MonthlyBalanceTotal extends RealizedFields {
  /** 원금 */
  purchaseAmount: string;
  /** 평가금액 (기준일 종가 × 수량, USD는 기준일 환율) */
  evaluationAmount: string;
  /** 누적배당금: 처음부터 기준일까지 지급된 배당금 합계 (from 이전 포함) */
  dividendAmount: string;
  /** 세후 누적배당금. 재투자하는 돈이므로 실제 원금은 항상 이 값으로 계산 */
  afterTaxDividendAmount: string;
  /** 실제 원금 = 원금 − 누적 매매손익 − 세후 누적배당금 (판 돈과 세후 배당을 전액 재투자해 원금에 들어 있다고 봄) */
  principalAmount: string;
  /** 실제 수익금 = (평가금액 − 원금) + 누적 매매손익 + 누적배당금(세전) */
  profit: string;
  /** 실제 수익률(%) = 실제 수익금 / 실제 원금. 다 판 종목이거나 실제 원금이 0 이하면 null */
  returnRate: string | null;
}

export interface MonthlyBalanceItem extends MonthlyBalanceTotal {
  securityId: string;
  name: string;
  currency: Currency;
  /** 기준일 보유 수량 (매도 후 배당만 남은 종목은 0) */
  quantity: string;
}

export interface MonthlyBalanceMonth {
  /** 'YYYY-MM' */
  month: string;
  /** 평가 기준일 'YYYY-MM-DD' (월말, 이번 달이면 오늘) */
  date: string;
  total: MonthlyBalanceTotal;
  /** 기준일 보유 종목 ∪ 누적배당금이 있는 종목, 종목 코드 순 */
  items: MonthlyBalanceItem[];
}

export interface MonthlyBalanceResponse {
  from: string;
  to: string;
  /** 오래된 달부터 */
  months: MonthlyBalanceMonth[];
}

/* ---------- 배당 ---------- */
export interface DividendItem {
  securityId: string;
  name: string;
  currency: Currency;
  /** 배당 기준일 */
  noticeDate: string;
  /** 배당락일. 전날까지 매수, 이 날 이후(당일 포함) 매도한 수량으로 계산. 예전에 저장된 배당은 null(기준일 보유로 계산) */
  exDividendDate?: string | null;
  paymentDate: string;
  perShareAmount: string;
  quantity: string;
  amount: string;
  usdAmount: string | null;
  krwAmount: string | null;
  /** 세금 (종목 통화). 일반 계좌 매수분에만 KRW 15.4%·USD 15%, ISA·IRP·연금저축은 0. 비과세 배당(taxFree)은 0 */
  taxAmount: string;
  /** 배당 기준일이 관리자가 감액배당(비과세)으로 지정한 기간에 들어가면 true (세금 0, 세후 = 세전) */
  taxFree: boolean;
  /** 세후 배당금 (종목 통화) = amount − taxAmount */
  afterTaxAmount: string;
  /** 세후 달러 배당금 (KRW 종목은 null) */
  afterTaxUsdAmount: string | null;
  /** 세후 원화 배당금 (USD는 지급일 환율 환산, 환율이 없으면 null) */
  afterTaxKrwAmount: string | null;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
}

export interface DividendSummary {
  krwAmount: string;
  usdAmount: string;
  usdKrwAmount: string;
  totalKrwAmount: string;
  afterTaxKrwAmount: string;
  afterTaxUsdAmount: string;
  afterTaxUsdKrwAmount: string;
  afterTaxTotalKrwAmount: string;
}

export interface MonthlyDividend {
  month: string;
  summary: DividendSummary;
  items: DividendItem[];
}

/**
 * 배당 성장률 계산 방식. TOTAL: 12개월 합끼리, PER_PAYMENT: 회당 평균끼리
 * (KRW 종목의 첫 현금배당이 직전 12개월 안이고 직전 지급 횟수가 최근보다 적은 경우 = 상장 1년 남짓)
 */
export type GrowthBasis = 'TOTAL' | 'PER_PAYMENT';

/** GET /balance/dividend-metrics 종목별 배당 지표 (세전). 비율은 % 소수 2자리 */
export interface DividendMetricsItem {
  securityId: string;
  symbol: string;
  name: string;
  currency: Currency;
  /** 현재 보유 수량 */
  quantity: string;
  /** 최근 12개월 지급된 주당 현금배당 합 (종목 통화) */
  trailingPerShare: string;
  /** 최근 12개월 지급 횟수 */
  paymentCount: number;
  /** 그 직전 12개월 주당 배당 합 (종목 통화) */
  previousPerShare: string;
  /** 직전 12개월 지급 횟수 */
  previousPaymentCount: number;
  /** 배당 성장률(%) = 최근 12개월 ÷ 직전 12개월 − 1 (growthBasis가 PER_PAYMENT면 회당 평균끼리). 직전 배당이 없으면 null */
  growthRate: string | null;
  /** 성장률 계산 방식 */
  growthBasis: GrowthBasis;
  /** 예상 연배당 (종목 통화) = 최근 12개월 주당 배당 × 현재 수량 */
  annualDividend: string;
  /** 예상 연배당 (원화, USD는 최신 환율) */
  krwAnnualDividend: string;
  /** 현재 보유분 원금 (원화) */
  krwPurchaseAmount: string;
  closingPrice: string | null;
  priceDate: string | null;
  krwEvaluationAmount: string | null;
  /** 매입가 대비 배당률(%) */
  yieldOnCost: string | null;
  /** 현재 배당률(%) = 최근 12개월 주당 배당 ÷ 최신 종가 */
  currentYield: string | null;
}

export interface DividendMetricsTotal {
  krwAnnualDividend: string;
  krwPurchaseAmount: string;
  krwEvaluationAmount: string;
  yieldOnCost: string | null;
  currentYield: string | null;
}

export interface DividendMetricsResponse {
  /** 기준일 (한국 시간 오늘) */
  date: string;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
  /** 현재 보유 종목, 종목 코드 순 */
  items: DividendMetricsItem[];
  total: DividendMetricsTotal;
}

/** 지급 예정 배당 (지급일이 오늘(한국 시간) 이후, 기간 안). total·months에는 들어가지 않는다 */
export interface ScheduledDividends {
  total: DividendSummary;
  /** 지급일·종목 순 */
  items: DividendItem[];
}

/** PAID: 이번 달에 오늘까지 받은 배당, CONFIRMED: 공시된 지급 예정, ESTIMATED: 지난 지급 기록으로 추정 */
export type DividendForecastType = 'PAID' | 'CONFIRMED' | 'ESTIMATED';

/** UNKNOWN_CYCLE: 지급 기록이 1번뿐, PAYMENT_STOPPED: 주기의 2배 넘게 지급이 없음 */
export type DividendForecastExcludedReason = 'UNKNOWN_CYCLE' | 'PAYMENT_STOPPED';

export interface DividendForecastItem {
  securityId: string;
  symbol: string;
  name: string;
  currency: Currency;
  type: DividendForecastType;
  /** 지급일 (추정이면 예상일) */
  paymentDate: string;
  /** 추정이거나 원천에 없으면 null */
  exDividendDate: string | null;
  /** 주당 배당금 (종목 통화, 세전) */
  dividendPerShare: string;
  quantity: string;
  krwAmount: string;
  afterTaxKrwAmount: string;
}

/** 원화 합계. 상태별 합계는 세전만 있다 */
export interface DividendForecastSummary {
  paidKrwAmount: string;
  confirmedKrwAmount: string;
  estimatedKrwAmount: string;
  krwAmount: string;
  afterTaxKrwAmount: string;
}

export interface DividendForecastMonth extends DividendForecastSummary {
  /** 'YYYY-MM' */
  month: string;
  items: DividendForecastItem[];
}

export interface DividendForecastExcludedSecurity {
  securityId: string;
  symbol: string;
  name: string;
  reason: DividendForecastExcludedReason;
}

/** GET /balance/dividend-forecast. 이번 달부터 달력으로 12개월 */
export interface DividendForecastResponse {
  /** 'YYYY-MM' */
  from: string;
  to: string;
  fromDate: string;
  toDate: string;
  /** 항상 12개 */
  months: DividendForecastMonth[];
  total: DividendForecastSummary;
  /** 세후 합계 ÷ 12 */
  afterTaxMonthlyAverage: string;
  excludedSecurities: DividendForecastExcludedSecurity[];
}

/** GET·PUT /dividend-goal. 월 세후 배당 목표(원), 없으면 null */
export interface DividendGoal {
  monthlyAmount: string | null;
}

export interface DividendHistoryResponse {
  from: string | null;
  /** 입력값, 생략하면 오늘 (조회는 끝까지라 scheduled는 이 날짜 이후) */
  to: string;
  /** 기간 총배당금 (지급일이 오늘 이하인 지급분만) */
  total: DividendSummary;
  /** 월별 배당 내역 (월 오름차순, 지급분만) */
  months: MonthlyDividend[];
  scheduled: ScheduledDividends;
}

/* ---------- 기간 수익률 ---------- */
export interface EvaluationItem {
  securityId: string;
  name: string;
  currency: Currency;
  quantity: string;
  /** 기준금액에 쓴 시작일 전날(이전 최근) 종가, 종목 통화 (시작일 전 매수분이 없거나 원금으로 대신했으면 null) */
  startClosingPrice: string | null;
  startPriceDate: string | null;
  /** 종료일(이전 최근) 종가. 국내 종목은 15:30 전이면 전날 종가 */
  closingPrice: string | null;
  priceDate: string | null;
  usdPurchaseAmount: string | null;
  /** 외화 기준금액 (KRW 종목은 null) */
  usdBaseAmount: string | null;
  usdEvaluationAmount: string | null;
  krwPurchaseAmount: string;
  /** 원화 기준금액: 시작일 전 매수분은 시작일 전날 종가 × 수량(USD는 시작일 전날 환율), 시작일 당일·기간 중 매수분은 원금 */
  krwBaseAmount: string;
  /** 원화 기준금액 중 기존 보유분 (시작일 전 매수분, 시작일 전날 평가). from이 null이면 0 */
  krwHeldBaseAmount: string;
  /** 원화 기준금액 중 기간 중 매수분 (시작일 당일·이후 매수분의 원금). 기존 보유분 + 이 값 = krwBaseAmount */
  krwBoughtBaseAmount: string;
  krwEvaluationAmount: string;
  /** 평가금액 − 기준금액 */
  profit: string;
  /** 기준금액 대비 수익률(%) */
  returnRate: string;
}

export interface EvaluationSummary {
  /** 실제 원금 합계 */
  purchaseAmount: string;
  /** 기준금액 합계 (수익률의 분모) */
  baseAmount: string;
  heldBaseAmount: string;
  boughtBaseAmount: string;
  evaluationAmount: string;
  profit: string;
  returnRate: string;
}

export interface DividendSumItem {
  securityId: string;
  name: string;
  currency: Currency;
  usdAmount: string | null;
  krwAmount: string;
  /** 기간 세후 달러 배당금 (KRW 종목은 null) */
  afterTaxUsdAmount: string | null;
  /** 기간 세후 원화 배당금 (일반 계좌만 과세) */
  afterTaxKrwAmount: string;
}

export interface DividendSumSummary {
  usdAmount: string;
  krwAmount: string;
  afterTaxUsdAmount: string;
  afterTaxKrwAmount: string;
}

/** 세후 필드: 평가금액은 같고 배당만 세후 */
export interface AfterTaxReturnFields {
  afterTaxDividendAmount: string;
  /** 세후 실제 원금 = 기준금액 − 매매손익 − 세후 배당금 */
  afterTaxPrincipalAmount: string;
  /** (평가금액 − 기준금액) + 매매손익 + 세후 배당금 */
  afterTaxProfit: string;
  /** 세후 실제 원금 대비 수익률(%). 0 이하면 null */
  afterTaxReturnRate: string | null;
}

/** 기준금액 = 기존 보유분(시작일 전 매수분, 시작일 전날 평가) + 기간 중 매수분(시작일 당일·이후 매수분의 원금) */
export interface BaseSplitFields {
  /** 기존 보유분. from이 null이면 0 */
  heldBaseAmount: string;
  boughtBaseAmount: string;
}

/**
 * 원금 = 세후 배당 누계 + 실제 원금 (배당 전액 재투자 기준). 기간(from)과 무관하게 첫 매수일부터 to까지,
 * 세전/세후 표시와 무관하게 항상 세후 배당
 */
export interface CumulativeShareFields {
  /** 첫 매수일부터 to까지 받은 세후 배당금 */
  cumulativeAfterTaxDividendAmount: string;
  /** 원금 − 세후 배당 누계 */
  cumulativePrincipalAmount: string;
  /** 원금 대비 세후 배당 누계 비율(%), 원금 0이면 null */
  cumulativeDividendShare: string | null;
  /** 원금 대비 실제 원금 비율(%), 원금 0이면 null */
  cumulativePrincipalShare: string | null;
}

export interface TotalReturnItem extends AfterTaxReturnFields, CumulativeShareFields, BaseSplitFields, RealizedFields {
  securityId: string;
  name: string;
  purchaseAmount: string;
  /** 기준금액: 시작일 전 매수분은 시작일 전날 평가금액, 시작일 당일·기간 중 매수분은 원금 */
  baseAmount: string;
  evaluationAmount: string;
  dividendAmount: string;
  /** 실제 원금 = 기준금액 − 매매손익 − 세후 배당금 (세전/세후 표시와 관계없이 재투자한 세후 배당으로 계산) */
  principalAmount: string;
  /** 실제 수익금 = (평가금액 − 기준금액) + 매매손익 + 배당금(세전) */
  profit: string;
  /** 실제 원금 대비 수익률(%). 실제 원금이 0 이하면 null */
  returnRate: string | null;
}

export interface TotalReturnSummary extends AfterTaxReturnFields, CumulativeShareFields, BaseSplitFields, RealizedFields {
  purchaseAmount: string;
  baseAmount: string;
  evaluationAmount: string;
  dividendAmount: string;
  principalAmount: string;
  profit: string;
  returnRate: string | null;
}

export interface PeriodReturnResponse {
  /** 입력값, 생략하면 null (= 처음부터) */
  from: string | null;
  to: string;
  exchangeRate: string | null;
  exchangeRateDate: string | null;
  /** 시작일 전 매수한 USD 보유분의 기준금액에 쓴 환율 (시작일 전날 이전 최근, 해당 보유분 없으면 null) */
  startExchangeRate: string | null;
  startExchangeRateDate: string | null;
  evaluation: { items: EvaluationItem[]; total: EvaluationSummary };
  dividend: {
    items: DividendSumItem[];
    total: DividendSumSummary;
  };
  total: { items: TotalReturnItem[]; total: TotalReturnSummary };
}

/* ---------- 해외주식 양도소득세 추정 (GET /balance/capital-gains) — 금액은 원화 ---------- */
export interface CapitalGainsSummary {
  /** 양도가액 */
  saleAmount: string;
  /** 취득가액 (계좌별 선입선출) */
  acquisitionAmount: string;
  /** 양도차익 (손실이면 음수) */
  gain: string;
  /** 그해 결제된 매도 행 수 (추정·제외 포함) */
  saleCount: number;
  estimatedSaleCount: number;
  /** 매도가나 환율을 몰라 금액에서 뺀 매도 행 수 */
  missingSaleCount: number;
}

export interface CapitalGainsItem extends CapitalGainsSummary {
  /** 키 전용 (화면에는 보여 주지 않는다) */
  securityId: string;
  symbol: string;
  name: string;
}

export interface CapitalGainsResponse {
  year: number;
  items: CapitalGainsItem[];
  total: CapitalGainsSummary & {
    /** 기본공제 */
    deduction: string;
    /** 과세표준 */
    taxBase: string;
    /** 추정 세액 (22%) */
    estimatedTax: string;
  };
}

/* ---------- 세금 적립 (GET·PUT /tax-reserve) ---------- */

/** FREELANCER = 원천징수 프리랜서 (원천징수율은 지급 연도마다 다르다: 2026년까지 3.3%, 2027년부터 2.2%) */
export type TaxBusinessType = 'FREELANCER' | 'VAT_INVOICE';
export type TaxExpenseMode = 'RATE' | 'BOOK';
/** 건강보험 가입 유형. 백엔드 libs/common/src/tax/health-insurance-type.enum.ts와 같다 */
export type TaxHealthInsuranceType = 'REGIONAL' | 'EMPLOYEE';
export type TaxExpenseMethod = 'SIMPLE' | 'STANDARD' | 'BOOK';
export type TaxExpenseMethodReason =
  | 'NEW_BUSINESS'
  | 'PREV_REVENUE_BELOW'
  | 'PREV_REVENUE_MISSING'
  | 'PREV_REVENUE_ABOVE'
  | 'CURRENT_REVENUE_ABOVE'
  | 'BOOK';
export type MonthlyExpenseKind =
  | 'NATIONAL_PENSION'
  | 'HEALTH_INSURANCE'
  | 'LIVING'
  | 'UTILITY'
  | 'FIXED'
  | 'OTHER';

/** 금액은 원 단위 정수 문자열, 비율은 소수 문자열('0.752' = 75.2%). 조회 연도에 저장한 설정이다(연도 필드는 없고 응답 최상위 year를 쓴다) */
export interface TaxReserveSetting {
  businessType: TaxBusinessType;
  bookExpenses: string;
  yellowUmbrella: string;
  otherDeductions: string;
  pensionSavings: string;
  irpContribution: string;
  otherTaxCredits: string;
  /** 고향사랑기부금 연 기부액 */
  hometownDonation: string;
  occupation: string;
  businessStartYear: number;
  /** 기본공제 인원(본인 포함) */
  dependents: number;
  previousYearRevenue: string | null;
  previousYearTax: string | null;
  expenseMode: TaxExpenseMode;
  /** 0·50·75·100 */
  startupReductionRate: number;
  startupReductionStartYear: number | null;
  doubleEntryBookkeeping: boolean;
  electronicFiling: boolean;
  /** 무기장가산세 제외 (소규모사업자 등 가산세가 없다고 판단할 때) */
  excludeNoBookkeepingPenalty: boolean;
  /** 특수고용(노무제공자) 고용·산재보험료를 계약업체가 떼고 입금 (계약별 월 보험료는 contracts) */
  laborInsurance: boolean;
  /** 일한 다음 달에 대금을 받는다. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  paidNextMonth?: boolean;
  /** 앱에 없는 이자·배당의 연 합계(세전). 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  otherFinancialIncome?: string;
  /** null = 선택 안 함. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  healthInsuranceType?: TaxHealthInsuranceType | null;
}

/** 계약 한 건: 이 기간 동안 매달 같은 계약금(공급가액). 한 해에 금액이 다른 계약이 여러 개일 수 있다 */
export interface TaxReserveContract {
  /** 'YYYY-MM' */
  start: string;
  /** 'YYYY-MM', 종료 미정이면 null */
  end: string | null;
  monthlyAmount: string;
  /** 본인 부담 고용보험료(월). 옵션이 꺼져 있어도 저장한 값이 그대로 온다 */
  employmentInsurance: string;
  /** 본인 부담 산재보험료(월). 옵션이 꺼져 있어도 저장한 값이 그대로 온다 */
  industrialAccidentInsurance: string;
}

export interface TaxReserveExpenseItem {
  name: string;
  kind: MonthlyExpenseKind;
  monthlyAmount: string;
  sortOrder: number;
}

export interface TaxReserveExpenseByKind {
  kind: MonthlyExpenseKind;
  amount: string;
}

/** 조회 연도 안의 계약 구간 하나의 월 현금흐름 */
export interface TaxReservePeriod {
  /** 'YYYY-MM' */
  start: string;
  /** 'YYYY-MM', 연도 안으로 자른 값 */
  end: string;
  months: number;
  monthlyAmount: string;
  /** 월 입금액 (월 계약금에서 계약업체가 뗀 고용·산재보험료를 뺀 값) */
  monthlyDeposit: string;
  monthlyReserve: string;
  monthlyVat: string;
  /** 그 구간의 고용+산재 월 보험료. 옵션이 꺼져 있으면 '0' */
  monthlyLaborInsurance: string;
  /** 월 남는 돈(투자 가능액), 음수 가능 */
  monthlyRemaining: string;
}

export interface TaxReserveResult {
  /** 계산에 쓴 세법 표의 연도. 조회 연도와 다르면 가장 가까운 연도 규칙을 쓴 것. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  taxRuleYear?: number;
  /** 계산에 쓴 업종 경비율 고시의 귀속연도 (장부여도 온다). 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  expenseRateYear?: number;
  /** 그해 계약 개월 수 합 (1~12) */
  months: number;
  /** Σ(월 계약금 × 개월) */
  revenue: string;
  industryCode: string;
  expenseMethod: TaxExpenseMethod;
  expenseMethodReason: TaxExpenseMethodReason;
  simpleRate: string;
  /** 업종 기준경비율 (고시 값) */
  standardRate: string;
  /** 계산에 쓴 기준경비율. 복식부기의무자는 standardRate의 절반, STANDARD가 아니면 null. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  appliedStandardRate?: string | null;
  excessRate: string | null;
  /** STANDARD일 때만 '2.8' | '3.4' */
  multiplier: string | null;
  simpleThreshold: string;
  bookkeepingThreshold: string;
  necessaryExpenses: string;
  /** 고용·산재보험료 연 합계 = Σ(구간 월 보험료 × 개월 수). 옵션이 꺼져 있으면 '0'. 장부(BOOK)면 necessaryExpenses에 포함되고, 경비율이면 세금에 영향이 없다 */
  laborInsuranceYear: string;
  incomeAmount: string;
  pensionYear: string;
  healthYear: string;
  basicDeduction: string;
  pensionDeduction: string;
  yellowUmbrellaLimit: string;
  yellowUmbrellaDeduction: string;
  otherDeductions: string;
  totalDeductions: string;
  taxBase: string;
  taxRate: string;
  progressiveDeduction: string;
  calculatedTax: string;
  startupReductionApplied: boolean;
  startupReduction: string;
  pensionCreditRate: string;
  pensionCredit: string;
  bookkeepingCredit: string;
  standardCredit: string;
  electronicFilingCredit: string;
  /** 고향사랑기부금의 세액공제분(소득세) */
  hometownDonationCredit: string;
  /** 고향사랑기부금 중 필요경비로 처리한 금액('0' = 없음). 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  hometownDonationExpense?: string;
  /** 12월분을 다음 해 1월에 받을 때의 실제 입금액(보험료 공제 후). 해당 없으면 null. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  decemberDeposit?: string | null;
  otherTaxCredits: string;
  /** 한도 적용 전 세액공제 합계 */
  totalTaxCredits: string;
  /** 실제 적용 = min(합계, 감면 후 세액) */
  appliedTaxCredits: string;
  noBookkeepingPenalty: string;
  determinedTax: string;
  localTax: string;
  withheldTax: string;
  withheldLocalTax: string;
  interimPrepayment: string;
  /** 음수 = 환급 예상 */
  mayPayment: string;
  mayLocalPayment: string;
  reserveTotal: string;
  /** 적립 비율 = reserveTotal / revenue (소수 문자열) */
  reserveRate: string;
  monthlyExpenses: string;
  /** 6종 모두, enum 순서 */
  expensesByKind: TaxReserveExpenseByKind[];
  /** 조회 연도 안 계약 구간별 월 현금흐름 (start 순) */
  periods: TaxReservePeriod[];
}

export interface TaxReserveFinancialIncome {
  /** 그해 과세 배당 세전 합계(지급 예정 포함) */
  krwAmount: string;
  /** '20000000' */
  threshold: string;
  exceeds: boolean;
  missingExchangeRate: boolean;
}

/** 연말까지 받을 배당의 기준: 공시+추정(올해), 공시만(내년 이후), 추정 실패라 공시만(올해), 없음(지난 연도) */
export type ExpectedDividendBasis = 'FORECAST' | 'ANNOUNCED' | 'FORECAST_FAILED' | 'NONE';

/** 금융소득 추가 세금의 계산 근거 */
export interface TaxReserveFinancialIncomeTaxCalculation {
  /** 2,000만 원 초과분 */
  excessAmount: string;
  /* 배당가산 4개 필드는 배당가산을 모르는 서버(배포 전)는 주지 않는다 */
  /** 초과분 중 국내 개별주식 배당 */
  excessDomesticStockAmount?: string;
  /** 배당가산율 (소수 문자열, '0.11' = 11%) */
  grossUpRate?: string;
  /** 배당가산액 */
  grossUpAmount?: string;
  /** 적용한 배당세액공제 */
  dividendTaxCredit?: string;
  /** (가) 종합과세의 과세표준 */
  comprehensiveTaxBase: string;
  /** (가) 종합과세 세액 */
  comprehensiveTax: string;
  /** (나) 분리과세 세액 */
  separateTax: string;
  /** 산출세액으로 쓴 쪽: (가)=COMPREHENSIVE, (나)=SEPARATE */
  method: 'COMPREHENSIVE' | 'SEPARATE';
  calculatedTax: string;
  startupReduction: string;
  appliedTaxCredits: string;
  foreignTaxPaid: string;
  foreignTaxCreditLimit: string;
  foreignTaxCredit: string;
  noBookkeepingPenalty: string;
  determinedTax: string;
  /** 금융소득이 없을 때의 결정세액 */
  baseDeterminedTax: string;
  domesticWithheldTax: string;
}

/** 금융소득 때문에 더 낼 세금 (추정치). 월 적립액(result)에는 들어 있지 않다 */
export interface TaxReserveFinancialIncomeTax {
  incomeTax: string;
  localTax: string;
  totalAmount: string;
  /** 추가로 모을 금액 (환급 예상이 있으면 그만큼 뺀다) */
  reserveAmount: string;
  /** 올해는 이번 달 포함 12월까지, 지난 연도 0, 내년 이후 12 */
  remainingMonths: number;
  /** 지난 연도는 null */
  monthlyReserve: string | null;
  /** 2,000만 원 이하면 null */
  calculation: TaxReserveFinancialIncomeTaxCalculation | null;
  /** 고배당기업 배당이 없으면 null. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  highDividendOption?: TaxReserveHighDividendOption | null;
}

/** 고배당기업 배당을 전부 분리과세로 신청했을 때의 추가 세금. 나머지 additionalTax 값은 신청하지 않은 기준 */
export interface TaxReserveHighDividendOption {
  /** 고배당기업 배당의 분리과세 산출세액 */
  separateTax: string;
  /** 고배당기업 배당에서 이미 원천징수된 소득세 */
  withheldTax: string;
  /** 신청하고 남은 금융소득 */
  remainingFinancialIncome: string;
  incomeTax: string;
  localTax: string;
  totalAmount: string;
  /** totalAmount − 신청하지 않았을 때의 추가 세금 (음수면 신청이 유리) */
  difference: string;
  betterChoice: 'APPLY' | 'NOT_APPLY' | 'SAME';
}

/** 금융소득 때문에 늘어나는 1년 건강보험료 (추정치). 월 적립액(result)에는 들어 있지 않다 */
export interface TaxReserveHealthInsurance {
  type: TaxHealthInsuranceType;
  /** 보험료에 반영하는 기준 금액 '10000000' */
  threshold: string;
  /** false면 늘어나는 보험료는 모두 '0' */
  exceedsThreshold: boolean;
  countedFinancialIncome: string;
  healthInsurance: string;
  longTermCare: string;
  totalAmount: string;
  /** 계산에 쓴 요율의 연도 */
  rateYear: number;
  healthRate: string;
  longTermCareRatio: string;
  /** 보험료에 반영되는 첫 달·마지막 달 'YYYY-MM' */
  appliedFrom: string;
  appliedTo: string;
}

/** 금융소득(이자·배당) 연말 예상 */
export interface TaxReserveFinancialIncomeForecast {
  receivedAmount: string;
  expectedAmount: string;
  expectedBasis: ExpectedDividendBasis;
  otherAmount: string;
  /** received + expected + other */
  totalAmount: string;
  foreignAmount: string;
  /** totalAmount 중 국내 개별주식 배당. 배포 전 서버는 주지 않는다 */
  domesticStockAmount?: string;
  /** domesticStockAmount 중 고배당기업으로 등록한 종목의 배당. 배포 전 서버는 주지 않는다 */
  highDividendAmount?: string;
  threshold: string;
  exceedsThreshold: boolean;
  missingExchangeRate: boolean;
  /** 설정이 없거나 result가 null이면 null */
  additionalTax: TaxReserveFinancialIncomeTax | null;
  /** 설정·result가 없거나 가입 유형을 고르지 않았으면 null. 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  healthInsurance?: TaxReserveHealthInsurance | null;
}

export interface TaxReserveOccupation {
  code: string;
  label: string;
}

export interface TaxReserveResponse {
  year: number;
  occupations: TaxReserveOccupation[];
  /** 그 연도에 저장한 설정, 저장한 적 없으면 null (앞 연도 값을 복사하지 않는다) */
  setting: TaxReserveSetting | null;
  /** 그 연도에 저장한 계약 목록, start 순. 저장한 적 없으면 [] (연도 필드는 없다) */
  contracts: TaxReserveContract[];
  /** 그 연도에 저장한 월 지출, 없으면 [] */
  expenses: TaxReserveExpenseItem[];
  /** 설정이 없거나 계약 기간이 그해와 겹치지 않으면 null */
  result: TaxReserveResult | null;
  /** 전년도(year−1)의 설정·계약·지출로 계산한 그해 결정세액(원 단위 정수 문자열). 전년도 설정이 없거나 그해 계약이 없어 결과가 없으면 null. 계산에는 쓰이지 않고 "전년도 계산 결과 불러오기" 버튼으로 전년도 종소세 결정세액 칸에 넣는 용도 */
  previousYearEstimatedTax: string | null;
  /** year−1에 저장한 계약으로 계산한 그해 수입(Σ 월 계약금 × year−1 안의 개월 수, 원 단위 정수 문자열). year−1 설정이 없어도 계약이 있으면 값이 나오고, year−1 계약이 없으면 null. 계산에는 쓰이지 않고 "전년도 계약으로 불러오기" 버튼으로 직전연도 수입금액 칸에 넣는 용도 */
  previousYearContractRevenue: string | null;
  /** 지급·공시된 배당까지만의 합계. financialIncomeForecast를 모르는 서버에서만 화면에 쓴다 */
  financialIncome: TaxReserveFinancialIncome;
  /** 이 필드를 모르는 서버(배포 전)는 주지 않는다 */
  financialIncomeForecast?: TaxReserveFinancialIncomeForecast;
}

export interface TaxReserveExpenseRequest {
  name: string;
  kind: MonthlyExpenseKind;
  monthlyAmount: string;
}

/** PUT /tax-reserve 본문. 설정 전체 + 계약 목록 + 월 지출 목록(통째로 교체, 배열 순서 = sortOrder) */
export interface UpdateTaxReserveRequest {
  /** 설정·월 지출을 저장할 연도 (정수 1900~2999, 필수) */
  year: number;
  businessType: TaxBusinessType;
  /** 1~20개, year의 계약만 통째로 교체(다른 연도 계약은 그대로). start·end(null 아님)는 모두 year 안의 월이어야 한다. end null = 그해 12월까지 */
  contracts: TaxReserveContract[];
  occupation: string;
  businessStartYear: number;
  previousYearRevenue: string | null;
  expenseMode: TaxExpenseMode;
  bookExpenses: string;
  dependents: number;
  yellowUmbrella: string;
  otherDeductions: string;
  startupReductionRate: number;
  startupReductionStartYear: number | null;
  pensionSavings: string;
  irpContribution: string;
  doubleEntryBookkeeping: boolean;
  electronicFiling: boolean;
  otherTaxCredits: string;
  hometownDonation: string;
  excludeNoBookkeepingPenalty: boolean;
  laborInsurance: boolean;
  /** 생략하면 저장값 유지(새 행은 false) */
  paidNextMonth?: boolean;
  /** 0 이상 정수 문자열. 생략하면 저장값 유지 */
  otherFinancialIncome?: string;
  /** null = 선택 안 함. 생략하면 저장값 유지 */
  healthInsuranceType?: TaxHealthInsuranceType | null;
  previousYearTax: string | null;
  expenses: TaxReserveExpenseRequest[];
}

/** 뱅크샐러드 지출 거래 한 건. 금액은 원 단위 정수 문자열 (지출 양수, 환불 음수). 고유 키는 occurredAt + sequence */
export interface ExpenseTransaction {
  /** KST 벽시계 시각 'YYYY-MM-DDTHH:mm:ss' (시간대 표기 없음). 변경·삭제 요청에는 받은 값을 그대로 보낸다 */
  occurredAt: string;
  /** 같은 occurredAt 안에서 1부터 매긴 순번. sequence만으로는 중복되니 occurredAt과 함께 키로 쓴다 */
  sequence: number;
  category: string;
  subcategory: string | null;
  content: string;
  amount: string;
  paymentMethod: string;
  kind: MonthlyExpenseKind;
}

/** PATCH·DELETE /expense-transactions 가 거래 한 건을 가리키는 키 */
export type ExpenseTransactionKey = Pick<ExpenseTransaction, 'occurredAt' | 'sequence'>;

/** POST /expense-transactions/import 의 거래 한 건 (sequence 없음, 서버가 매긴다). amount는 0이 아닌 정수 문자열(음수 허용) */
export interface ImportExpenseTransaction {
  /** 'YYYY-MM-DDTHH:mm:ss' (KST), 날짜가 from~to 안 */
  occurredAt: string;
  /** trim 후 1~50자 */
  category: string;
  /** 50자 이하, 없으면 null */
  subcategory: string | null;
  /** 0~200자 */
  content: string;
  amount: string;
  /** 0~100자 */
  paymentMethod: string;
  kind: MonthlyExpenseKind;
}

/** 그 사용자의 from~to 기간 거래를 지우고 transactions(0~3,000건)로 다시 넣는다 */
export interface ImportExpenseTransactionsRequest {
  /** 'YYYY-MM-DD', from ≤ to */
  from: string;
  to: string;
  transactions: ImportExpenseTransaction[];
}

export interface ImportExpenseTransactionsResponse {
  deletedCount: number;
  insertedCount: number;
}

export interface ExpenseSummaryMonth {
  /** 'YYYY-MM' */
  month: string;
  /** 그달 합계 (환불은 뺀다) */
  total: string;
  /** 여섯 종류 키가 항상 있고 없으면 '0' */
  byKind: Record<MonthlyExpenseKind, string>;
}

/** 세금 적립 "거래내역으로 채우기"용 줄. OTHER는 없다 */
export interface ExpenseFillItem {
  name: string;
  kind: MonthlyExpenseKind;
  /** 그 연도 합계 ÷ monthCount, 원 단위 버림 */
  monthlyAmount: string;
}

/** GET /expense-transactions/summary?year=. 거래가 없으면 monthCount 0, 빈 배열 */
export interface ExpenseSummaryResponse {
  year: number;
  /** 그 연도에 거래가 있는 달 수 */
  monthCount: number;
  months: ExpenseSummaryMonth[];
  fillItems: ExpenseFillItem[];
}
