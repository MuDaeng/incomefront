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
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import type { Dayjs } from 'dayjs';
import { useState, type ReactNode } from 'react';
import { useUpdateTaxReserve } from '../api/queries';
import type { TaxBusinessType, TaxExpenseMode, TaxReserveResponse } from '../api/types';
import {
  BUSINESS_TYPES,
  buildTaxReserveRequest,
  expenseRateRows,
  hasNoBookkeepingPenalty,
  sanitizeInt,
  serverFieldError,
  STARTUP_REDUCTION_RATES,
  toTaxReserveForm,
  validateTaxReserveForm,
  type TaxReserveForm,
  type TaxReserveFormErrors,
} from '../lib/taxReserve';
import { KeyValue } from './common';
import { useNotify } from './Notifier';
import { TaxReserveExpenseTable } from './TaxReserveExpenseTable';
import { WonField } from './WonField';

const NO_ERRORS: TaxReserveFormErrors = { fields: {}, expenses: {} };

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

/** 'YYYY-MM' 월 선택 (연·월만). 입력 도중의 잘못된 값도 그대로 들고 있다가 저장할 때 검사한다 */
function MonthField({
  label,
  value,
  onChange,
  error,
  clearable,
  disabled,
}: {
  label: string;
  value: Dayjs | null;
  onChange: (value: Dayjs | null) => void;
  error?: string;
  clearable?: boolean;
  disabled?: boolean;
}) {
  return (
    <DatePicker
      label={label}
      value={value}
      onChange={onChange}
      views={['year', 'month']}
      openTo="month"
      format="YYYY.MM"
      disabled={disabled}
      slotProps={{
        textField: { size: 'small', fullWidth: true, error: !!error, helperText: error },
        field: { clearable },
      }}
    />
  );
}

/**
 * 세금 적립 설정 폼: 수입, 직종, 경비, 감면·공제, 전년도 세액과 월 지출 항목을 한 번에 PUT /tax-reserve로 저장한다.
 * 설정이 없으면 빈 폼(기본값)에서 시작한다
 */
export function TaxReserveSettingsForm({ data, year }: { data: TaxReserveResponse; year: number }) {
  const notify = useNotify();
  const update = useUpdateTaxReserve();
  const [form, setForm] = useState<TaxReserveForm>(() =>
    toTaxReserveForm(data.setting, data.expenses, year, data.occupations[0]?.code ?? ''),
  );
  const [submitted, setSubmitted] = useState(false);
  const errors = submitted ? validateTaxReserveForm(form) : NO_ERRORS;
  const set = <K extends keyof TaxReserveForm>(key: K, value: TaxReserveForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const { result } = data;
  const contractEndError = errors.fields.contractEnd ?? serverFieldError(update.error, 'contractEnd') ?? undefined;
  const bookMode = form.expenseMode === 'BOOK';

  const save = () => {
    setSubmitted(true);
    const built = buildTaxReserveRequest(form);
    if (!built.ok) return;
    update.mutate(built.body, {
      onSuccess: (saved) => {
        setForm(toTaxReserveForm(saved.setting, saved.expenses, year, saved.occupations[0]?.code ?? ''));
        setSubmitted(false);
        notify('세금 적립 설정을 저장했습니다.');
      },
    });
  };

  const pending = update.isPending;

  return (
    <Stack spacing={2}>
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
          <Grid size={{ xs: 12, md: 4 }}>
            <WonField
              label="월 계약금 (공급가액)"
              value={form.monthlyAmount}
              onValueChange={(v) => set('monthlyAmount', v)}
              disabled={pending}
              error={!!errors.fields.monthlyAmount}
              helperText={errors.fields.monthlyAmount}
              showFormatted
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <MonthField
              label="계약 시작 월"
              value={form.contractStart}
              onChange={(v) => set('contractStart', v)}
              error={errors.fields.contractStart}
              disabled={pending}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <MonthField
              label="계약 종료 월 (비우면 종료 미정)"
              value={form.contractEnd}
              onChange={(v) => set('contractEnd', v)}
              error={contractEndError}
              disabled={pending}
              clearable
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
              helperText="단순경비율 적용 여부 판정에 쓰입니다. 비우면 미입력으로 봅니다."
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
                  저장된 설정 기준입니다.
                </Typography>
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                저장하면 적용 업종코드와 경비율이 여기에 표시됩니다.
              </Typography>
            )}
            {result && hasNoBookkeepingPenalty(result) && (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                장부를 쓰지 않아 무기장가산세(산출세액의 20%)가 붙습니다. 간편장부를 쓰면 줄일 수 있습니다
              </Alert>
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
        </Box>
      </Section>

      <Section title="월 지출 항목">
        <TaxReserveExpenseTable
          rows={form.expenses}
          onChange={(rows) => set('expenses', rows)}
          errors={errors}
          disabled={pending}
        />
      </Section>

      {update.error && (
        <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
          {update.error.message}
        </Alert>
      )}
      {submitted && !update.error && Object.keys(errors.fields).length + Object.keys(errors.expenses).length > 0 && (
        <Alert severity="warning">입력을 확인해 주세요.</Alert>
      )}
      <Box>
        <Button variant="contained" onClick={save} disabled={pending}>
          저장
        </Button>
      </Box>
    </Stack>
  );
}
