import { Checkbox, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import type { MonthlyExpenseKind } from '../api/types';
import { expenseCategoryLabel, type ExpenseImportRow } from '../lib/expenseImport';
import { formatKrw, formatOccurredAt } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { ExpenseKindSelect } from './ExpenseKindSelect';

/**
 * 엑셀 업로드 미리보기의 거래 표 (제외 체크·종류 선택). 월별 표와 "기타 확인" 카드가 같은 상태를 넘겨 쓰므로
 * 한쪽에서 바꾸면 다른 쪽도 바로 같아진다. 행 key와 접근성 이름은 파일의 행 번호(`row`)다
 */
export function ExpensePreviewTable({
  rows,
  excluded,
  onToggleExcluded,
  onChangeKind,
  label,
  maxHeight,
}: {
  rows: readonly ExpenseImportRow[];
  excluded: ReadonlySet<number>;
  onToggleExcluded: (row: number, checked: boolean) => void;
  onChangeKind: (row: number, kind: MonthlyExpenseKind) => void;
  /** 표의 접근성 이름 */
  label: string;
  maxHeight: number;
}) {
  return (
    <TableContainer sx={{ maxHeight }}>
      <Table size="small" stickyHeader aria-label={label}>
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox">제외</TableCell>
            <TableCell>날짜·시간</TableCell>
            <TableCell>내용</TableCell>
            <TableCell>분류</TableCell>
            <TableCell>결제수단</TableCell>
            <TableCell align="right">금액</TableCell>
            <TableCell>종류</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const isExcluded = excluded.has(r.row);
            return (
              <TableRow key={r.row} hover sx={{ opacity: isExcluded ? 0.45 : 1 }}>
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={isExcluded}
                    onChange={(e) => onToggleExcluded(r.row, e.target.checked)}
                    slotProps={{ input: { 'aria-label': `${r.row}행 제외` } }}
                  />
                </TableCell>
                <TableCell sx={numericSx}>{formatOccurredAt(r.occurredAt)}</TableCell>
                <TableCell>{r.content || '-'}</TableCell>
                <TableCell>{expenseCategoryLabel(r)}</TableCell>
                <TableCell>{r.paymentMethod || '-'}</TableCell>
                <TableCell align="right" sx={numericSx}>
                  {formatKrw(r.amount)}
                </TableCell>
                <TableCell>
                  <ExpenseKindSelect
                    value={r.kind}
                    onChange={(kind) => onChangeKind(r.row, kind)}
                    label={`${r.row}행 종류`}
                    disabled={isExcluded}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
