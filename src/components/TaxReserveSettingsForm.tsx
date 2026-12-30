import ExpandMore from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid';
import { useState, type ReactNode } from 'react';
import { useUpdateTaxReserve } from '../api/queries';
import type { TaxBusinessType, TaxExpenseMode, TaxHealthInsuranceType, TaxReserveResponse } from '../api/types';
import {
  BUSINESS_TYPES,
  buildTaxReserveRequest,
  copyTaxReserveForm,
  expenseRateRows,
  hasNoBookkeepingPenalty,
  isDoubleEntryEstimate,
  hasTaxReserveInput,
  HEALTH_INSURANCE_TYPES,
  serverContractErrors,
  STARTUP_REDUCTION_RATES,
  toTaxReserveForm,
  validateTaxReserveForm,
  type TaxReserveForm,
  type TaxReserveFormErrors,
} from '../lib/taxReserve';
import { sanitizeInt } from '../lib/numberInput';
import { formatKrw } from '../lib/format';
import { KeyValue } from './common';
import { PreviousYearFill } from './PreviousYearFill';
import { useNotify } from './Notifier';
import { TaxReserveContractList } from './TaxReserveContractList';
import { TaxReserveCopyPrevious } from './TaxReserveCopyPrevious';
import { TaxReserveExpenseFill } from './TaxReserveExpenseFill';
import { TaxReserveExpenseTable } from './TaxReserveExpenseTable';
import { WonField } from './WonField';

const NO_ERRORS: TaxReserveFormErrors = { fields: {}, expenses: {}, contracts: {} };

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {description}
          </Typography>
        )}
        <Box sx={{ mt: 2 }}>{children}</Box>
      </CardContent>
    </Card>
  );
}

/**
 * 세금 적립 설정 폼: 수입, 직종, 경비, 감면·공제, 전년도 세액과 월 지출 항목을 한 번에 PUT /tax-reserve로 저장한다.
 * 설정과 월 지출은 year(선택한 연도) 것만 다루고, 그 연도에 저장한 설정이 없으면 빈 폼(기본값)에서 시작한다.
 * 부모가 연도마다 key를 달리 줘서 연도를 바꾸면 폼을 그 연도 응답으로 다시 채운다
 */
export function TaxReserveSettingsForm({ data, year }: { data: TaxReserveResponse; year: number }) {
  const notify = useNotify();
  const update = useUpdateTaxReserve();
  const [form, setForm] = useState<TaxReserveForm>(() =>
    toTaxReserveForm(data.setting, data.contracts, data.expenses, year, data.occupations[0]?.code ?? ''),
  );
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateTaxReserveForm(form, year) : NO_ERRORS;
  // 고치면 이전 저장 시도의 서버 오류는 지운다 (행이 바뀌면 오류 위치가 어긋나므로)
  const set = <K extends keyof TaxReserveForm>(key: K, value: TaxReserveForm[K]) => {
    if (update.isError) update.reset();
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const { result } = data;
  // 화면 검사 오류가 우선, 서버만 거절한 계약 오류는 해당 행·칸에 보인다
  const serverContracts = serverContractErrors(update.error, form.contracts);
  const contractErrors = {
    contracts: { ...serverContracts.contracts, ...errors.contracts },
    contractList: errors.contractList ?? serverContracts.contractList,
  };
  const bookMode = form.expenseMode === 'BOOK';
  const estimatedPreviousTax = data.previousYearEstimatedTax;
  const contractRevenue = data.previousYearContractRevenue;
  // 연말 예상을 모르는 서버(배포 전)는 입력값을 저장하지 못하므로 칸을 숨긴다
  const supportsOtherIncome = data.financialIncomeForecast !== undefined;
  // 설정이 없으면 setting이 null이라, 늘 함께 오는 예상 보험료 필드로 지원 여부를 본다
  const supportsHealthInsurance = data.financialIncomeForecast?.healthInsurance !== undefined;
  // 설정이 있으면 그 필드로, 없으면 결과의 새 필드로 본다. 둘 다 없으면 알 수 없으므로 보여 주고 보낸다 (옛 서버는 모르는 키를 버린다)
  const supportsPaidNextMonth = data.setting
    ? data.setting.paidNextMonth !== undefined
    : !result || result.decemberDeposit !== undefined;

  const save = () => {
    setSubmitted(true);
    const built = buildTaxReserveRequest(form, year);
    if (!built.ok) return;
    // 입력칸을 보이지 않는 서버에는 보내지 않는다 (생략하면 저장값 유지)
    if (!supportsOtherIncome) delete built.body.otherFinancialIncome;
    if (!supportsHealthInsurance) delete built.body.healthInsuranceType;
    if (!supportsPaidNextMonth) delete built.body.paidNextMonth;
    update.mutate(built.body, {
      onSuccess: (saved) => {
        setForm(toTaxReserveForm(saved.setting, saved.contracts, saved.expenses, year, saved.occupations[0]?.code ?? ''));
        setSubmitted(false);
        notify('세금 적립 설정을 저장했습니다.');
      },
    });
  };

  const pending = update.isPending;

  const copyPrevious = (previous: TaxReserveResponse) => {
    const copied = copyTaxReserveForm(previous, data, year);
    if (!copied) return;
    update.reset();
    setSubmitted(false);
    setForm(copied);
  };

  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h2">
        {year}년 설정
      </Typography>
      {!data.setting && (
        <TaxReserveCopyPrevious
          year={year}
          hasInput={hasTaxReserveInput(form, year, data.occupations[0]?.code ?? '')}
          onCopy={copyPrevious}
          disabled={pending}
        />
      )}
      <Section title="1. 수입">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <ToggleButtonGroup
              exclusive
              size="small"
              color="primary"
              value={form.businessType}
              onChange={(_, v: TaxBusinessType | null) => v && set('businessType', v)}
              disabled={pending}
              aria-label="사업자 유형"
            >
              {BUSINESS_TYPES.map((t) => (
                <ToggleButton key={t.value} value={t.value} sx={{ px: 2 }}>
                  {t.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Grid>
          {supportsPaidNextMonth && form.businessType === 'FREELANCER' && (
            <Grid size={{ xs: 12 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={form.paidNextMonth}
                    onChange={(e) => set('paidNextMonth', e.target.checked)}
                    disabled={pending}
                  />
                }
                label="일한 다음 달에 대금을 받음"
              />
              <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
                12월분을 다음 해 1월에 받으면 다음 해 원천징수율로 계산합니다.
              </Typography>
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.laborInsurance}
                  onChange={(e) => set('laborInsurance', e.target.checked)}
                  disabled={pending}
                />
              }
              label="특수고용(노무제공자) 고용·산재보험료를 계약업체가 떼고 입금"
            />
            <Typography variant="body2" color="text.secondary" sx={{ ml: 4 }}>
              지급명세서의 본인 부담 월 보험료를 계약마다 입력하세요. 장부 모드에서는 필요경비에 들어갑니다. 자동 계산은
              소프트웨어기술자 기준(고용노동부고시 제2026-46호)이며, 명세서와 다르면 직접 고치세요.
            </Typography>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TaxReserveContractList
              year={year}
              rows={form.contracts}
              onChange={(rows) => set('contracts', rows)}
              errors={contractErrors}
              disabled={pending}
              laborInsurance={form.laborInsurance}
            />
          </Grid>
        </Grid>
      </Section>

      <Section title="2. 직종">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              select
              size="small"
              fullWidth
              label="직종"
              value={form.occupation}
              onChange={(e) => set('occupation', e.target.value)}
              disabled={pending}
              error={!!errors.fields.occupation}
              helperText={errors.fields.occupation}
            >
              {data.occupations.map((o) => (
                <MenuItem key={o.code} value={o.code}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              size="small"
              fullWidth
              label="개업 연도"
              value={form.businessStartYear}
              onChange={(e) => set('businessStartYear', sanitizeInt(e.target.value))}
              disabled={pending}
              error={!!errors.fields.businessStartYear}
              helperText={errors.fields.businessStartYear}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <WonField
              label="직전연도 수입금액 (선택)"
              value={form.previousYearRevenue}
              onValueChange={(v) => set('previousYearRevenue', v)}
              disabled={pending}
              helperText="경비를 빼기 전 매출 기준입니다(세금계산서 사업자는 부가세 제외 공급가액, 원천징수 프리랜서는 원천징수 전 지급액). 단순경비율 적용 여부 판정에 쓰이며, 비우면 미입력으로 봅니다."
            />
            <PreviousYearFill
              label="전년도 계약으로 불러오기"
              value={contractRevenue}
              availableText={(v) => `${year - 1}년 계약 수입 ${formatKrw(v)} (채운 뒤 저장해야 반영됩니다)`}
              unavailableText={`${year - 1}년 계약이 없어 불러올 수 없습니다.`}
              onFill={(v) => set('previousYearRevenue', v)}
              disabled={pending}
            />
          </Grid>
        </Grid>
      </Section>

      <Section title="3. 경비">
        <RadioGroup
          row
          value={form.expenseMode}
          onChange={(e) => set('expenseMode', e.target.value as TaxExpenseMode)}
          aria-label="경비 처리 방식"
        >
          <FormControlLabel value="RATE" control={<Radio disabled={pending} />} label="직종 경비율 자동" />
          <FormControlLabel value="BOOK" control={<Radio disabled={pending} />} label="장부" />
        </RadioGroup>
        {bookMode ? (
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <WonField
                label="연 실제 경비"
                value={form.bookExpenses}
                onValueChange={(v) => set('bookExpenses', v)}
                disabled={pending}
                showFormatted
              />
              <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'keep-all' }}>
                건강보험료, 고용·산재보험료, 고향사랑기부금은 앱이 따로 빼므로 여기에 넣지 마세요.
              </Typography>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={form.doubleEntryBookkeeping}
                    onChange={(e) => set('doubleEntryBookkeeping', e.target.checked)}
                    disabled={pending}
                  />
                }
                label="복식부기 기장세액공제"
              />
            </Grid>
          </Grid>
        ) : (
          <Box sx={{ mt: 1 }}>
            {result && result.expenseMethod !== 'BOOK' ? (
              <Stack spacing={0.5} sx={{ maxWidth: 420 }}>
                {expenseRateRows(result).map((row) => (
                  <KeyValue key={row.label} label={row.label} value={row.value} />
                ))}
                <Typography variant="caption" color="text.secondary">
                  {year}년에 저장된 설정 기준입니다.
                </Typography>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                저장하면 적용 업종코드와 경비율이 여기에 표시됩니다.
              </Typography>
            )}
            <FormControlLabel
              sx={{ mt: 1 }}
              control={
                <Checkbox
                  checked={form.excludeNoBookkeepingPenalty}
                  onChange={(e) => set('excludeNoBookkeepingPenalty', e.target.checked)}
                  disabled={pending}
                />
              }
              label="무기장가산세 제외 (소규모사업자 등 가산세가 없다고 판단할 때)"
            />
            {result && isDoubleEntryEstimate(result) ? (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                복식부기의무자가 장부 없이 신고하면 신고하지 않은 것으로 봅니다. 무신고가산세가 더 크면 무기장가산세 대신 붙고,
                청년창업감면도 받지 못할 수 있습니다. 이 계산에는 들어 있지 않으니 복식부기 장부로 신고하는 것이 안전합니다.
              </Alert>
            ) : (
              result &&
              !form.excludeNoBookkeepingPenalty &&
              hasNoBookkeepingPenalty(result) && (
                <Alert severity="warning" sx={{ mt: 1.5 }}>
                  장부를 쓰지 않아 무기장가산세(산출세액의 20%)가 붙습니다. 간편장부를 쓰면 줄일 수 있습니다
                </Alert>
              )
            )}
          </Box>
        )}
      </Section>

      <Section title="4. 감면·공제">
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              select
              size="small"
              fullWidth
              label="청년창업감면율"
              value={form.startupReductionRate}
              onChange={(e) => set('startupReductionRate', Number(e.target.value))}
              disabled={pending}
            >
              {STARTUP_REDUCTION_RATES.map((rate) => (
                <MenuItem key={rate} value={rate}>
                  {rate === 0 ? '없음 (0%)' : `${rate}%`}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              size="small"
              fullWidth
              label="감면 시작 연도"
              value={form.startupReductionStartYear}
              onChange={(e) => set('startupReductionStartYear', sanitizeInt(e.target.value))}
              disabled={pending || form.startupReductionRate === 0}
              error={!!errors.fields.startupReductionStartYear}
              helperText={errors.fields.startupReductionStartYear}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              size="small"
              fullWidth
              label="기본공제 인원 (본인 포함)"
              value={form.dependents}
              onChange={(e) => set('dependents', sanitizeInt(e.target.value, 2))}
              disabled={pending}
              error={!!errors.fields.dependents}
              helperText={errors.fields.dependents}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.electronicFiling}
                  onChange={(e) => set('electronicFiling', e.target.checked)}
                  disabled={pending}
                />
              }
              label="전자신고"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <WonField
              label="노란우산공제 납입액 (연)"
              value={form.yellowUmbrella}
              onValueChange={(v) => set('yellowUmbrella', v)}
              disabled={pending}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <WonField
              label="기타 소득공제 (연)"
              value={form.otherDeductions}
              onValueChange={(v) => set('otherDeductions', v)}
              disabled={pending}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <WonField
              label="기타 세액공제 (연)"
              value={form.otherTaxCredits}
              onValueChange={(v) => set('otherTaxCredits', v)}
              disabled={pending}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <WonField
              label="고향사랑기부금 (연)"
              value={form.hometownDonation}
              onValueChange={(v) => set('hometownDonation', v)}
              disabled={pending}
              helperText="10만 원까지는 전액 공제(지방소득세 포함). 넘는 금액은 장부 신고면 필요경비로 처리하고, 경비율 신고면 반영하지 않습니다. 일반 기부금은 사업소득만 있는 추계신고자는 공제되지 않습니다."
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <WonField
              label="연금저축 납입액 (연)"
              value={form.pensionSavings}
              onValueChange={(v) => set('pensionSavings', v)}
              disabled={pending}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <WonField
              label="IRP 납입액 (연)"
              value={form.irpContribution}
              onValueChange={(v) => set('irpContribution', v)}
              disabled={pending}
            />
          </Grid>
        </Grid>
        <Accordion disableGutters variant="outlined" sx={{ mt: 2 }}>
          <AccordionSummary expandIcon={<ExpandMore />}>청년창업감면 요건 안내</AccordionSummary>
          <AccordionDetails>
            <Typography variant="body2" color="text.secondary">
              청년창업중소기업 세액감면: 창업 당시 만 15~34세(병역 기간 최대 6년 제외), 수도권과밀억제권역 밖 100%·안
              50%, 최초 소득 발생 연도부터 5년, 감면 대상 업종이어야 함(940909 인적용역 프리랜서는 대상이 아님 → 업종코드
              확인), 사업자등록 필요
            </Typography>
          </AccordionDetails>
        </Accordion>
      </Section>

      <Section title="5. 전년도 종합소득세 결정세액 (선택)">
        <Box sx={{ maxWidth: 360 }}>
          <WonField
            label="전년도 종소세 결정세액"
            value={form.previousYearTax}
            onValueChange={(v) => set('previousYearTax', v)}
            disabled={pending}
            helperText="11월 중간예납(전년도 결정세액의 1/2) 계산에 쓰입니다. 비우면 0원으로 봅니다."
          />
          <PreviousYearFill
            label="전년도 계산 결과 불러오기"
            value={estimatedPreviousTax}
            availableText={(v) => `${year - 1}년 추정 결정세액 ${formatKrw(v)} (채운 뒤 저장해야 반영됩니다)`}
            unavailableText={`${year - 1}년 설정이나 계약이 없어 불러올 수 없습니다.`}
            onFill={(v) => set('previousYearTax', v)}
            disabled={pending}
          />
        </Box>
      </Section>

      {supportsOtherIncome && (
        <Section title="6. 이자·배당 (선택)">
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <WonField
                label="그 밖의 이자·배당 (연간, 세전)"
                value={form.otherFinancialIncome}
                onValueChange={(v) => set('otherFinancialIncome', v)}
                disabled={pending}
                helperText="예금 이자처럼 앱에 없는 금융소득의 1년 합계입니다. 앱에 등록한 종목의 배당은 자동으로 더하니 넣지 마세요."
              />
            </Grid>
            {supportsHealthInsurance && (
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  select
                  size="small"
                  fullWidth
                  label="건강보험 가입 유형"
                  value={form.healthInsuranceType}
                  onChange={(e) => set('healthInsuranceType', e.target.value as TaxHealthInsuranceType | '')}
                  disabled={pending}
                  helperText="금융소득 때문에 늘어나는 건강보험료를 계산할 때 씁니다."
                  slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
                >
                  <MenuItem value="">선택 안 함</MenuItem>
                  {HEALTH_INSURANCE_TYPES.map((t) => (
                    <MenuItem key={t.value} value={t.value}>
                      {t.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            )}
          </Grid>
        </Section>
      )}

      <Section title="월 지출 항목">
        <Stack spacing={2}>
          <TaxReserveExpenseFill year={year} onFill={(rows) => set('expenses', rows)} disabled={pending} />
          <TaxReserveExpenseTable
            rows={form.expenses}
            onChange={(rows) => set('expenses', rows)}
            errors={errors}
            disabled={pending}
          />
        </Stack>
      </Section>

      {update.error && (
        <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
          {update.error.message}
        </Alert>
      )}
      {submitted && !update.error && Object.keys(errors.fields).length + Object.keys(errors.expenses).length + Object.keys(errors.contracts).length > 0 && (
        <Alert severity="warning">입력을 확인해 주세요.</Alert>
      )}
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
        <Button variant="contained" onClick={save} disabled={pending}>
          저장
        </Button>
        <Typography variant="body2" color="text.secondary">
          {year}년 설정으로 저장됩니다.
        </Typography>
      </Stack>
    </Stack>
  );
}
