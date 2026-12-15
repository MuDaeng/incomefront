import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import {
  Button,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import type { MonthlyExpenseKind } from '../api/types';
import {
  EXPENSE_KINDS,
  moveItem,
  newExpenseRow,
  type ExpenseRow,
  type TaxReserveFormErrors,
} from '../lib/taxReserve';
import { WonField } from './WonField';

/**
 * 좁은 화면(md 미만)에서는 네 칸이 한 줄에 들어가지 않아 입력값이 가려진다.
 * 행을 두 줄 격자로 바꿔 윗줄에 이름·버튼, 아랫줄에 종류·월 금액을 둔다.
 */
const rowSx = {
  display: { xs: 'grid', md: 'table-row' },
  gridTemplateColumns: '130px minmax(0, 1fr) auto',
  gridTemplateAreas: '"name name actions" "kind amount amount"',
  gap: 1,
  py: { xs: 1.5, md: 0 },
  borderBottom: { xs: 1, md: 0 },
  borderColor: { xs: 'divider' },
} as const;

const cellSx = (gridArea: string) =>
  ({
    gridArea,
    verticalAlign: 'top',
    p: { xs: 0, md: '6px 16px' },
    borderBottom: { xs: 0, md: 1 },
    borderColor: { md: 'divider' },
  }) as const;

/** 월 지출 항목 편집 표: 행 추가·삭제·위/아래 이동. 순서가 저장 순서(sortOrder)가 된다 */
export function TaxReserveExpenseTable({
  rows,
  onChange,
  errors,
  disabled,
}: {
  rows: ExpenseRow[];
  onChange: (rows: ExpenseRow[]) => void;
  errors: TaxReserveFormErrors;
  disabled?: boolean;
}) {
  const update = (key: number, patch: Partial<Omit<ExpenseRow, 'key'>>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <Stack spacing={1.5}>
      <Typography variant="body2" color="text.secondary">
        국민연금은 소득공제에, 건강보험료는 장부 모드일 때 필요경비에 자동 반영됩니다.
      </Typography>
      {rows.length > 0 && (
        <TableContainer>
          <Table size="small" sx={{ display: { xs: 'block', md: 'table' } }}>
            <TableHead sx={{ display: { xs: 'none', md: 'table-header-group' } }}>
              <TableRow>
                <TableCell>이름</TableCell>
                <TableCell sx={{ width: 140 }}>종류</TableCell>
                <TableCell sx={{ width: 200 }}>월 금액</TableCell>
                <TableCell align="right" sx={{ width: 130 }} />
              </TableRow>
            </TableHead>
            <TableBody sx={{ display: { xs: 'block', md: 'table-row-group' } }}>
              {rows.map((row, i) => {
                const rowErrors = errors.expenses[row.key];
                const n = i + 1;
                return (
                  <TableRow key={row.key} sx={rowSx}>
                    <TableCell sx={cellSx('name')}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="이름"
                        value={row.name}
                        onChange={(e) => update(row.key, { name: e.target.value })}
                        disabled={disabled}
                        error={!!rowErrors?.name}
                        helperText={rowErrors?.name}
                        slotProps={{ htmlInput: { 'aria-label': `지출 ${n} 이름`, maxLength: 50 } }}
                      />
                    </TableCell>
                    <TableCell sx={cellSx('kind')}>
                      <TextField
                        select
                        size="small"
                        fullWidth
                        value={row.kind}
                        onChange={(e) => update(row.key, { kind: e.target.value as MonthlyExpenseKind })}
                        disabled={disabled}
                        slotProps={{ htmlInput: { 'aria-label': `지출 ${n} 종류` } }}
                      >
                        {EXPENSE_KINDS.map((k) => (
                          <MenuItem key={k.value} value={k.value}>
                            {k.label}
                          </MenuItem>
                        ))}
                      </TextField>
                    </TableCell>
                    <TableCell sx={cellSx('amount')}>
                      <WonField
                        value={row.monthlyAmount}
                        onValueChange={(monthlyAmount) => update(row.key, { monthlyAmount })}
                        disabled={disabled}
                        error={!!rowErrors?.monthlyAmount}
                        helperText={rowErrors?.monthlyAmount}
                        slotProps={{ htmlInput: { 'aria-label': `지출 ${n} 월 금액` } }}
                      />
                    </TableCell>
                    <TableCell align="right" sx={{ ...cellSx('actions'), whiteSpace: 'nowrap' }}>
                      <Tooltip title="위로">
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`지출 ${n} 위로 이동`}
                            disabled={disabled || i === 0}
                            onClick={() => onChange(moveItem(rows, i, -1))}
                          >
                            <ArrowUpward fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="아래로">
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`지출 ${n} 아래로 이동`}
                            disabled={disabled || i === rows.length - 1}
                            onClick={() => onChange(moveItem(rows, i, 1))}
                          >
                            <ArrowDownward fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="삭제">
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`지출 ${n} 삭제`}
                            disabled={disabled}
                            onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
                          >
                            <DeleteOutline fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {errors.expenseList && (
        <Typography variant="body2" color="error">
          {errors.expenseList}
        </Typography>
      )}
      <div>
        <Button size="small" startIcon={<Add />} disabled={disabled} onClick={() => onChange([...rows, newExpenseRow()])}>
          항목 추가
        </Button>
      </div>
    </Stack>
  );
}
