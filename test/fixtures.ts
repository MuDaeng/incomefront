/**
 * 페이지 테스트용 백엔드 응답 생성 함수. 실제 DTO 모양(src/api/types.ts)을 따르고,
 * 테스트마다 필요한 값만 덮어쓴다. 금액은 화면에서 서로 헷갈리지 않게 겹치지 않는 값을 쓴다.
 */
import type {
  Account,
  DividendForecastItem,
  DividendForecastMonth,
  DividendForecastResponse,
  DividendForecastSummary,
  DividendHistoryResponse,
  DividendItem,
  DividendMetricsItem,
  DividendMetricsResponse,
  DividendSummary,
  ExpenseSummaryMonth,
  ExpenseSummaryResponse,
  ExpenseTransaction,
  IntegratedBalanceResponse,
  MonthlyBalanceItem,
  MonthlyBalanceResponse,
  MonthlyExpenseKind,
  CapitalGainsResponse,
  NotificationSettingsResponse,
  NotificationType,
  PeriodReturnResponse,
  PurchaseHistoryItem,
  PurchaseHistoryResponse,
  RequestLogItem,
  StockSplit,
  TaxReserveContract,
  TaxReserveFinancialIncomeForecast,
  TaxReserveFinancialIncomeTax,
  TaxReserveResponse,
  TaxReserveResult,
  TaxReserveSetting,
} from '../src/api/types';

export const accounts: Account[] = [
  { id: 1, securityCompany: 'TOSS', accountType: 'NORMAL' },
  { id: 2, securityCompany: 'KIWOOM', accountType: 'ISA' },
];

export const accountList = (list: Account[] = accounts) => ({ accounts: list });

const emptySummary: DividendSummary = {
  krwAmount: '0',
  usdAmount: '0',
  usdKrwAmount: '0',
  totalKrwAmount: '0',
  afterTaxKrwAmount: '0',
  afterTaxUsdAmount: '0',
  afterTaxUsdKrwAmount: '0',
  afterTaxTotalKrwAmount: '0',
};

export const dividendItem = (overrides: Partial<DividendItem> = {}): DividendItem => ({
  securityId: 'KR7005930003',
  name: '삼성전자',
  currency: 'KRW',
  noticeDate: '2026-03-31',
  exDividendDate: '2026-03-30',
  paymentDate: '2026-04-20',
  perShareAmount: '361',
  quantity: '100',
  amount: '36100',
  usdAmount: null,
  krwAmount: '36100',
  taxAmount: '5559',
  taxFree: false,
  afterTaxAmount: '30541',
  afterTaxUsdAmount: null,
  afterTaxKrwAmount: '30541',
  exchangeRate: null,
  exchangeRateDate: null,
  ...overrides,
});

/** 세전 총 123,450원 / 세후 104,430원, 지급 예정 없음 */
export const dividendHistory = (overrides: Partial<DividendHistoryResponse> = {}): DividendHistoryResponse => ({
  from: '2026-01-01',
  to: '2026-12-31',
  total: {
    krwAmount: '36100',
    usdAmount: '64.000000',
    usdKrwAmount: '87350',
    totalKrwAmount: '123450',
    afterTaxKrwAmount: '30541',
    afterTaxUsdAmount: '54.400000',
    afterTaxUsdKrwAmount: '73889',
    afterTaxTotalKrwAmount: '104430',
  },
  months: [
    {
      month: '2026-04',
      summary: {
        krwAmount: '36100',
        usdAmount: '64.000000',
        usdKrwAmount: '87350',
        totalKrwAmount: '123450',
        afterTaxKrwAmount: '30541',
        afterTaxUsdAmount: '54.400000',
        afterTaxUsdKrwAmount: '73889',
        afterTaxTotalKrwAmount: '104430',
      },
      items: [dividendItem()],
    },
  ],
  scheduled: { total: emptySummary, items: [] },
  ...overrides,
});

/** 지급 예정 배당 1건 (세전 9,870원) */
export const scheduledDividends = () => ({
  total: {
    ...emptySummary,
    krwAmount: '9870',
    totalKrwAmount: '9870',
    afterTaxKrwAmount: '8350',
    afterTaxTotalKrwAmount: '8350',
  },
  items: [
    dividendItem({
      securityId: 'KR7000660001',
      name: 'SK하이닉스',
      paymentDate: '2099-01-20',
      amount: '9870',
      krwAmount: '9870',
      taxAmount: '1520',
      afterTaxAmount: '8350',
      afterTaxKrwAmount: '8350',
    }),
  ],
});

export const forecastItem = (overrides: Partial<DividendForecastItem> = {}): DividendForecastItem => ({
  securityId: 'KR7005930003',
  symbol: '005930',
  name: '삼성전자',
  currency: 'KRW',
  type: 'PAID',
  paymentDate: '2026-12-18',
  exDividendDate: '2026-11-27',
  dividendPerShare: '361',
  quantity: '100',
  krwAmount: '36100',
  afterTaxKrwAmount: '30541',
  ...overrides,
});

/** 받음(12월 삼성전자) 36,100 / 확정(1월 리얼티 인컴) 20,000 / 추정(1월 SK하이닉스) 10,000 */
const forecastItems = () => [
  forecastItem(),
  forecastItem({
    securityId: 'US7561091049',
    symbol: 'O',
    name: '리얼티 인컴',
    currency: 'USD',
    type: 'CONFIRMED',
    paymentDate: '2027-01-14',
    dividendPerShare: '0.264000',
    quantity: '55',
    krwAmount: '20000',
    afterTaxKrwAmount: '17000',
  }),
  forecastItem({
    securityId: 'KR7000660001',
    symbol: '000660',
    name: 'SK하이닉스',
    type: 'ESTIMATED',
    paymentDate: '2027-01-15',
    exDividendDate: null,
    dividendPerShare: '375',
    quantity: '27',
    krwAmount: '10000',
    afterTaxKrwAmount: '8460',
  }),
];

const forecastSummary = (items: DividendForecastItem[]): DividendForecastSummary => {
  const sum = (list: DividendForecastItem[], key: 'krwAmount' | 'afterTaxKrwAmount' = 'krwAmount') =>
    String(list.reduce((total, i) => total + Number(i[key]), 0));
  return {
    paidKrwAmount: sum(items.filter((i) => i.type === 'PAID')),
    confirmedKrwAmount: sum(items.filter((i) => i.type === 'CONFIRMED')),
    estimatedKrwAmount: sum(items.filter((i) => i.type === 'ESTIMATED')),
    krwAmount: sum(items),
    afterTaxKrwAmount: sum(items, 'afterTaxKrwAmount'),
  };
};

/** 2026-12 ~ 2027-11 예상 배당. 합계는 items로 계산한다 (기본 항목: 세전 66,100 / 세후 56,001 / 세후 월평균 4,666) */
export const dividendForecast = (
  items: DividendForecastItem[] = forecastItems(),
  overrides: Partial<DividendForecastResponse> = {},
): DividendForecastResponse => {
  const months: DividendForecastMonth[] = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(2026, 11 + i, 1)).toISOString().slice(0, 7);
    const monthItems = items.filter((item) => item.paymentDate.startsWith(month));
    return { month, ...forecastSummary(monthItems), items: monthItems };
  });
  const total = forecastSummary(items);
  return {
    from: '2026-12',
    to: '2027-11',
    fromDate: '2026-12-01',
    toDate: '2027-11-30',
    months,
    total,
    afterTaxMonthlyAverage: String(Math.trunc(Number(total.afterTaxKrwAmount) / 12)),
    excludedSecurities: [],
    ...overrides,
  };
};

/** 배당 지표 종목: 연배당 6,000원, 원금 100,000원. 종가가 없어 평가금액·배당률은 null */
export const dividendMetricsItem = (overrides: Partial<DividendMetricsItem> = {}): DividendMetricsItem => ({
  securityId: 'KR7000001111',
  symbol: '000111',
  name: '손실종목',
  currency: 'KRW',
  quantity: '10',
  trailingPerShare: '600',
  paymentCount: 4,
  previousPerShare: '600',
  previousPaymentCount: 4,
  growthRate: null,
  growthBasis: 'TOTAL',
  annualDividend: '6000',
  krwAnnualDividend: '6000',
  krwPurchaseAmount: '100000',
  closingPrice: null,
  priceDate: null,
  krwEvaluationAmount: null,
  yieldOnCost: null,
  currentYield: null,
  ...overrides,
});

export const dividendMetrics = (items: DividendMetricsItem[] = []): DividendMetricsResponse => ({
  date: '2026-11-22',
  exchangeRate: null,
  exchangeRateDate: null,
  items,
  total: {
    krwAnnualDividend: '0',
    krwPurchaseAmount: '0',
    krwEvaluationAmount: '0',
    yieldOnCost: null,
    currentYield: null,
  },
});

export const monthlyBalance = (): MonthlyBalanceResponse => ({ from: '2026-01', to: '2026-11', months: [] });

/** 원금 100,000 · 기준금액 105,000 · 평가 110,000 → 평가손익 +5,000(+4.76%), 총수익 세전 +16,000원, 실제 원금 95,500원 대비 +16.75% / 세후 +14,500원, 실제 원금 95,500원 대비 +15.18% */
export const periodReturn = (overrides: Partial<PeriodReturnResponse> = {}): PeriodReturnResponse => ({
  from: '2026-01-01',
  to: '2026-11-22',
  exchangeRate: null,
  exchangeRateDate: null,
  startExchangeRate: null,
  startExchangeRateDate: null,
  evaluation: {
    items: [
      {
        securityId: 'KR7005930003',
        name: '삼성전자',
        currency: 'KRW',
        quantity: '10',
        startClosingPrice: '10500',
        startPriceDate: '2025-12-31',
        closingPrice: '11000',
        priceDate: '2026-11-21',
        usdPurchaseAmount: null,
        usdBaseAmount: null,
        usdEvaluationAmount: null,
        krwPurchaseAmount: '100000',
        krwBaseAmount: '105000',
        krwHeldBaseAmount: '105000',
        krwBoughtBaseAmount: '0',
        krwEvaluationAmount: '110000',
        profit: '5000',
        returnRate: '4.76',
      },
    ],
    total: {
      purchaseAmount: '100000',
      baseAmount: '105000',
      heldBaseAmount: '105000',
      boughtBaseAmount: '0',
      evaluationAmount: '110000',
      profit: '5000',
      returnRate: '4.76',
    },
  },
  dividend: {
    items: [
      {
        securityId: 'KR7005930003',
        name: '삼성전자',
        currency: 'KRW',
        usdAmount: null,
        krwAmount: '11000',
        afterTaxUsdAmount: null,
        afterTaxKrwAmount: '9500',
      },
    ],
    total: { usdAmount: '0', krwAmount: '11000', afterTaxUsdAmount: '0', afterTaxKrwAmount: '9500' },
  },
  total: {
    items: [
      {
        securityId: 'KR7005930003',
        name: '삼성전자',
        purchaseAmount: '100000',
        baseAmount: '105000',
        heldBaseAmount: '105000',
        boughtBaseAmount: '0',
        evaluationAmount: '110000',
        realizedProfit: '0',
        estimatedSaleCount: 0,
        missingSaleCount: 0,
        dividendAmount: '11000',
        principalAmount: '95500',
        profit: '16000',
        returnRate: '16.75',
        afterTaxDividendAmount: '9500',
        afterTaxPrincipalAmount: '95500',
        afterTaxProfit: '14500',
        afterTaxReturnRate: '15.18',
        // 첫 매수일부터의 세후 배당 누계 12,000 (기간 세후 배당 9,500보다 큼)
        cumulativeAfterTaxDividendAmount: '12000',
        cumulativePrincipalAmount: '88000',
        cumulativeDividendShare: '12.00',
        cumulativePrincipalShare: '88.00',
      },
    ],
    total: {
      purchaseAmount: '100000',
      baseAmount: '105000',
      heldBaseAmount: '105000',
      boughtBaseAmount: '0',
      evaluationAmount: '110000',
      realizedProfit: '0',
      estimatedSaleCount: 0,
      missingSaleCount: 0,
      dividendAmount: '11000',
      principalAmount: '95500',
      profit: '16000',
      returnRate: '16.75',
      afterTaxDividendAmount: '9500',
      afterTaxPrincipalAmount: '95500',
      afterTaxProfit: '14500',
      afterTaxReturnRate: '15.18',
      cumulativeAfterTaxDividendAmount: '12000',
      cumulativePrincipalAmount: '88000',
      cumulativeDividendShare: '12.00',
      cumulativePrincipalShare: '88.00',
    },
  },
  ...overrides,
});

/** 2026년 해외주식 양도세: 양도차익 4,000,000원 → 공제 2,500,000 · 과세표준 1,500,000 · 세액 330,000원 */
export const capitalGains = (overrides: Partial<CapitalGainsResponse> = {}): CapitalGainsResponse => ({
  year: 2026,
  items: [
    {
      securityId: 'US0378331005',
      symbol: 'AAPL',
      name: '애플',
      saleAmount: '9100000',
      acquisitionAmount: '5100000',
      gain: '4000000',
      saleCount: 3,
      estimatedSaleCount: 2,
      missingSaleCount: 1,
    },
  ],
  total: {
    saleAmount: '9100000',
    acquisitionAmount: '5100000',
    gain: '4000000',
    deduction: '2500000',
    taxBase: '1500000',
    estimatedTax: '330000',
    saleCount: 3,
    estimatedSaleCount: 2,
    missingSaleCount: 1,
  },
  ...overrides,
});

export const integratedBalance = (
  overrides: Partial<IntegratedBalanceResponse> = {},
): IntegratedBalanceResponse => ({
  items: [
    {
      securityId: 'KR7005930003',
      symbol: '005930',
      name: '삼성전자',
      currency: 'KRW',
      amount: '5',
      accountAmounts: [
        { accountId: 1, securityCompany: 'TOSS', accountType: 'NORMAL', amount: '3' },
        { accountId: 2, securityCompany: 'KIWOOM', accountType: 'ISA', amount: '2' },
      ],
      currentPrice: '71000',
      krwAveragePrice: '70000',
      usdAveragePrice: null,
      krwPurchaseAmount: '350000',
      usdPurchaseAmount: null,
      krwEvaluationAmount: '355000',
      usdEvaluationAmount: null,
      returnRate: '1.42',
    },
  ],
  krwTotal: { purchaseAmount: '350000', evaluationAmount: '355000', returnRate: '1.42' },
  usdTotal: {
    usdPurchaseAmount: '0',
    usdEvaluationAmount: '0',
    krwPurchaseAmount: '0',
    krwEvaluationAmount: '0',
    returnRate: '0.00',
  },
  total: { purchaseAmount: '350000', evaluationAmount: '355000', returnRate: '1.42' },
  exchangeRate: null,
  exchangeRateDate: null,
  ...overrides,
});

/** 보유 행의 매도 필드 */
export const heldSaleFields = {
  saleKind: null,
  salePrice: null,
  salePriceEstimated: false,
  saleExchangeRate: null,
  saleExchangeRateDate: null,
  realizedProfit: null,
  realizedKrwProfit: null,
  realizedReturnRate: null,
};

/** 판 행 하나: 2026-01-05에 70,000원에 산 3주를 2026-05-01에 80,000원(추정)에 팔아 +30,000원(+14.28%) */
export const soldPurchase = (
  overrides: Partial<PurchaseHistoryItem> = {},
): PurchaseHistoryItem => ({
  ...purchases().items[0],
  purchaseDate: '2026-01-05',
  basisDate: '2026-01-05',
  saleDate: '2026-05-01',
  saleKind: 'TRADE',
  salePrice: '80000',
  salePriceEstimated: true,
  realizedProfit: '30000',
  realizedKrwProfit: '30000',
  realizedReturnRate: '14.28',
  ...overrides,
});

export const purchases = (overrides: Partial<PurchaseHistoryResponse> = {}): PurchaseHistoryResponse => ({
  security: { id: 'KR7005930003', symbol: '005930', name: '삼성전자', currency: 'KRW' },
  amount: '5',
  accountAmounts: [
    { accountId: 1, securityCompany: 'TOSS', accountType: 'NORMAL', amount: '3' },
    { accountId: 2, securityCompany: 'KIWOOM', accountType: 'ISA', amount: '2' },
  ],
  items: [
    {
      purchaseDate: '2026-02-03',
      sequence: 1,
      accountId: 1,
      securityCompany: 'TOSS',
      accountType: 'NORMAL',
      amount: '3',
      price: '70000',
      purchaseAmount: '210000',
      basisDate: '2026-02-03',
      adjustedAmount: '3',
      adjustedPrice: '70000',
      saleDate: null,
      exchangeRate: null,
      exchangeRateDate: null,
      ...heldSaleFields,
    },
    {
      purchaseDate: '2026-03-04',
      sequence: 1,
      accountId: 2,
      securityCompany: 'KIWOOM',
      accountType: 'ISA',
      amount: '2',
      price: '70000',
      purchaseAmount: '140000',
      basisDate: '2026-03-04',
      adjustedAmount: '2',
      adjustedPrice: '70000',
      saleDate: null,
      exchangeRate: null,
      exchangeRateDate: null,
      ...heldSaleFields,
    },
  ],
  ...overrides,
});

/** 2026.05.04에 1주 → 3주로 분할한 종목의 분할 이력 */
export const stockSplits = (): StockSplit[] => [{ effectiveDate: '2026-05-04', ratioFrom: '1', ratioTo: '3' }];

/** 분할 전(2026-02-03) 토스 계좌에서 300,000원에 산 2주 → 지금 6주. 분할 뒤(2026-06-01) 산 키움 1주는 그대로 */
export const splitPurchases = (): PurchaseHistoryResponse => {
  const base = purchases();
  return {
    ...base,
    amount: '7',
    accountAmounts: [
      { ...base.accountAmounts[0], amount: '6' },
      { ...base.accountAmounts[1], amount: '1' },
    ],
    items: [
      {
        ...base.items[1],
        purchaseDate: '2026-06-01',
        basisDate: '2026-06-01',
        amount: '1',
        price: '110000',
        purchaseAmount: '110000',
        adjustedAmount: '1',
        adjustedPrice: '110000',
      },
      { ...base.items[0], amount: '2', price: '300000', purchaseAmount: '600000', adjustedAmount: '6', adjustedPrice: '100000' },
    ],
  };
};

/** 실제 원금·수익금·수익률을 서버처럼 계산 (실제 원금 = 원금 − 매매손익 − 세후 누적배당금, 수익금 = 평가 − 원금 + 매매손익 + 누적배당금) */
const realReturnOf = (
  purchase: number,
  evaluation: number,
  dividend: number,
  afterTaxDividend = dividend,
  realized = 0,
) => {
  const principal = purchase - realized - afterTaxDividend;
  const profit = evaluation - purchase + realized + dividend;
  return {
    principalAmount: String(principal),
    profit: String(profit),
    returnRate: principal > 0 ? (Math.trunc((profit / principal) * 10000) / 100).toFixed(2) : null,
  };
};

/**
 * GET /balance/monthly 이번 달 한 달치 (원금·평가금액·누적배당금은 항목 합).
 * 실제 원금·수익금·수익률은 주지 않으면 원금·평가금액·누적배당금으로 계산한다
 */
export const currentMonthBalance = (
  items: Array<Partial<MonthlyBalanceItem> & Pick<MonthlyBalanceItem, 'securityId' | 'name'>>,
  month = '2026-11',
): MonthlyBalanceResponse => {
  const full: MonthlyBalanceItem[] = items.map((i) => {
    const base = { purchaseAmount: '0', evaluationAmount: '0', dividendAmount: '0', realizedProfit: '0', ...i };
    const afterTax = base.afterTaxDividendAmount ?? base.dividendAmount;
    return {
      currency: 'KRW',
      quantity: '1',
      estimatedSaleCount: 0,
      missingSaleCount: 0,
      ...realReturnOf(
        Number(base.purchaseAmount),
        Number(base.evaluationAmount),
        Number(base.dividendAmount),
        Number(afterTax),
        Number(base.realizedProfit),
      ),
      ...base,
      afterTaxDividendAmount: afterTax,
    };
  });
  const sum = (
    key: 'purchaseAmount' | 'evaluationAmount' | 'dividendAmount' | 'afterTaxDividendAmount' | 'realizedProfit',
  ) =>
    full.reduce((acc, i) => acc + Number(i[key]), 0);
  return {
    from: month,
    to: month,
    months: [
      {
        month,
        date: `${month}-22`,
        total: {
          purchaseAmount: String(sum('purchaseAmount')),
          evaluationAmount: String(sum('evaluationAmount')),
          dividendAmount: String(sum('dividendAmount')),
          afterTaxDividendAmount: String(sum('afterTaxDividendAmount')),
          realizedProfit: String(sum('realizedProfit')),
          estimatedSaleCount: 0,
          missingSaleCount: 0,
          ...realReturnOf(
            sum('purchaseAmount'),
            sum('evaluationAmount'),
            sum('dividendAmount'),
            sum('afterTaxDividendAmount'),
            sum('realizedProfit'),
          ),
        },
        items: full,
      },
    ],
  };
};

/** 원천징수 프리랜서, 직종 경비율 자동 (계약은 taxReserveResponse의 contracts) */
export const taxReserveSetting = (overrides: Partial<TaxReserveSetting> = {}): TaxReserveSetting => ({
  businessType: 'FREELANCER',
  bookExpenses: '0',
  yellowUmbrella: '0',
  otherDeductions: '0',
  pensionSavings: '0',
  irpContribution: '0',
  otherTaxCredits: '0',
  hometownDonation: '0',
  paidNextMonth: false,
  occupation: 'DEVELOPER',
  businessStartYear: 2024,
  dependents: 1,
  previousYearRevenue: null,
  previousYearTax: null,
  expenseMode: 'RATE',
  startupReductionRate: 0,
  startupReductionStartYear: null,
  doubleEntryBookkeeping: false,
  electronicFiling: true,
  excludeNoBookkeepingPenalty: false,
  laborInsurance: false,
  otherFinancialIncome: '0',
  healthInsuranceType: null,
  ...overrides,
});

/** 기준경비율로 계산된 결과. 계약 2개(2026-01~06 월 370만, 2026-07~ 월 450만) 구간별 월 현금흐름이 periods에 있다. 화면에서 서로 헷갈리지 않게 겹치지 않는 금액을 쓰므로 세액이 계산식과 맞지 않을 수 있다 */
export const taxReserveResult = (overrides: Partial<TaxReserveResult> = {}): TaxReserveResult => ({
  taxRuleYear: new Date().getFullYear(),
  expenseRateYear: new Date().getFullYear(),
  months: 12,
  revenue: '49200000',
  industryCode: '722000',
  expenseMethod: 'STANDARD',
  expenseMethodReason: 'PREV_REVENUE_MISSING',
  simpleRate: '0.752',
  standardRate: '0.247',
  excessRate: null,
  multiplier: '2.8',
  simpleThreshold: '36000000',
  bookkeepingThreshold: '150000000',
  necessaryExpenses: '41001000',
  laborInsuranceYear: '0',
  incomeAmount: '42999000',
  pensionYear: '2160000',
  healthYear: '3000000',
  basicDeduction: '1500000',
  pensionDeduction: '2160000',
  yellowUmbrellaLimit: '6000000',
  yellowUmbrellaDeduction: '0',
  otherDeductions: '0',
  totalDeductions: '3660000',
  taxBase: '39339000',
  taxRate: '0.15',
  progressiveDeduction: '1260000',
  calculatedTax: '4640850',
  startupReductionApplied: false,
  startupReduction: '0',
  pensionCreditRate: '0.15',
  pensionCredit: '0',
  bookkeepingCredit: '0',
  standardCredit: '70000',
  electronicFilingCredit: '20000',
  hometownDonationCredit: '0',
  hometownDonationExpense: '0',
  decemberDeposit: null,
  otherTaxCredits: '0',
  totalTaxCredits: '90000',
  appliedTaxCredits: '90000',
  noBookkeepingPenalty: '0',
  determinedTax: '4550850',
  localTax: '455085',
  withheldTax: '2520000',
  withheldLocalTax: '252000',
  interimPrepayment: '0',
  mayPayment: '2030850',
  mayLocalPayment: '203085',
  reserveTotal: '2233935',
  reserveRate: '0.045',
  monthlyExpenses: '1234000',
  expensesByKind: [
    { kind: 'NATIONAL_PENSION', amount: '180000' },
    { kind: 'HEALTH_INSURANCE', amount: '250000' },
    { kind: 'LIVING', amount: '800000' },
    { kind: 'UTILITY', amount: '0' },
    { kind: 'FIXED', amount: '4000' },
    { kind: 'OTHER', amount: '0' },
  ],
  periods: [
    {
      start: '2026-01',
      end: '2026-06',
      months: 6,
      monthlyAmount: '3700000',
      monthlyDeposit: '3577900',
      monthlyReserve: '111000',
      monthlyVat: '0',
      monthlyLaborInsurance: '0',
      monthlyRemaining: '2232900',
    },
    {
      start: '2026-07',
      end: '2026-12',
      months: 6,
      monthlyAmount: '4500000',
      monthlyDeposit: '4351500',
      monthlyReserve: '135000',
      monthlyVat: '0',
      monthlyLaborInsurance: '0',
      monthlyRemaining: '2982500',
    },
  ],
  ...overrides,
});

/** 금융소득 연말 예상: 받은 배당 300만 + 예상 200만, 기준 이하라 추가 세금 0 */
export const taxReserveForecast = (
  overrides: Partial<TaxReserveFinancialIncomeForecast> = {},
): TaxReserveFinancialIncomeForecast => ({
  receivedAmount: '3000000',
  expectedAmount: '2000000',
  expectedBasis: 'FORECAST',
  otherAmount: '0',
  totalAmount: '5000000',
  foreignAmount: '1000000',
  domesticStockAmount: '0',
  highDividendAmount: '0',
  threshold: '20000000',
  exceedsThreshold: false,
  missingExchangeRate: false,
  additionalTax: {
    incomeTax: '0',
    localTax: '0',
    totalAmount: '0',
    reserveAmount: '0',
    remainingMonths: 5,
    monthlyReserve: '0',
    calculation: null,
    highDividendOption: null,
  },
  healthInsurance: null,
  ...overrides,
});

/** 2,000만 원을 넘은 연말 예상: 합계 3,210만 원과 추가 세금. 금액은 화면에서 서로 헷갈리지 않게 겹치지 않는 값이다 */
export const taxReserveForecastOver = (
  additionalTax: Partial<TaxReserveFinancialIncomeTax> = {},
): TaxReserveFinancialIncomeForecast =>
  taxReserveForecast({
    receivedAmount: '18000000',
    expectedAmount: '9100000',
    otherAmount: '5000000',
    totalAmount: '32100000',
    foreignAmount: '6000000',
    exceedsThreshold: true,
    additionalTax: {
      incomeTax: '610000',
      localTax: '61000',
      totalAmount: '671000',
      reserveAmount: '671000',
      remainingMonths: 5,
      monthlyReserve: '134200',
      calculation: {
        excessAmount: '12100000',
        excessDomesticStockAmount: '0',
        grossUpRate: '0.11',
        grossUpAmount: '0',
        dividendTaxCredit: '0',
        comprehensiveTaxBase: '51439000',
        comprehensiveTax: '9385360',
        separateTax: '9134850',
        method: 'COMPREHENSIVE',
        calculatedTax: '9385360',
        startupReduction: '0',
        appliedTaxCredits: '92000',
        foreignTaxPaid: '900000',
        foreignTaxCreditLimit: '750000',
        foreignTaxCredit: '750000',
        noBookkeepingPenalty: '0',
        determinedTax: '8543360',
        baseDeterminedTax: '4550850',
        domesticWithheldTax: '3654000',
      },
      highDividendOption: null,
      ...additionalTax,
    },
  });

/** 계약 한 건. 고용·산재보험료는 기본 0 */
export const taxReserveContract = (
  contract: Pick<TaxReserveContract, 'start' | 'end' | 'monthlyAmount'> & Partial<TaxReserveContract>,
): TaxReserveContract => ({ employmentInsurance: '0', industrialAccidentInsurance: '0', ...contract });

/** 그 연도 계약 두 건 (1~6월 370만, 7월~ 450만). 계약은 연도별로 저장되므로 연도 안의 월이다 */
export const taxReserveContracts = (year = new Date().getFullYear()): TaxReserveResponse['contracts'] => [
  taxReserveContract({ start: `${year}-01`, end: `${year}-06`, monthlyAmount: '3700000' }),
  taxReserveContract({ start: `${year}-07`, end: null, monthlyAmount: '4500000' }),
];

export const taxReserveResponse = (overrides: Partial<TaxReserveResponse> = {}): TaxReserveResponse => ({
  year: new Date().getFullYear(),
  occupations: [{ code: 'DEVELOPER', label: '개발자' }],
  setting: taxReserveSetting(),
  contracts: taxReserveContracts(overrides.year),
  expenses: [
    { name: '국민연금', kind: 'NATIONAL_PENSION', monthlyAmount: '180000', sortOrder: 0 },
    { name: '월세', kind: 'LIVING', monthlyAmount: '800000', sortOrder: 1 },
  ],
  result: taxReserveResult(),
  previousYearEstimatedTax: '1234567',
  previousYearContractRevenue: '84000000',
  financialIncome: { krwAmount: '5000000', threshold: '20000000', exceeds: false, missingExchangeRate: false },
  financialIncomeForecast: taxReserveForecast(),
  ...overrides,
});

const ZERO_BY_KIND: Record<MonthlyExpenseKind, string> = {
  NATIONAL_PENSION: '0',
  HEALTH_INSURANCE: '0',
  LIVING: '0',
  UTILITY: '0',
  FIXED: '0',
  OTHER: '0',
};

/** 월별 합계 한 줄. byKind에 준 종류만 값이 있고 나머지는 '0', total은 byKind의 합 */
export const expenseSummaryMonth = (
  month: string,
  byKind: Partial<Record<MonthlyExpenseKind, string>>,
): ExpenseSummaryMonth => ({
  month,
  total: String(Object.values(byKind).reduce((sum, v) => sum + Number(v), 0)),
  byKind: { ...ZERO_BY_KIND, ...byKind },
});

/** 가짜 지출 거래 합계: 2개월 (3월 고정비·생활비, 4월 생활비), 채우기 줄 3개 */
export const expenseSummaryResponse = (overrides: Partial<ExpenseSummaryResponse> = {}): ExpenseSummaryResponse => ({
  year: new Date().getFullYear(),
  monthCount: 2,
  months: [
    expenseSummaryMonth(`${new Date().getFullYear()}-03`, { FIXED: '700000', LIVING: '300000' }),
    expenseSummaryMonth(`${new Date().getFullYear()}-04`, { LIVING: '500000' }),
  ],
  fillItems: [
    { name: '월세', kind: 'FIXED', monthlyAmount: '350000' },
    { name: '생활비', kind: 'LIVING', monthlyAmount: '400000' },
  ],
  ...overrides,
});

export const expenseTransaction = (overrides: Partial<ExpenseTransaction> = {}): ExpenseTransaction => ({
  occurredAt: `${new Date().getFullYear()}-03-05T19:08:06`,
  sequence: 1,
  category: '주거/통신',
  subcategory: '월세',
  content: '가짜월세',
  amount: '700000',
  paymentMethod: '가짜은행',
  kind: 'FIXED',
  ...overrides,
});

/** 가짜 요청 기록 한 건 (id를 다르게 주면 여러 건) */
export const requestLogItem = (overrides: Partial<RequestLogItem> = {}): RequestLogItem => ({
  id: 100,
  requestedAt: '2026-12-18T01:02:03.000Z',
  ip: '203.0.113.7',
  userId: 7,
  method: 'GET',
  url: '/balance/integrated',
  status: 200,
  durationMs: 42,
  userAgent: 'Mozilla/5.0 (가짜 브라우저)',
  ...overrides,
});

/** 알림이 켜진 서버, 동의한 것 없음. admin이면 BATCH_FAILED가 함께 온다 */
export const notificationSettings = (
  overrides: Partial<NotificationSettingsResponse> = {},
  { admin = false } = {},
): NotificationSettingsResponse => {
  const types: NotificationType[] = ['EX_DIVIDEND', 'DIVIDEND_PAID', 'DIVIDEND_CUT'];
  if (admin) types.push('BATCH_FAILED');
  return {
    enabled: true,
    publicKey: 'AQID',
    types: types.map((type) => ({ type, agreed: false, agreedAt: null })),
    ...overrides,
  };
};
