import { MenuItem, TextField } from '@mui/material';
import type { MonthlyExpenseKind } from '../api/types';
import { EXPENSE_KINDS } from '../lib/taxReserve';

/** 지출 거래 한 줄의 종류 선택 (미리보기 표와 저장된 거래 목록에서 함께 쓴다) */
export function ExpenseKindSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: MonthlyExpenseKind;
  onChange: (kind: MonthlyExpenseKind) => void;
  /** 접근성 이름 (행마다 다르게 준다) */
  label: string;
  disabled?: boolean;
}) {
  return (
    <TextField
      select
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value as MonthlyExpenseKind)}
      disabled={disabled}
      sx={{ width: 120 }}
      slotProps={{ htmlInput: { 'aria-label': label } }}
    >
      {EXPENSE_KINDS.map((k) => (
        <MenuItem key={k.value} value={k.value}>
          {k.label}
        </MenuItem>
      ))}
    </TextField>
  );
}
