import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  currentSubscription,
  enablePushDevice,
  isDevicePushOn,
  releasePushDevice,
  type PushApi,
} from '../lib/push';
import { REQUEST_LOG_PAGE_SIZE, type RequestLogQuery } from '../lib/requestLogs';
import type { SecurityCompany } from '../lib/securityCompany';
import { request } from './client';
import type {
  Account,
  AccountListResponse,
  BatchHistoryItem,
  BatchStatus,
  BulkRegisterKisRequest,
  BulkRegisterKisResponse,
  BulkRegisterKiwoomRequest,
  BulkRegisterKiwoomResponse,
  BulkRegisterTossRequest,
  BulkRegisterTossResponse,
  BulkSellBalanceRequest,
  CapitalGainsResponse,
  ClientTokenItem,
  CreateAccountRequest,
  DailyPriceResponse,
  DeletePurchaseRequest,
  DividendForecastResponse,
  DividendGoal,
  DividendHistoryResponse,
  DividendMetricsResponse,
  ExpenseSummaryResponse,
  ExpenseTransaction,
  ExpenseTransactionKey,
  HighDividendCompanyItem,
  HighDividendCompanyKey,
  ImportExpenseTransactionsRequest,
  ImportExpenseTransactionsResponse,
  MonthlyExpenseKind,
  MonthlyBalanceResponse,
  IntegratedBalanceResponse,
  NotificationConsent,
  NotificationSettingsResponse,
  NotificationTestResponse,
  PeriodReturnResponse,
  PriceSearchItem,
  RequestLogItem,
  PurchaseHistoryResponse,
  RegisterBalanceRequest,
  RegisterHighDividendCompanyRequest,
  SecurityMonthlyDividendResponse,
  SecuritySearchItem,
  RegisterStockSplitRequest,
  RegisterTaxFreeDividendRequest,
  StockSplitItem,
  StockSplitKey,
  TaxFreeDividendItem,
  TaxFreeDividendKey,
  TaxReserveResponse,
  SellBalanceRequest,
  UpdateExchangeRateRequest,
  UpdatePurchaseAccountRequest,
  UpdateSaleRequest,
  UpdateTaxReserveRequest,
  User,
} from './types';

export const fetchMe = () => request<User>('/auth/me');

const fetchNotificationSettings = (signal?: AbortSignal) =>
  request<NotificationSettingsResponse>('/notifications/settings', { signal });

/** 푸시 구독을 서버와 맞추는 호출 (src/lib/push.ts가 쓴다. 로그인·로그아웃은 훅 밖에서 부른다) */
export const pushApi: PushApi = {
  settings: () => fetchNotificationSettings(),
  register: (body) => request('/notifications/subscriptions', { method: 'PUT', body }),
  // 삭제지만 POST: 구독 주소가 URL(요청 기록)에 남지 않게 body로 보낸다
  remove: (endpoint, signal) =>
    request('/notifications/subscriptions/delete', { method: 'POST', body: { endpoint }, signal }),
};

/** 잔고가 바뀌면 함께 무효화할 쿼리의 공통 prefix */
const BALANCE_KEY = ['balance'] as const;

/** 세금 적립 쿼리의 공통 prefix (저장하면 연도별 결과를 모두 무효화) */
const TAX_RESERVE_KEY = ['tax-reserve'] as const;

/** 지출 내역 쿼리의 공통 prefix (등록하면 거래 목록·월별 합계를 모두 무효화) */
const EXPENSE_KEY = ['expense-transactions'] as const;

export const queryKeys = {
  integratedBalance: (accountId?: number) =>
    [...BALANCE_KEY, 'integrated', accountId ?? null] as const,
  purchases: (securityId: string, accountId?: number) =>
    [...BALANCE_KEY, 'purchases', securityId, accountId ?? null] as const,
  dividends: (from?: string, to?: string, accountId?: number) =>
    [...BALANCE_KEY, 'dividends', from ?? null, to ?? null, accountId ?? null] as const,
  returns: (from: string | undefined, to: string, accountId?: number) =>
    [...BALANCE_KEY, 'returns', from ?? null, to, accountId ?? null] as const,
  monthly: (from: string, to: string, accountId?: number) =>
    [...BALANCE_KEY, 'monthly', from, to, accountId ?? null] as const,
  dividendMetrics: (accountId?: number) =>
    [...BALANCE_KEY, 'dividend-metrics', accountId ?? null] as const,
  dividendForecast: (accountId?: number) =>
    [...BALANCE_KEY, 'dividend-forecast', accountId ?? null] as const,
  /** 월 배당 목표 (잔고와 무관) */
  dividendGoal: ['dividend-goal'] as const,
  /** 매도 기록이 바뀌면 함께 다시 받도록 balance prefix 아래에 둔다 */
  capitalGains: (year: number) => [...BALANCE_KEY, 'capital-gains', year] as const,
  /** 내 계좌 목록. 매수 등록·일괄등록이 계좌를 새로 만들 수 있어 balance prefix 아래에 둔다 */
  accounts: (securityCompany?: SecurityCompany) =>
    [...BALANCE_KEY, 'accounts', securityCompany ?? null] as const,
  securitySearch: (keyword: string) => ['securities', keyword] as const,
  dailyPrices: (securityId: string, from?: string, to?: string) =>
    ['daily-prices', securityId, from ?? null, to ?? null] as const,
  /** 종목 월별 1주당 배당 (잔고와 무관해서 balance prefix를 쓰지 않는다) */
  securityDividends: (securityId: string) => ['securities', securityId, 'dividends'] as const,
  /** 관리자 배치 이력 (잔고와 무관) */
  batchHistories: (name: string | undefined, status: BatchStatus | undefined, limit: number) =>
    ['admin', 'batch-histories', name ?? null, status ?? null, limit] as const,
  /** 관리자 종목별 일별 시세 조회 이력 (잔고와 무관) */
  priceSearches: ['admin', 'security-searches', 'price'] as const,
  /** 관리자 외부 API 토큰 갱신 시각 (잔고와 무관) */
  clientTokens: ['admin', 'client-tokens'] as const,
  /** 관리자 요청 기록 (필터별 무한 목록, 잔고와 무관) */
  requestLogs: (filters: RequestLogQuery) => ['admin', 'request-logs', filters] as const,
  /** 관리자 감액배당(비과세) 지정 목록 */
  taxFreeDividends: ['admin', 'tax-free-dividends'] as const,
  /** 관리자 고배당기업 지정 목록 */
  highDividendCompanies: ['admin', 'high-dividend-companies'] as const,
  /** 관리자 주식 분할·병합 목록 */
  stockSplits: ['admin', 'stock-splits'] as const,
  /** 세금 적립 설정·결과 (잔고와 무관, 배당 합계는 서버가 매번 계산) */
  taxReserve: (year: number) => [...TAX_RESERVE_KEY, year] as const,
  /** 알림 종류별 동의와 서버의 발송 가능 여부 (잔고와 무관) */
  notificationSettings: ['notifications', 'settings'] as const,
  /** 이 브라우저의 푸시 구독 상태 (서버 호출이 아니라 브라우저 조회) */
  devicePush: (userId: number) => ['notifications', 'device', userId] as const,
  /** 지출 거래 목록 (잔고와 무관) */
  expenseTransactions: (year: number, month?: number) => [...EXPENSE_KEY, 'list', year, month ?? null] as const,
  /** 지출 월별·종류별 합계와 월 지출 채우기용 줄 */
  expenseSummary: (year: number) => [...EXPENSE_KEY, 'summary', year] as const,
};

/** 통합잔고. accountId를 주면 그 계좌 매수분만, 없으면 전체 */
export const useIntegratedBalance = (accountId?: number) =>
  useQuery({
    queryKey: queryKeys.integratedBalance(accountId),
    queryFn: ({ signal }) =>
      request<IntegratedBalanceResponse>('/balance', {
        query: { accountId },
        signal,
      }),
    // 필터를 바꿀 때 화면 전체가 로딩으로 바뀌지 않도록 이전 결과를 유지
    placeholderData: keepPreviousData,
  });

/** 종목 매수 내역. accountId를 주면 그 계좌 매수분만, 없으면 전체 */
export const usePurchases = (securityId: string, accountId?: number) =>
  useQuery({
    queryKey: queryKeys.purchases(securityId, accountId),
    queryFn: ({ signal }) =>
      request<PurchaseHistoryResponse>('/balance/purchases', {
        query: { securityId, accountId },
        signal,
      }),
    enabled: !!securityId,
    placeholderData: keepPreviousData,
  });

/** 배당금 내역. accountId를 주면 그 계좌 보유 수량으로만 계산 */
export const useDividendHistory = (from?: string, to?: string, accountId?: number) =>
  useQuery({
    queryKey: queryKeys.dividends(from, to, accountId),
    queryFn: ({ signal }) =>
      request<DividendHistoryResponse>('/balance/dividends', {
        query: { from, to, accountId },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** 현재 보유 종목의 배당 지표(예상 연배당·YOC·현재 배당률·성장률, 세전). accountId를 주면 그 계좌 보유분만. enabled=false면 요청하지 않는다 */
export const useDividendMetrics = (accountId?: number, enabled = true) =>
  useQuery({
    queryKey: queryKeys.dividendMetrics(accountId),
    enabled,
    queryFn: ({ signal }) =>
      request<DividendMetricsResponse>('/balance/dividend-metrics', {
        query: { accountId },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** 이번 달부터 12개월 예상 배당. accountId를 주면 그 계좌만. enabled=false면 요청하지 않는다 */
export const useDividendForecast = (accountId?: number, enabled = true) =>
  useQuery({
    queryKey: queryKeys.dividendForecast(accountId),
    enabled,
    queryFn: ({ signal }) =>
      request<DividendForecastResponse>('/balance/dividend-forecast', {
        query: { accountId },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** 월 배당 목표 (전체 계좌 기준) */
export const useDividendGoal = () =>
  useQuery({
    queryKey: queryKeys.dividendGoal,
    queryFn: ({ signal }) => request<DividendGoal>('/dividend-goal', { signal }),
  });

/** PUT /dividend-goal. monthlyAmount가 null이면 목표를 지운다 */
export const useUpdateDividendGoal = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: DividendGoal) => request<DividendGoal>('/dividend-goal', { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.dividendGoal }),
  });
};

/** 기간 수익률. from을 생략하면 처음부터(모든 매수분의 기준금액 = 원금). accountId를 주면 그 계좌 매수분·보유 수량으로만 계산. enabled=false면 요청하지 않는다 */
export const usePeriodReturn = (
  from: string | undefined,
  to: string,
  accountId?: number,
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.returns(from, to, accountId),
    enabled,
    queryFn: ({ signal }) =>
      request<PeriodReturnResponse>('/balance/returns', {
        query: { from, to, accountId },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** 월말별 원금·평가금액·누적배당금 (from/to는 'YYYY-MM', to는 이번 달까지, 최대 120개월) */
export const useMonthlyBalance = (
  from: string,
  to: string,
  enabled = true,
  accountId?: number,
) =>
  useQuery({
    queryKey: queryKeys.monthly(from, to, accountId),
    enabled,
    queryFn: ({ signal }) =>
      request<MonthlyBalanceResponse>('/balance/monthly', {
        query: { from, to, accountId },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

export const useSecuritySearch = (keyword: string) =>
  useQuery({
    queryKey: queryKeys.securitySearch(keyword),
    queryFn: ({ signal }) =>
      request<SecuritySearchItem[]>('/securities', {
        query: { keyword },
        signal,
      }),
    enabled: keyword.trim().length > 0,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

export const useDailyPrices = (
  securityId: string | undefined,
  from?: string,
  to?: string,
) =>
  useQuery({
    queryKey: queryKeys.dailyPrices(securityId ?? '', from, to),
    queryFn: ({ signal }) =>
      request<DailyPriceResponse>('/daily-securities', {
        query: { securityId, from, to },
        signal,
      }),
    enabled: !!securityId,
    staleTime: 10 * 60 * 1000,
  });

/** GET /dividends (로그인 불필요, 30회/분): 종목의 지급월별 1주당 현금배당 합계 */
export const useSecurityDividends = (securityId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.securityDividends(securityId ?? ''),
    queryFn: ({ signal }) =>
      request<SecurityMonthlyDividendResponse>('/dividends', {
        query: { securityId },
        signal,
      }),
    enabled: !!securityId,
    staleTime: 10 * 60 * 1000,
  });

export const useRegisterBalance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterBalanceRequest) =>
      request('/balance', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

export const useSellBalance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SellBalanceRequest) =>
      request('/balance/sale', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 계좌별 일괄매도. 보유 수량이 모자라면 백엔드가 400을 주고 아무것도 매도하지 않는다 */
export const useBulkSellBalance = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkSellBalanceRequest) =>
      request('/balance/sale/bulk', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/**
 * Toss 거래내역으로 Toss 계좌 잔고 일괄 재등록. 그 계좌의 기존 매수분을 모두 지우고 다시 등록하며,
 * 매도할 보유 수량이 모자라면 400으로 전체가 롤백된다. 출고는 confirmedTransfersOut에 없으면 빌려주기로 본다
 */
export const useBulkRegisterToss = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkRegisterTossRequest) =>
      request<BulkRegisterTossResponse>('/balance/toss', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 한국투자증권 주문체결내역으로 한국투자증권 계좌 하나 잔고 일괄 재등록 (계좌마다 호출, 실패하면 그 계좌만 롤백) */
export const useBulkRegisterKis = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkRegisterKisRequest) =>
      request<BulkRegisterKisResponse>('/balance/kis', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 키움증권 매매 거래내역으로 키움증권 계좌 하나 잔고 일괄 재등록 (계좌마다 호출, 실패하면 그 계좌만 롤백) */
export const useBulkRegisterKiwoom = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkRegisterKiwoomRequest) =>
      request<BulkRegisterKiwoomResponse>('/balance/kiwoom', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 오등록한 매수분 하나 삭제. 그 종목의 매수분이 모두 지워지면 백엔드가 보유 종목에서도 제거한다 */
export const useDeletePurchase = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ securityId, purchaseDate, sequence }: DeletePurchaseRequest) =>
      request('/balance/purchases', {
        method: 'DELETE',
        query: { securityId, purchaseDate, sequence },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/**
 * 매수분 하나의 구매 환율 수정 (USD 종목만). exchangeRate가 null이면 저장 환율을 지워
 * 조회 시 매수일 환율로 돌아간다. 원화 원금이 바뀌므로 balance 전체를 무효화한다
 */
export const useUpdateExchangeRate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateExchangeRateRequest) =>
      request('/balance/purchases', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 매수분 하나를 내 다른 계좌로 이동 (매도분도 가능). 계좌 필터 결과가 바뀌므로 balance 전체를 무효화한다 */
export const useUpdatePurchaseAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePurchaseAccountRequest) =>
      request('/balance/purchases/account', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 매도 행 하나의 매도가·매도 환율 수정. 매매손익이 바뀌므로 balance 전체를 무효화한다 */
export const useUpdateSale = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateSaleRequest) =>
      request('/balance/purchases/sale', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** GET /balance/capital-gains?year=. 해외주식 양도소득세 추정 (일반 계좌, 결제일 기준) */
export const useCapitalGains = (year: number) =>
  useQuery({
    queryKey: queryKeys.capitalGains(year),
    queryFn: ({ signal }) =>
      request<CapitalGainsResponse>('/balance/capital-gains', { query: { year }, signal }),
  });

/** 내 계좌 목록 (id 순). securityCompany를 주면 그 증권사 계좌만 */
export const useAccounts = (securityCompany?: SecurityCompany, enabled = true) =>
  useQuery({
    queryKey: queryKeys.accounts(securityCompany),
    queryFn: ({ signal }) =>
      request<AccountListResponse>('/accounts', { query: { securityCompany }, signal }),
    select: (data) => data.accounts,
    enabled,
  });

/** 계좌 생성 (accountType 생략 = 일반) */
export const useCreateAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAccountRequest) =>
      request<Account>('/accounts', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 계좌 타입 변경. 잔고 응답의 accountAmounts에도 타입이 있어 balance 전체를 무효화한다 */
export const useUpdateAccountType = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, accountType }: Pick<Account, 'id' | 'accountType'>) =>
      request<Account>(`/accounts/${id}/type`, { method: 'PATCH', body: { accountType } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** 계좌 삭제 (204). 매수 내역(매도분 포함)이 남아 있으면 400 */
export const useDeleteAccount = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => request(`/accounts/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
  });
};

/** GET /admin/batch-histories (관리자 전용, 아니면 403). name·status 생략 = 전체, limit 1~100 */
export const useBatchHistories = (params: {
  name?: string;
  status?: BatchStatus;
  limit: number;
}) =>
  useQuery({
    queryKey: queryKeys.batchHistories(params.name, params.status, params.limit),
    queryFn: ({ signal }) =>
      request<BatchHistoryItem[]>('/admin/batch-histories', {
        query: { name: params.name, status: params.status, limit: params.limit },
        signal,
      }),
    placeholderData: keepPreviousData,
  });

/** GET /admin/security-searches/price (관리자 전용, 아니면 403). 파라미터 없이 전체를 한 번에 돌려준다 */
export const usePriceSearches = () =>
  useQuery({
    queryKey: queryKeys.priceSearches,
    queryFn: ({ signal }) =>
      request<PriceSearchItem[]>('/admin/security-searches/price', { signal }),
  });

/** GET /admin/client-tokens (관리자 전용, 아니면 403). 외부 API별 토큰 마지막 발급 시각, 최신순 */
export const useClientTokens = () =>
  useQuery({
    queryKey: queryKeys.clientTokens,
    queryFn: ({ signal }) => request<ClientTokenItem[]>('/admin/client-tokens', { signal }),
  });

/**
 * GET /admin/request-logs (관리자 전용, 아니면 401/403). id 내림차순(최신순).
 * 다음 쪽은 마지막 항목 id를 beforeId로 보내고, 받은 건수가 한 쪽 크기보다 적으면 끝이다
 */
export const useRequestLogs = (filters: RequestLogQuery) =>
  useInfiniteQuery({
    queryKey: queryKeys.requestLogs(filters),
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) =>
      request<RequestLogItem[]>('/admin/request-logs', {
        query: { ...filters, beforeId: pageParam, limit: REQUEST_LOG_PAGE_SIZE },
        signal,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.length < REQUEST_LOG_PAGE_SIZE ? undefined : lastPage[lastPage.length - 1].id,
    placeholderData: keepPreviousData,
  });

/** GET /admin/tax-free-dividends (관리자 전용). 감액배당(비과세) 지정 기간 전체 */
export const useTaxFreeDividends = () =>
  useQuery({
    queryKey: queryKeys.taxFreeDividends,
    queryFn: ({ signal }) =>
      request<TaxFreeDividendItem[]>('/admin/tax-free-dividends', { signal }),
  });

/** 지정이 바뀌면 배당 세후·기간 수익률 세후도 바뀌므로 balance 쿼리까지 무효화 */
const useInvalidateTaxFree = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.taxFreeDividends }),
      queryClient.invalidateQueries({ queryKey: BALANCE_KEY }),
    ]);
};

/** POST /admin/tax-free-dividends (201). 없는 종목 404, KRW가 아니면 400, 같은 종목·시작일은 덮어쓴다 */
export const useRegisterTaxFreeDividend = () => {
  const invalidate = useInvalidateTaxFree();
  return useMutation({
    mutationFn: (body: RegisterTaxFreeDividendRequest) =>
      request<TaxFreeDividendItem>('/admin/tax-free-dividends', { method: 'POST', body }),
    onSuccess: invalidate,
  });
};

/** DELETE /admin/tax-free-dividends?securityId&from (204, 없으면 404) */
export const useDeleteTaxFreeDividend = () => {
  const invalidate = useInvalidateTaxFree();
  return useMutation({
    mutationFn: ({ securityId, from }: TaxFreeDividendKey) =>
      request('/admin/tax-free-dividends', { method: 'DELETE', query: { securityId, from } }),
    onSuccess: invalidate,
  });
};

/** GET /admin/high-dividend-companies (관리자 전용). 고배당기업 지정 전체 */
export const useHighDividendCompanies = () =>
  useQuery({
    queryKey: queryKeys.highDividendCompanies,
    queryFn: ({ signal }) =>
      request<HighDividendCompanyItem[]>('/admin/high-dividend-companies', { signal }),
  });

/** 지정이 바뀌면 세금 적립의 고배당 분리과세 비교도 달라진다 */
const useInvalidateHighDividend = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.highDividendCompanies }),
      queryClient.invalidateQueries({ queryKey: TAX_RESERVE_KEY }),
    ]);
};

/** POST /admin/high-dividend-companies (201). 없는 종목 404, 국내 개별주식이 아니면 400, 같은 종목·연도는 덮어쓴다 */
export const useRegisterHighDividendCompany = () => {
  const invalidate = useInvalidateHighDividend();
  return useMutation({
    mutationFn: (body: RegisterHighDividendCompanyRequest) =>
      request<HighDividendCompanyItem>('/admin/high-dividend-companies', { method: 'POST', body }),
    onSuccess: invalidate,
  });
};

/** DELETE /admin/high-dividend-companies?securityId&year (204, 없으면 404) */
export const useDeleteHighDividendCompany = () => {
  const invalidate = useInvalidateHighDividend();
  return useMutation({
    mutationFn: ({ securityId, year }: HighDividendCompanyKey) =>
      request('/admin/high-dividend-companies', { method: 'DELETE', query: { securityId, year } }),
    onSuccess: invalidate,
  });
};

/** GET /admin/stock-splits (관리자 전용). 자동 수집분과 직접 등록분 전체 */
export const useStockSplits = () =>
  useQuery({
    queryKey: queryKeys.stockSplits,
    queryFn: ({ signal }) => request<StockSplitItem[]>('/admin/stock-splits', { signal }),
  });

/** 분할이 바뀌면 잔고·수익률·배당뿐 아니라 종목 시세(splits)·종목 배당(adjustedAmount)도 달라진다 */
const useInvalidateStockSplits = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [queryKeys.stockSplits, BALANCE_KEY, ['daily-prices'], ['securities']].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
};

/** POST /admin/stock-splits (201). 없는 종목 404, 같은 종목·적용일은 덮어쓴다 */
export const useRegisterStockSplit = () => {
  const invalidate = useInvalidateStockSplits();
  return useMutation({
    mutationFn: (body: RegisterStockSplitRequest) =>
      request('/admin/stock-splits', { method: 'POST', body }),
    onSuccess: invalidate,
  });
};

/** DELETE /admin/stock-splits?securityId&effectiveDate (204, 없으면 404, 자동 수집분은 400) */
export const useDeleteStockSplit = () => {
  const invalidate = useInvalidateStockSplits();
  return useMutation({
    mutationFn: ({ securityId, effectiveDate }: StockSplitKey) =>
      request('/admin/stock-splits', { method: 'DELETE', query: { securityId, effectiveDate } }),
    onSuccess: invalidate,
  });
};

/** GET /tax-reserve?year=. 설정이 없으면 setting·result가 null, 계약 기간이 그해와 안 겹치면 result만 null */
export const useTaxReserve = (year: number) =>
  useQuery({
    queryKey: queryKeys.taxReserve(year),
    queryFn: ({ signal }) => request<TaxReserveResponse>('/tax-reserve', { query: { year }, signal }),
    placeholderData: keepPreviousData,
  });

/** PUT /tax-reserve. 설정과 월 지출 목록을 통째로 저장한다 (400이면 ApiError.body에 필드별 오류) */
export const useUpdateTaxReserve = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTaxReserveRequest) =>
      request<TaxReserveResponse>('/tax-reserve', { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TAX_RESERVE_KEY }),
  });
};

/** POST /expense-transactions/import. 그 사용자의 from~to 기간 거래를 지우고 받은 거래로 다시 넣는다 (겹치는 기간을 다시 올려도 중복 없음) */
export const useImportExpenseTransactions = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ImportExpenseTransactionsRequest) =>
      request<ImportExpenseTransactionsResponse>('/expense-transactions/import', { method: 'POST', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPENSE_KEY }),
  });
};

/** GET /expense-transactions?year=&month=. 저장한 지출 거래, 최근 거래가 먼저. month를 생략하면 연 전체 */
export const useExpenseTransactions = (year: number, month?: number) =>
  useQuery({
    queryKey: queryKeys.expenseTransactions(year, month),
    queryFn: ({ signal }) => request<ExpenseTransaction[]>('/expense-transactions', { query: { year, month }, signal }),
  });

/** GET /expense-transactions/summary?year=. 거래가 없으면 monthCount 0, months·fillItems 빈 배열 */
export const useExpenseSummary = (year: number) =>
  useQuery({
    queryKey: queryKeys.expenseSummary(year),
    queryFn: ({ signal }) => request<ExpenseSummaryResponse>('/expense-transactions/summary', { query: { year }, signal }),
  });

/** DELETE /expense-transactions?occurredAt=&sequence= (204). 저장한 거래 한 건을 지운다 (없거나 남의 거래면 404) */
export const useDeleteExpenseTransaction = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ occurredAt, sequence }: ExpenseTransactionKey) =>
      request<void>('/expense-transactions', { method: 'DELETE', query: { occurredAt, sequence } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPENSE_KEY }),
  });
};

/** PATCH /expense-transactions. occurredAt+sequence로 정한 저장 거래의 종류만 바꾼다 (없거나 남의 거래면 404) */
export const useUpdateExpenseTransactionKind = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ExpenseTransactionKey & { kind: MonthlyExpenseKind }) =>
      request<ExpenseTransaction>('/expense-transactions', { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: EXPENSE_KEY }),
  });
};

/** GET /notifications/settings. 알림 API가 아직 없는 옛 서버는 404 */
export const useNotificationSettings = () =>
  useQuery({
    queryKey: queryKeys.notificationSettings,
    queryFn: ({ signal }) => fetchNotificationSettings(signal),
  });

/** PUT /notifications/consents. 알림 종류 하나의 동의·철회 (계정 기준) */
export const useUpdateNotificationConsent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Pick<NotificationConsent, 'type' | 'agreed'>) =>
      request<NotificationConsent>('/notifications/consents', { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notificationSettings }),
  });
};

/** POST /notifications/test. 내 모든 기기에 시험 알림 (5회/분) */
export const useSendTestNotification = () =>
  useMutation({
    mutationFn: () => request<NotificationTestResponse>('/notifications/test', { method: 'POST' }),
  });

export const useDevicePush = (userId: number) =>
  useQuery({
    queryKey: queryKeys.devicePush(userId),
    queryFn: () => isDevicePushOn(userId),
    staleTime: 0,
  });

/** 이 브라우저를 알림 받는 기기로 등록. 브라우저 권한 상태를 돌려준다 ('granted'가 아니면 등록하지 않음) */
export const useEnableDevicePush = (userId: number) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (publicKey: string) => enablePushDevice(userId, publicKey, pushApi),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.devicePush(userId) }),
  });
};

export const useDisableDevicePush = (userId: number) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await releasePushDevice(pushApi);
      if (await currentSubscription()) throw new Error('알림을 끄지 못했어요. 다시 시도해 주세요.');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.devicePush(userId) }),
  });
};
