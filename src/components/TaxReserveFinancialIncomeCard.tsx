import ExpandMore from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import type { ReactNode } from 'react';
import type {
  ExpectedDividendBasis,
  TaxReserveFinancialIncomeForecast,
  TaxReserveHealthInsurance,
  TaxReserveHighDividendOption,
  TaxReserveResponse,
} from '../api/types';
import { formatKrw, formatPercent, toNumber } from '../lib/format';
import { financialIncomeRows, financialIncomeShare, financialIncomeTaxRows } from '../lib/taxReserve';
import { KeyValue } from './common';

const BASIS_NOTE: Record<ExpectedDividendBasis, (year: number) => string> = {
  FORECAST: () => '예상 배당은 공시와 지난 지급 기록으로 추정한 값입니다.',
  ANNOUNCED: (year) => `${year}년은 공시된 배당만 더했습니다.`,
  FORECAST_FAILED: () => '배당을 추정하지 못해 공시된 배당만 더했습니다. 실제보다 적을 수 있습니다.',
  NONE: () => '지난 연도는 받은 배당과 직접 입력한 금액만 더했습니다.',
};

/** KeyValue의 결론 줄 금액 */
function Strong({ children }: { children: ReactNode }) {
  return (
    <Box component="span" sx={{ fontWeight: 700 }}>
      {children}
    </Box>
  );
}

/** 눌러야 펼쳐지는 세부 내용 */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Accordion disableGutters variant="outlined" sx={{ mt: 1.5 }}>
      <AccordionSummary expandIcon={<ExpandMore />}>{title}</AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}

const BETTER_CHOICE_LABEL: Record<TaxReserveHighDividendOption['betterChoice'], string> = {
  APPLY: '전부 신청',
  NOT_APPLY: '신청 안 함',
  SAME: '같음',
};

/** 고배당기업 배당 분리과세를 신청하지 않을 때와 전부 신청할 때의 추가 세금 비교 */
function HighDividendComparison({ notApplied, option }: { notApplied: string; option: TaxReserveHighDividendOption }) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
        고배당기업 분리과세 비교 (추가 세금, 추정)
      </Typography>
      <KeyValue label="신청 안 함" value={formatKrw(notApplied)} />
      <KeyValue label="전부 신청" value={formatKrw(option.totalAmount)} />
      <KeyValue label="차이" value={formatKrw(Math.abs(toNumber(option.difference)))} />
      <KeyValue label="유리한 쪽" value={<Strong>{BETTER_CHOICE_LABEL[option.betterChoice]}</Strong>} />
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>
        '전부 신청'과 '신청 안 함'만 비교합니다. 신청은 5월 종합소득세 신고 때 직접 해야 합니다. 위의 추가 세금과 모을
        금액은 신청하지 않은 기준입니다.
      </Typography>
    </Box>
  );
}

/** 추가 세금 추정의 한계. 고배당 비교를 모르는 서버(배포 전)는 반영하지 않는 것이 더 많다 */
function TaxLimits({ reflectsDividendRules }: { reflectsDividendRules: boolean }) {
  if (!reflectsDividendRules) {
    return (
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
        반영하지 않은 것: 배당가산·배당세액공제, 고배당기업 배당 분리과세, 건강보험료. 추정치이니 신고 전에 홈택스에서
        확인하세요.
      </Typography>
    );
  }
  return (
    <>
      <Fold title="추가 세금 계산의 한계">
        <Typography variant="body2" color="text.secondary">
          직접 입력한 이자·배당은 배당세액공제 대상이 아닙니다.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          고배당기업 분리과세는 관리자가 등록한 종목만 계산합니다.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          해외 배당은 현지에서 15%를 낸 것으로 봅니다.
        </Typography>
      </Fold>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
        추정치이니 신고 전에 홈택스에서 확인하세요.
      </Typography>
    </>
  );
}

/** 제목·기준 대비 비율·합계·진행 막대 */
function Frame({
  title,
  amount,
  threshold,
  exceeds,
  summary,
  children,
}: {
  title: string;
  amount: string;
  threshold: string;
  exceeds: boolean;
  /** 합계와 진행 막대 사이 */
  summary: ReactNode;
  children: ReactNode;
}) {
  const { percent, barPercent } = financialIncomeShare(amount, threshold);
  return (
    <Card>
      <CardContent>
        <Stack
          direction="row"
          useFlexGap
          sx={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 1 }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          <Chip size="small" label={`기준 ${formatKrw(threshold)} 대비 ${formatPercent(percent)}`} />
        </Stack>
        <Typography variant="h5" sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}>
          {formatKrw(amount)}
        </Typography>
        {summary}
        <LinearProgress
          variant="determinate"
          value={barPercent}
          color={exceeds ? 'warning' : 'primary'}
          sx={{ mt: 1.5, height: 8, borderRadius: 4 }}
          aria-label="금융소득 기준 대비"
        />
        {children}
      </CardContent>
    </Card>
  );
}

function MissingRateAlert() {
  return (
    <Alert severity="info" sx={{ mt: 1.5 }}>
      환율이 없는 배당이 있어 합계가 작게 나올 수 있습니다.
    </Alert>
  );
}

/** 2,000만 원을 넘을 때: 추가 세금, 더 모을 금액, 계산 근거. 계산하지 못했으면 이유를 알린다 */
function AdditionalTax({ forecast, hasSetting }: { forecast: TaxReserveFinancialIncomeForecast; hasSetting: boolean }) {
  const tax = forecast.additionalTax;
  if (!tax) {
    return (
      <Alert severity="info" sx={{ mt: 1.5 }}>
        {hasSetting
          ? '이 연도와 겹치는 계약을 저장하면 추가 세금을 계산합니다.'
          : '설정을 저장하면 추가 세금을 계산합니다.'}
      </Alert>
    );
  }
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
        추가 세금 (추정)
      </Typography>
      <KeyValue label="소득세" value={formatKrw(tax.incomeTax)} />
      <KeyValue label="지방소득세" value={formatKrw(tax.localTax)} />
      <KeyValue label="합계" value={formatKrw(tax.totalAmount)} />
      <Box sx={{ mt: 1, pt: 1, borderTop: 1, borderColor: 'divider' }}>
        <KeyValue label="추가로 모을 금액" value={<Strong>{formatKrw(tax.reserveAmount)}</Strong>} />
        {tax.monthlyReserve !== null && (
          <KeyValue label={`한 달에 (${tax.remainingMonths}개월)`} value={formatKrw(tax.monthlyReserve)} />
        )}
      </Box>
      <Typography variant="body2" sx={{ mt: 1 }}>
        위의 월 적립액과 월 남는 돈에는 이 금액이 들어 있지 않습니다.
      </Typography>
      {toNumber(tax.reserveAmount) < toNumber(tax.totalAmount) && (
        <Typography variant="body2" color="text.secondary">
          5월 환급 예상액으로 먼저 낼 수 있는 만큼은 모을 금액에서 뺐습니다.
        </Typography>
      )}
      {tax.highDividendOption && (
        <HighDividendComparison notApplied={tax.totalAmount} option={tax.highDividendOption} />
      )}
      {tax.calculation && (
        <Fold title="추가 세금 계산 근거">
          {financialIncomeTaxRows(tax.calculation, tax.incomeTax).map((row) => (
            <KeyValue key={row.label} label={row.label} value={row.value} />
          ))}
        </Fold>
      )}
      <TaxLimits reflectsDividendRules={tax.highDividendOption !== undefined} />
    </Box>
  );
}

/** 금융소득 때문에 늘어나는 1년 건강보험료. null은 가입 유형을 고르지 않았을 때만 안내하고, 그 밖에는 숨긴다 */
function HealthInsurance({ increase, hasType }: { increase: TaxReserveHealthInsurance | null; hasType: boolean }) {
  if (!increase && hasType) return null;
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
        늘어나는 건강보험료 (추정)
      </Typography>
      {!increase ? (
        <Typography variant="body2" color="text.secondary">
          가입 유형을 골라 저장하면 계산합니다.
        </Typography>
      ) : !increase.exceedsThreshold ? (
        <Typography variant="body2" color="text.secondary">
          금융소득이 1,000만 원 이하라 늘지 않는 것으로 계산했습니다.
        </Typography>
      ) : (
        <>
          <Box sx={{ maxWidth: 420 }}>
            <KeyValue label="1년 예상 증가액" value={<Strong>{formatKrw(increase.totalAmount)}</Strong>} />
            <KeyValue label="건강보험료" value={formatKrw(increase.healthInsurance)} />
            <KeyValue label="장기요양보험료" value={formatKrw(increase.longTermCare)} />
            <KeyValue label="반영 기간" value={`${increase.appliedFrom} ~ ${increase.appliedTo}`} />
            <KeyValue label="적용 요율" value={`${increase.rateYear}년`} />
          </Box>
          <Typography variant="body2" sx={{ mt: 1 }}>
            월 적립액에는 이 금액이 들어 있지 않습니다.
          </Typography>
          <Fold title="건강보험료 계산의 한계">
            <Typography variant="body2" color="text.secondary">
              재산보험료, 세대원 소득, 피부양자 자격은 계산하지 않습니다.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              고배당기업 분리과세를 신청한 배당도 넣어 계산했지만, 실제로 부과할지는 확정되지 않았습니다.
            </Typography>
          </Fold>
        </>
      )}
    </Box>
  );
}

/** 연말 예상: 받은 배당 + 앞으로 받을 배당 + 직접 입력 = 합계, 2,000만 원까지 남은 금액과 추가 세금 */
function ForecastCard({
  forecast,
  year,
  hasSetting,
  hasHealthInsuranceType,
}: {
  forecast: TaxReserveFinancialIncomeForecast;
  year: number;
  hasSetting: boolean;
  hasHealthInsuranceType: boolean;
}) {
  const gap = Math.abs(toNumber(forecast.threshold) - toNumber(forecast.totalAmount));
  return (
    <Frame
      title={`${year}년 금융소득${forecast.expectedBasis === 'NONE' ? '' : ' 연말 예상'} (세전)`}
      amount={forecast.totalAmount}
      threshold={forecast.threshold}
      exceeds={forecast.exceedsThreshold}
      summary={
        <Box sx={{ mt: 1, maxWidth: 420 }}>
          {financialIncomeRows(forecast).map((row) => (
            <KeyValue key={row.label} label={row.label} value={row.value} />
          ))}
          <KeyValue label="= 합계" value={<Strong>{formatKrw(forecast.totalAmount)}</Strong>} />
        </Box>
      }
    >
      <Typography variant="body2" sx={{ mt: 1 }}>
        {forecast.exceedsThreshold ? `2,000만 원을 ${formatKrw(gap)} 넘었습니다.` : `2,000만 원까지 ${formatKrw(gap)} 남았습니다.`}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p">
        배당은 일반 계좌의 과세 배당만 더합니다. {BASIS_NOTE[forecast.expectedBasis]?.(year)}
      </Typography>
      {forecast.missingExchangeRate && <MissingRateAlert />}
      {forecast.exceedsThreshold && (
        <>
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            2,000만 원을 넘으면 사업소득과 합산 과세되어 세금이 늘 수 있습니다.
          </Alert>
          <AdditionalTax forecast={forecast} hasSetting={hasSetting} />
        </>
      )}
      {forecast.healthInsurance !== undefined && (
        <HealthInsurance increase={forecast.healthInsurance} hasType={hasHealthInsuranceType} />
      )}
    </Frame>
  );
}

/**
 * 금융소득이 종합과세 기준(2,000만 원)에 얼마나 다가갔는지. 연말 예상(financialIncomeForecast)이 있으면 그것을,
 * 없으면(배포 전 서버) 지급·공시된 배당 합계(financialIncome)를 보인다
 */
export function TaxReserveFinancialIncomeCard({ data }: { data: TaxReserveResponse }) {
  const { financialIncome: financial, financialIncomeForecast: forecast, year } = data;
  if (forecast) {
    return (
      <ForecastCard
        forecast={forecast}
        year={year}
        hasSetting={data.setting !== null}
        hasHealthInsuranceType={!!data.setting?.healthInsuranceType}
      />
    );
  }
  return (
    <Frame
      title={`${year}년 금융소득 (과세 배당, 세전)`}
      amount={financial.krwAmount}
      threshold={financial.threshold}
      exceeds={financial.exceeds}
      summary={
        <Typography variant="caption" color="text.secondary">
          지급 예정 배당 포함, 일반 계좌의 과세 배당만 합산합니다.
        </Typography>
      }
    >
      {financial.exceeds && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          금융소득이 2,000만 원을 넘어 사업소득과 합산 과세되어 세금이 늘 수 있습니다(이 계산에는 반영되지 않음)
        </Alert>
      )}
      {financial.missingExchangeRate && <MissingRateAlert />}
    </Frame>
  );
}
