import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { Dayjs } from 'dayjs';
import { useState } from 'react';
import { useRegisterTaxFreeDividend } from '../api/queries';
import { TAX_FREE_MEMO_MAX, taxFreeRangeLabel, validateTaxFreeDividend } from '../lib/taxFreeDividends';
import { useNotify } from './Notifier';
import { SecuritySearch, type SecurityOption } from './SecuritySearch';

const ISO = 'YYYY-MM-DD';

/**
 * 감액배당(비과세) 기간 등록 (POST /admin/tax-free-dividends). 국내 종목만, 배당 기준일 기준.
 * 같은 종목·시작일이 이미 있으면 마지막일·메모를 덮어쓴다
 */
export function RegisterTaxFreeDividendDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notify = useNotify();
  const register = useRegisterTaxFreeDividend();
  const [security, setSecurity] = useState<SecurityOption | null>(null);
  const [from, setFrom] = useState<Dayjs | null>(null);
  const [to, setTo] = useState<Dayjs | null>(null);
  const [memo, setMemo] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const fromIso = from?.isValid() ? from.format(ISO) : null;
  const toIso = to?.isValid() ? to.format(ISO) : null;
  const error = validateTaxFreeDividend({ currency: security?.currency ?? null, from: fromIso, to: toIso, memo });
  // 해외 종목은 고르자마자 안내 (다른 항목은 등록을 눌렀을 때 보여 준다)
  const shownError = submitted || security?.currency === 'USD' ? error : null;

  const reset = () => {
    setSecurity(null);
    setFrom(null);
    setTo(null);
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
    if (error || !security || !fromIso) return;
    const trimmedMemo = memo.trim();
    register.mutate(
      {
        securityId: security.id,
        from: fromIso,
        ...(toIso ? { to: toIso } : {}),
        ...(trimmedMemo ? { memo: trimmedMemo } : {}),
      },
      {
        onSuccess: () => {
          notify(`${security.name} ${taxFreeRangeLabel(fromIso, toIso)}을 비과세로 지정했습니다.`);
          reset();
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>감액배당(비과세) 기간 등록</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <DialogContentText>
            배당 기준일이 이 기간 안인 배당은 모든 계좌에서 세금 0으로 계산합니다. 국내 종목만 지정할 수 있고, 같은
            종목·시작일이 이미 있으면 마지막 기준일과 메모를 덮어씁니다.
          </DialogContentText>
          <SecuritySearch value={security} onChange={setSecurity} disabled={register.isPending} autoFocus />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <DatePicker
              label="시작 기준일"
              value={from}
              onChange={setFrom}
              format="YYYY.MM.DD"
              disabled={register.isPending}
              slotProps={{ textField: { fullWidth: true, required: true } }}
            />
            <DatePicker
              label="마지막 기준일 (비우면 끝 없음)"
              value={to}
              onChange={setTo}
              minDate={from ?? undefined}
              format="YYYY.MM.DD"
              disabled={register.isPending}
              slotProps={{ textField: { fullWidth: true }, field: { clearable: true } }}
            />
          </Stack>
          <TextField
            label="메모"
            placeholder="예: 자본준비금 감액배당 2026~2030"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            disabled={register.isPending}
            helperText={`${memo.trim().length}/${TAX_FREE_MEMO_MAX}`}
            slotProps={{ htmlInput: { maxLength: TAX_FREE_MEMO_MAX } }}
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
