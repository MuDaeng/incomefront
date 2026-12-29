import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useRegisterHighDividendCompany } from '../api/queries';
import {
  defaultHighDividendYear,
  HIGH_DIVIDEND_MEMO_MAX,
  HIGH_DIVIDEND_YEARS,
  validateHighDividendCompany,
} from '../lib/highDividend';
import { useNotify } from './Notifier';
import { SecuritySearch, type SecurityOption } from './SecuritySearch';

/**
 * 고배당기업 등록 (POST /admin/high-dividend-companies). 국내 개별주식만, 배당 지급 연도 기준.
 * 같은 종목·연도가 이미 있으면 메모를 덮어쓴다
 */
export function RegisterHighDividendDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const register = useRegisterHighDividendCompany();
  const [security, setSecurity] = useState<SecurityOption | null>(null);
  const [year, setYear] = useState(() => defaultHighDividendYear(dayjs().year()));
  const [memo, setMemo] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const error = validateHighDividendCompany({ currency: security?.currency ?? null, memo });
  // 해외 종목은 고르자마자 안내 (다른 항목은 등록을 눌렀을 때 보여 준다)
  const shownError = submitted || security?.currency === 'USD' ? error : null;

  const reset = () => {
    setSecurity(null);
    setYear(defaultHighDividendYear(dayjs().year()));
    setMemo('');
    setSubmitted(false);
    register.reset();
  };

  const close = () => {
    if (register.isPending) return;
    reset();
    onClose();
  };

  const submit = () => {
    setSubmitted(true);
    if (error || !security) return;
    const trimmedMemo = memo.trim();
    register.mutate(
      { securityId: security.id, year, ...(trimmedMemo ? { memo: trimmedMemo } : {}) },
      {
        onSuccess: () => {
          notify(`${security.name}을(를) ${year}년 고배당기업으로 등록했습니다.`);
          reset();
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>고배당기업 등록</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <DialogContentText>
            국내 개별주식만 등록할 수 있습니다(ETF·리츠 제외). 같은 종목·연도가 이미 있으면 메모를 덮어씁니다.
          </DialogContentText>
          <SecuritySearch value={security} onChange={setSecurity} disabled={register.isPending} autoFocus />
          <TextField
            select
            label="배당 지급 연도"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            disabled={register.isPending}
          >
            {HIGH_DIVIDEND_YEARS.map((y) => (
              <MenuItem key={y} value={y}>
                {y}년
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="메모"
            placeholder="예: 2026-03-20 공시"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            disabled={register.isPending}
            helperText={`${memo.trim().length}/${HIGH_DIVIDEND_MEMO_MAX}`}
            slotProps={{ htmlInput: { maxLength: HIGH_DIVIDEND_MEMO_MAX } }}
          />
          {shownError && <Alert severity="warning">{shownError}</Alert>}
          {register.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {register.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} color="inherit" disabled={register.isPending}>
          취소
        </Button>
        <Button
          variant="contained"
          onClick={submit}
          loading={register.isPending}
          disabled={security?.currency === 'USD'}
        >
          등록
        </Button>
      </DialogActions>
    </Dialog>
  );
}
