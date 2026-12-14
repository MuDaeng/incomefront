import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { useExpenseSummary } from '../api/queries';
import { expenseRowsFromFillItems, EXPENSE_MAX, type ExpenseRow } from '../lib/taxReserve';

/**
 * 월 지출 항목 위의 "거래내역으로 채우기": 선택 연도의 지출 거래내역(GET /expense-transactions/summary)으로
 * 월 지출 행을 바꿔 채운다. 확인 창을 거치고, 저장은 하지 않는다 (사용자가 고친 뒤 저장 버튼으로 저장).
 * 그 연도 거래내역이 없거나 채울 항목이 없으면 비활성이고 이유를 툴팁으로 알린다
 */
export function TaxReserveExpenseFill({
  year,
  onFill,
  disabled,
}: {
  year: number;
  onFill: (rows: ExpenseRow[]) => void;
  disabled?: boolean;
}) {
  const { data, isLoading, error } = useExpenseSummary(year);
  const [open, setOpen] = useState(false);

  const reason = isLoading
    ? '지출 거래내역을 불러오는 중입니다.'
    : error
      ? '지출 거래내역을 불러오지 못했습니다.'
      : !data || data.monthCount === 0
        ? `${year}년 지출 거래내역이 없습니다. "지출 내역" 메뉴에서 뱅크샐러드 파일을 먼저 올려 주세요.`
        : data.fillItems.length === 0
          ? `${year}년 거래내역에 월 지출로 채울 항목이 없습니다.`
          : null;
  const dropped = data ? Math.max(0, data.fillItems.length - EXPENSE_MAX) : 0;

  const fill = () => {
    if (!data) return;
    onFill(expenseRowsFromFillItems(data.fillItems).rows);
    setOpen(false);
  };

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
      <Tooltip title={reason ?? ''} disableHoverListener={!reason} disableFocusListener={!reason} disableTouchListener={!reason}>
        <span>
          <Button variant="outlined" size="small" disabled={disabled || !!reason} onClick={() => setOpen(true)}>
            거래내역으로 채우기
          </Button>
        </span>
      </Tooltip>
      <Typography variant="body2" color="text.secondary">
        {year}년 지출 거래내역의 월평균으로 아래 항목을 채웁니다.
      </Typography>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>거래내역으로 채우기</DialogTitle>
        <DialogContent>
          <Stack spacing={1}>
            <DialogContentText>
              {`지금 월 지출 항목을 ${year}년 거래내역 월평균(${data?.monthCount ?? 0}개월)으로 바꿉니다.`}
            </DialogContentText>
            <DialogContentText>
              지금 입력한 항목은 사라지고 {Math.min(data?.fillItems.length ?? 0, EXPENSE_MAX)}개 항목으로 채워집니다. 서버에는 저장하지
              않으니, 금액을 고친 뒤 아래 저장 버튼을 눌러 저장하세요.
              {dropped > 0 && ` 항목이 ${EXPENSE_MAX}개를 넘어 뒤의 ${dropped}개는 채우지 않습니다.`}
            </DialogContentText>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button variant="contained" onClick={fill}>
            바꾸기
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
