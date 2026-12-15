import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import { Button, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import type { Dayjs } from 'dayjs';
import {
  CONTRACT_MAX,
  contractMonthBounds,
  hasLaborInsuranceBase,
  laborInsuranceOf,
  newContractRow,
  type ContractRow,
  type TaxReserveFormErrors,
} from '../lib/taxReserve';
import { WonField } from './WonField';

/**
 * 'YYYY-MM' 월 선택 (연·월만). year의 1~12월만 고를 수 있고, 값이 비어 있어도 달력은 그 연도로 열린다.
 * 입력 도중의 잘못된 값(연도 밖 월 포함)도 그대로 들고 있다가 저장할 때 검사한다
 */
function MonthField({
  label,
  value,
  onChange,
  error,
  clearable,
  disabled,
  year,
}: {
  label: string;
  value: Dayjs | null;
  onChange: (value: Dayjs | null) => void;
  error?: string;
  clearable?: boolean;
  disabled?: boolean;
  year: number;
}) {
  const bounds = contractMonthBounds(year);
  return (
    <DatePicker
      label={label}
      value={value}
      onChange={onChange}
      referenceDate={bounds.minDate}
      minDate={bounds.minDate}
      maxDate={bounds.maxDate}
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
 * year의 계약 목록 편집: 기간(시작 월~종료 월, 비우면 그해 12월까지)마다 월 계약금이 다를 수 있다.
 * 최소 1행, 최대 20행. 서버로는 배열 순서대로 보낸다.
 * laborInsurance가 켜져 있으면 행마다 본인 부담 고용·산재보험료(월) 칸과, 월 계약금으로 두 칸을 채우는 "자동 계산" 버튼이 더 보인다
 */
export function TaxReserveContractList({
  year,
  rows,
  onChange,
  errors,
  disabled,
  laborInsurance,
}: {
  year: number;
  rows: ContractRow[];
  onChange: (rows: ContractRow[]) => void;
  errors: Pick<TaxReserveFormErrors, 'contracts' | 'contractList'>;
  disabled?: boolean;
  laborInsurance: boolean;
}) {
  const update = (key: number, patch: Partial<Omit<ContractRow, 'key'>>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">
        기간마다 월 계약금이 다르면 계약을 나눠 입력하세요. 기간이 겹치면 안 됩니다. {year}년 안의 월만
        고를 수 있고, 계약은 연도별로 저장됩니다.
      </Typography>
      {rows.map((row, i) => {
        const rowErrors = errors.contracts[row.key];
        const n = i + 1;
        return (
          <Grid container spacing={1.5} key={row.key} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, sm: 4, md: 3 }}>
              <MonthField
                label={`계약 ${n} 시작 월`}
                value={row.start}
                onChange={(start) => update(row.key, { start })}
                error={rowErrors?.start}
                disabled={disabled}
                year={year}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4, md: 4 }}>
              <MonthField
                label={`계약 ${n} 종료 월 (비우면 그해 12월까지)`}
                value={row.end}
                onChange={(end) => update(row.key, { end })}
                error={rowErrors?.end}
                disabled={disabled}
                year={year}
                clearable
              />
            </Grid>
            <Grid size={{ xs: 10, sm: 3, md: 4 }}>
              <WonField
                label={`계약 ${n} 월 계약금 (공급가액)`}
                value={row.monthlyAmount}
                onValueChange={(monthlyAmount) => update(row.key, { monthlyAmount })}
                disabled={disabled}
                error={!!rowErrors?.monthlyAmount}
                helperText={rowErrors?.monthlyAmount}
                showFormatted
              />
            </Grid>
            <Grid size={{ xs: 2, sm: 1 }} sx={{ textAlign: 'right' }}>
              <Tooltip title="삭제">
                <span>
                  <IconButton
                    size="small"
                    aria-label={`계약 ${n} 삭제`}
                    disabled={disabled || rows.length <= 1}
                    onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
                    sx={{ mt: 0.5 }}
                  >
                    <DeleteOutline fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Grid>
            {laborInsurance && (
              <>
                <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                  <WonField
                    label={`계약 ${n} 고용보험 (월)`}
                    value={row.employmentInsurance}
                    onValueChange={(employmentInsurance) => update(row.key, { employmentInsurance })}
                    disabled={disabled}
                    error={!!rowErrors?.employmentInsurance}
                    helperText={rowErrors?.employmentInsurance}
                    showFormatted
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                  <WonField
                    label={`계약 ${n} 산재보험 (월)`}
                    value={row.industrialAccidentInsurance}
                    onValueChange={(industrialAccidentInsurance) => update(row.key, { industrialAccidentInsurance })}
                    disabled={disabled}
                    error={!!rowErrors?.industrialAccidentInsurance}
                    helperText={rowErrors?.industrialAccidentInsurance}
                    showFormatted
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 12, md: 4 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    aria-label={`계약 ${n} 보험료 자동 계산`}
                    disabled={disabled || !hasLaborInsuranceBase(row.monthlyAmount)}
                    onClick={() => update(row.key, laborInsuranceOf(row.monthlyAmount))}
                    sx={{ mt: 0.5 }}
                  >
                    자동 계산
                  </Button>
                </Grid>
              </>
            )}
          </Grid>
        );
      })}
      {errors.contractList && (
        <Typography variant="body2" color="error">
          {errors.contractList}
        </Typography>
      )}
      <div>
        <Button
          size="small"
          startIcon={<Add />}
          disabled={disabled || rows.length >= CONTRACT_MAX}
          onClick={() => onChange([...rows, newContractRow()])}
        >
          계약 추가
        </Button>
      </div>
    </Stack>
  );
}
