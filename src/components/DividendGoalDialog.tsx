import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { type KeyboardEvent, useState } from 'react';
import { useUpdateDividendGoal } from '../api/queries';
import { GOAL_MAX_DIGITS, toGoalAmount } from '../lib/dividendForecast';
import { isFieldEnter } from '../lib/keyboard';
import { useNotify } from './Notifier';
import { WonField } from './WonField';

/** 월 배당 목표 설정·수정. 열 때마다 새로 마운트해 현재 목표로 채운다 */
export function DividendGoalDialog({ current, onClose }: { current: string | null; onClose: () => void }) {
  const notify = useNotify();
  const update = useUpdateDividendGoal();
  const [input, setInput] = useState(current ?? '');
  const amount = toGoalAmount(input);

  const close = () => {
    if (!update.isPending) onClose();
  };

  const save = () => {
    if (!amount || update.isPending) return;
    update.mutate(
      { monthlyAmount: amount },
      {
        onSuccess: () => {
          notify('월 배당 목표를 저장했습니다.');
          onClose();
        },
      },
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!isFieldEnter(e)) return;
    e.preventDefault();
    save();
  };

  return (
    <Dialog open onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>월 배당 목표</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <WonField
            size="medium"
            label="한 달 목표 금액 (세후)"
            value={input}
            onValueChange={(v) => setInput(v.slice(0, GOAL_MAX_DIGITS))}
            onKeyDown={onKeyDown}
            autoFocus
            showFormatted
          />
          {update.error && (
            <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
              {update.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={close} color="inherit" disabled={update.isPending}>
          취소
        </Button>
        <Button variant="contained" onClick={save} disabled={!amount} loading={update.isPending}>
          저장
        </Button>
      </DialogActions>
    </Dialog>
  );
}
