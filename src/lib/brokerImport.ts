import type { Currency, KisOrderExecution, KiwoomTransaction } from '../api/types';
import { TOSS_BODY_LIMIT_BYTES } from './tossImport';

/** 토스 외에 거래내역 일괄등록을 지원하는 증권사 (POST /balance/kis, /balance/kiwoom) */
export type BrokerImportCompany = 'KOREA_INVESTMENT' | 'KIWOOM';

export type BrokerTransaction = KisOrderExecution | KiwoomTransaction;

/** 서버 JSON body 한도 (main.ts의 1mb, 토스와 같음) */
export const BROKER_BODY_LIMIT_BYTES = TOSS_BODY_LIMIT_BYTES;

/** trgetter 계좌별 응답의 계좌 하나 (입력 단계 표) */
export interface BrokerAccountBundle {
  /** 응답 안의 순서 (선택 상태의 키) */
  index: number;
  accountNo: string | null;
  count: number;
}

/** 한 번의 POST 단위 (계좌 하나) */
export interface BrokerImportGroup<T extends BrokerTransaction = BrokerTransaction> {
  /** 계좌별 응답 안의 순서, 거래 배열 형식이면 null */
  index: number | null;
  accountNo: string | null;
  transactions: T[];
}

export type BrokerImportParseResult<T extends BrokerTransaction = BrokerTransaction> =
  | { ok: true; groups: BrokerImportGroup<T>[]; emptyAccountNos: (string | null)[] }
  | { ok: false; error: string };

type ItemResult<T> = { ok: true; value: T } | { ok: false; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL_STRING = /^\d+(\.\d+)?$/;

const textOrNull = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value : null;
};

/** 부호 없는 decimal 문자열(숫자도 받음) 또는 null. 형식이 틀리면 undefined */
const decimalOrNull = (value: unknown): string | null | undefined => {
  const text = textOrNull(value);
  if (text === null) return null;
  return text.length <= 30 && DECIMAL_STRING.test(text) ? text : undefined;
};

const nonEmpty = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

/** 백엔드 kisOrderExecutionSchema와 같은 검증. 백엔드가 읽는 필드만 남긴다 */
const toKisExecution = (item: Record<string, unknown>, at: string): ItemResult<KisOrderExecution> => {
  const market = nonEmpty(item.market);
  if (!market) return { ok: false, error: `${at}에 market이 없습니다.` };
  if (typeof item.orderDate !== 'string' || !ISO_DATE.test(item.orderDate)) {
    return { ok: false, error: `${at}의 orderDate가 'YYYY-MM-DD' 형식이 아닙니다.` };
  }
  const side = nonEmpty(item.side);
  if (!side) return { ok: false, error: `${at}에 side가 없습니다.` };
  const symbol = nonEmpty(item.symbol);
  if (!symbol) return { ok: false, error: `${at}에 symbol이 없습니다.` };
  const currency = nonEmpty(item.currency);
  if (!currency) return { ok: false, error: `${at}에 currency가 없습니다.` };
  const executedQuantity = decimalOrNull(item.executedQuantity);
  if (executedQuantity === undefined) return { ok: false, error: `${at}의 executedQuantity가 숫자가 아닙니다.` };
  const executedPrice = decimalOrNull(item.executedPrice);
  if (executedPrice === undefined) return { ok: false, error: `${at}의 executedPrice가 숫자가 아닙니다.` };
  return {
    ok: true,
    value: {
      market,
      orderDate: item.orderDate,
      orderNo: textOrNull(item.orderNo),
      side,
      symbol: symbol.trim(),
      exchange: textOrNull(item.exchange),
      currency,
      executedQuantity,
      executedPrice,
    },
  };
};

/** 백엔드 kiwoomTransactionSchema와 같은 검증. 백엔드가 읽는 필드만 남긴다 */
const toKiwoomTransaction = (item: Record<string, unknown>, at: string): ItemResult<KiwoomTransaction> => {
  const market = nonEmpty(item.market);
  if (!market) return { ok: false, error: `${at}에 market이 없습니다.` };
  if (typeof item.tradeDate !== 'string' || !ISO_DATE.test(item.tradeDate)) {
    return { ok: false, error: `${at}의 tradeDate가 'YYYY-MM-DD' 형식이 아닙니다.` };
  }
  const executionDate = textOrNull(item.executionDate);
  if (executionDate !== null && !ISO_DATE.test(executionDate)) {
    return { ok: false, error: `${at}의 executionDate가 'YYYY-MM-DD' 형식이 아닙니다.` };
  }
  const quantity = decimalOrNull(item.quantity);
  if (quantity === undefined) return { ok: false, error: `${at}의 quantity가 숫자가 아닙니다.` };
  const price = decimalOrNull(item.price);
  if (price === undefined) return { ok: false, error: `${at}의 price가 숫자가 아닙니다.` };
  return {
    ok: true,
    value: {
      market,
      tradeDate: item.tradeDate,
      executionDate,
      tradeNo: textOrNull(item.tradeNo),
      side: textOrNull(item.side),
      symbol: textOrNull(item.symbol),
      isinCode: textOrNull(item.isinCode),
      quantity,
      price,
    },
  };
};

const PARSERS: {
  [C in BrokerImportCompany]: (item: Record<string, unknown>, at: string) => ItemResult<BrokerTransaction>;
} = {
  KOREA_INVESTMENT: toKisExecution,
  KIWOOM: toKiwoomTransaction,
};

/** trgetter 계좌별 응답 `[{ accountNo, transactionList }, …]`이면 계좌 목록, 아니면 null */
const extractAccountLists = (data: unknown): { accountNo: string | null; list: unknown[] }[] | null => {
  if (!Array.isArray(data) || data.length === 0) return null;
  const lists: { accountNo: string | null; list: unknown[] }[] = [];
  for (const item of data) {
    if (!isRecord(item) || !Array.isArray(item.transactionList)) return null;
    lists.push({ accountNo: textOrNull(item.accountNo), list: item.transactionList });
  }
  return lists;
};

const parseJson = (text: string): { ok: true; data: unknown } | { ok: false } => {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
};

/** JSON이 trgetter 계좌별 응답이고 계좌가 2개 이상이면 계좌마다 거래 건수, 아니면(형식 오류 포함) null */
export const brokerAccountBundles = (text: string): BrokerAccountBundle[] | null => {
  const json = parseJson(text);
  if (!json.ok) return null;
  const lists = extractAccountLists(json.data);
  if (!lists || lists.length < 2) return null;
  return lists.map(({ accountNo, list }, index) => ({ index, accountNo, count: list.length }));
};

/** 계좌 이름 (계좌번호가 없으면 응답 안의 순서) */
export const brokerAccountName = (group: { index: number | null; accountNo: string | null }): string =>
  group.accountNo ? `계좌 ${group.accountNo}` : `${(group.index ?? 0) + 1}번째 계좌`;

const toTransactions = (
  company: BrokerImportCompany,
  list: unknown[],
  prefix: string,
): { ok: true; transactions: BrokerTransaction[] } | { ok: false; error: string } => {
  const transactions: BrokerTransaction[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const at = `${prefix}${i + 1}번째 거래`;
    if (!isRecord(item)) return { ok: false, error: `${at}가 객체가 아닙니다.` };
    const parsed = PARSERS[company](item, at);
    if (!parsed.ok) return parsed;
    transactions.push(parsed.value);
  }
  return { ok: true, transactions };
};

/**
 * 한국투자증권·키움증권 거래내역 JSON을 등록 단위(계좌)로 나눈다.
 * trgetter 응답 `[{ accountNo, transactionList }, …]`이면 거래가 있는 계좌마다 그룹 하나,
 * 계좌 원소 하나(`{ accountNo?, transactionList }`)나 거래 배열이면 그룹 하나. 백엔드가 읽는 필드만 남긴다
 */
export const parseBrokerImport = (company: BrokerImportCompany, text: string): BrokerImportParseResult => {
  if (!text.trim()) return { ok: false, error: 'JSON을 입력하거나 파일을 선택하세요.' };
  const json = parseJson(text);
  if (!json.ok) return { ok: false, error: 'JSON 형식이 올바르지 않습니다.' };
  const data = json.data;

  const accountLists = extractAccountLists(data);
  if (accountLists) {
    const multi = accountLists.length > 1;
    const groups: BrokerImportGroup[] = [];
    const emptyAccountNos: (string | null)[] = [];
    for (let index = 0; index < accountLists.length; index++) {
      const { accountNo, list } = accountLists[index];
      if (list.length === 0) {
        emptyAccountNos.push(accountNo);
        continue;
      }
      const prefix = multi || accountNo ? `${brokerAccountName({ index, accountNo })}의 ` : '';
      const parsed = toTransactions(company, list, prefix);
      if (!parsed.ok) return parsed;
      groups.push({ index: multi ? index : null, accountNo, transactions: parsed.transactions });
    }
    if (groups.length === 0) return { ok: false, error: '거래 목록이 비어 있습니다.' };
    return { ok: true, groups, emptyAccountNos };
  }

  let accountNo: string | null = null;
  let list: unknown[] | null = null;
  if (Array.isArray(data)) list = data;
  else if (isRecord(data) && Array.isArray(data.transactionList)) {
    list = data.transactionList;
    accountNo = textOrNull(data.accountNo);
  }
  if (!list) return { ok: false, error: '거래 목록(transactionList 배열)을 찾을 수 없습니다.' };
  if (list.length === 0) return { ok: false, error: '거래 목록이 비어 있습니다.' };
  const parsed = toTransactions(company, list, '');
  if (!parsed.ok) return parsed;
  return { ok: true, groups: [{ index: null, accountNo, transactions: parsed.transactions }], emptyAccountNos: [] };
};

/** POST body 크기 (바이트) */
export const brokerRequestBodySize = (transactions: BrokerTransaction[]): number =>
  new Blob([JSON.stringify({ transactionList: transactions })]).size;

export type BrokerTradeSide = 'buy' | 'sell' | 'other';

/** 미리보기 표의 한 행 (증권사마다 다른 필드를 맞춘 것) */
export interface BrokerTradeRow {
  /** 서버가 매수일·매도일로 쓰는 날짜 */
  date: string;
  side: BrokerTradeSide;
  /** 원래 매매 구분 값 (BUY·SELL이 아니면 그대로 보여준다) */
  sideText: string | null;
  symbol: string | null;
  market: string;
  currency: Currency;
  quantity: string | null;
  price: string | null;
  /** 서버가 건너뛸 것이 확실한 이유 (종목 매칭은 서버만 알 수 있어 넣지 않는다) */
  skipReason: string | null;
}

const sideOf = (value: string | null | undefined): BrokerTradeSide =>
  value === 'BUY' ? 'buy' : value === 'SELL' ? 'sell' : 'other';

const isPositive = (value: string | null | undefined): boolean => !!value && Number(value) > 0;

/** 백엔드 hasTradeAmount: 수량 > 0, 매수는 단가 > 0 */
const amountSkipReason = (side: BrokerTradeSide, quantity?: string | null, price?: string | null) =>
  !isPositive(quantity) || (side === 'buy' && !isPositive(price)) ? '수량 또는 단가 없음' : null;

export const brokerTradeRow = (company: BrokerImportCompany, tx: BrokerTransaction): BrokerTradeRow => {
  if (company === 'KOREA_INVESTMENT') {
    const kis = tx as KisOrderExecution;
    const side = sideOf(kis.side);
    return {
      date: kis.orderDate,
      side,
      sideText: kis.side,
      symbol: kis.symbol,
      market: kis.exchange ? `${kis.market} · ${kis.exchange}` : kis.market,
      currency: kis.currency === 'KRW' ? 'KRW' : 'USD',
      quantity: kis.executedQuantity,
      price: kis.executedPrice,
      skipReason:
        side === 'other' ? '매매 구분 없음' : amountSkipReason(side, kis.executedQuantity, kis.executedPrice),
    };
  }
  const kiwoom = tx as KiwoomTransaction;
  const side = sideOf(kiwoom.side);
  return {
    // 국내 tradeDate는 결제일이라 체결일을 먼저 쓴다 (백엔드와 같음)
    date: kiwoom.executionDate ?? kiwoom.tradeDate,
    side,
    sideText: kiwoom.side ?? null,
    symbol: kiwoom.symbol ?? null,
    market: kiwoom.market,
    currency: kiwoom.market === 'US' ? 'USD' : 'KRW',
    quantity: kiwoom.quantity ?? null,
    price: kiwoom.price ?? null,
    skipReason:
      side === 'other'
        ? '매매 구분 없음'
        : !kiwoom.isinCode
          ? '종목을 찾을 수 없음'
          : amountSkipReason(side, kiwoom.quantity, kiwoom.price),
  };
};
