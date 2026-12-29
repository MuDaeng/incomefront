import { Card, CardContent, Grid, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { PageHeader } from '../components/common';
import { DepositItemsForm } from '../components/DepositItemsForm';
import { DepositResultSection } from '../components/DepositResultSection';
import { WonField } from '../components/WonField';
import {
  loadDepositForm,
  monthsError,
  principalError,
  saveDepositForm,
  simulateDeposits,
  type DepositItem,
  type DepositSimulatorForm,
} from '../lib/depositSimulator';
import { sanitizeInt } from '../lib/numberInput';

/**
 * 예금 시뮬레이터: 같은 돈을 예금·RP·파킹통장·채권·배당주에 넣었을 때의 세후 손익을 비교한다.
 * 화면에서 계산하며 입력은 이 브라우저(localStorage)에만 저장한다. 서버는 배당주의 보유 종목 목록에만 쓴다
 */
export function DepositSimulatorPage() {
  const [form, setForm] = useState(loadDepositForm);
  const update = (patch: Partial<DepositSimulatorForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    saveDepositForm(next);
  };
  const changeItems = (items: DepositItem[]) =>
    // 기준 항목을 지웠으면 첫 항목을 기준으로 삼는다
    update({ items, baseId: items.some((item) => item.id === form.baseId) ? form.baseId : items[0].id });

  const principalProblem = principalError(form.principal);
  const monthsProblem = monthsError(form.months);

  return (
    <>
      <PageHeader
        title="예금 시뮬레이터"
        subtitle="같은 돈을 예금, RP, 파킹통장, 채권, 배당주에 넣으면 세금을 떼고 얼마를 더 버는지 비교합니다."
      />
      <Stack spacing={3}>
        <Card>
          <CardContent>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <WonField
                  label="넣을 금액"
                  value={form.principal}
                  onValueChange={(principal) => update({ principal })}
                  showFormatted
                  error={!!principalProblem}
                  helperText={principalProblem ?? undefined}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="비교 기간"
                  value={form.months}
                  onChange={(e) => update({ months: sanitizeInt(e.target.value, 3) })}
                  error={!!monthsProblem}
                  helperText={monthsProblem}
                  slotProps={{
                    htmlInput: { inputMode: 'numeric' },
                    input: { endAdornment: <InputAdornment position="end">개월</InputAdornment> },
                  }}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>
        <DepositItemsForm items={form.items} onChange={changeItems} />
        <DepositResultSection
          results={simulateDeposits(form)}
          months={Number(form.months)}
          baseId={form.baseId}
          onBaseChange={(baseId) => update({ baseId })}
        />
        <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'keep-all' }}>
          처음 채워진 금리는 예시이니 실제 상품의 금리로 바꾸세요. 과세 항목은 이자를 받을 때마다 15.4%를 떼고, 남은 돈을 같은 금리로 다시 넣는다고
          가정합니다. 채권은 액면가로 사서 가격이 변하지 않는다고 보며, 매매차익과 수수료는 계산하지 않습니다. 입력은 이 브라우저에만 저장됩니다.
        </Typography>
      </Stack>
    </>
  );
}
