import Add from '@mui/icons-material/Add';
import ContentCopy from '@mui/icons-material/ContentCopy';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
} from '@mui/material';
import { useDividendMetrics } from '../api/queries';
import type { DividendMetricsItem } from '../api/types';
import { DEPOSIT_COLORS } from '../lib/chart';
import {
  changeItemType,
  cycleError,
  DEPOSIT_TYPE_LABELS,
  DEPOSIT_TYPES,
  DIVIDEND_CYCLES,
  fillFromHolding,
  growthRateError,
  MAX_ITEMS,
  newDepositItem,
  nextItemId,
  rateError,
  sanitizeGrowthRate,
  sanitizeRate,
  type CycleUnit,
  type DepositItem,
  type DepositType,
  type StockMarket,
} from '../lib/depositSimulator';
import { sanitizeInt } from '../lib/numberInput';

interface Props {
  items: DepositItem[];
  onChange: (items: DepositItem[]) => void;
}

interface Holdings {
  items: DividendMetricsItem[];
  /** 고를 종목이 없는 이유(불러오는 중·실패·없음)나 채우는 값 안내 */
  help: string;
}

/**
 * 예금 시뮬레이터의 비교 항목 목록: 항목마다 종류, 이름, 금리, 만기(지급 주기), 비과세 여부를 고른다.
 * 배당주는 보유 종목(선택), 배당률, 배당 주기, 주가 상승률, 국내/미국을 고른다. 보유 종목은 배당주 항목이 있을 때만 조회한다
 */
export function DepositItemsForm({ items, onChange }: Props) {
  const freeId = nextItemId(items);
  const hasStock = items.some((item) => item.type === 'STOCK');
  const metrics = useDividendMetrics(undefined, hasStock);
  const holdings: Holdings = {
    items: metrics.data?.items ?? [],
    help: metrics.error
      ? '보유 종목을 불러오지 못했습니다. 직접 입력하세요.'
      : !metrics.data
        ? '보유 종목을 불러오는 중입니다.'
        : metrics.data.items.length === 0
          ? '보유 종목이 없습니다. 직접 입력하세요.'
          : '고르면 현재가 기준 배당률을 채웁니다.',
  };
  const update = (next: DepositItem) => onChange(items.map((item) => (item.id === next.id ? next : item)));
  const add = (item: DepositItem, after?: DepositItem) => {
    const index = after ? items.indexOf(after) + 1 : items.length;
    onChange([...items.slice(0, index), item, ...items.slice(index)]);
  };

  return (
    <Card>
      <CardHeader
        title="비교 항목"
        subheader={`최대 ${MAX_ITEMS}개. 복제하면 과세 여부만 반대로 바꿔 바로 비교할 수 있습니다.`}
        slotProps={{ title: { variant: 'h6' } }}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          {hasStock && (
            <Alert severity="warning" sx={{ wordBreak: 'keep-all' }}>
              배당주는 주가가 떨어지면 원금을 잃을 수 있어 예금과 같은 상품이 아닙니다. 배당률과 주가 상승률이 계속 같다고 보고,
              받은 세후 배당으로 같은 주식을 다시 삽니다. 매도할 때의 세금·수수료와 환율 변화는 계산하지 않습니다.
            </Alert>
          )}
          {items.map((item, index) => (
            <DepositItemRow
              key={item.id}
              item={item}
              holdings={holdings}
              number={index + 1}
              onChange={update}
              onCopy={
                freeId === null ? undefined : () => add({ ...item, id: freeId, taxFree: !item.taxFree }, item)
              }
              onDelete={items.length === 1 ? undefined : () => onChange(items.filter((it) => it.id !== item.id))}
            />
          ))}
          <Box>
            <Button
              startIcon={<Add />}
              disabled={freeId === null}
              onClick={() => freeId !== null && add(newDepositItem(freeId, 'DEPOSIT'))}
            >
              항목 추가
            </Button>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** 끝에 %가 붙는 비율 입력 칸. 입력 정리는 onValueChange에서 한다 */
function PercentField({
  label,
  value,
  onValueChange,
  error,
  helperText,
  inputMode,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  error: boolean;
  helperText: string | null;
  inputMode?: 'decimal';
}) {
  return (
    <TextField
      fullWidth
      size="small"
      label={label}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      error={error}
      helperText={helperText}
      slotProps={{
        htmlInput: { inputMode },
        input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
      }}
    />
  );
}

function DepositItemRow({
  item,
  holdings,
  number,
  onChange,
  onCopy,
  onDelete,
}: {
  item: DepositItem;
  holdings: Holdings;
  number: number;
  onChange: (item: DepositItem) => void;
  /** 없으면 항목이 가득 찬 것 */
  onCopy?: () => void;
  /** 없으면 마지막 하나라 지울 수 없는 것 */
  onDelete?: () => void;
}) {
  const name = `항목 ${number}`;
  const stock = item.type === 'STOCK';
  const rateProblem = rateError(item.rate, stock ? '배당률' : '금리');
  const cycleProblem = cycleError(item);
  const growthProblem = stock ? growthRateError(item.growthRate) : null;
  const cycleLabel = item.type === 'DEPOSIT' || item.type === 'RP' ? '만기' : '지급 주기';

  return (
    <Box
      role="group"
      aria-label={name}
      sx={{ border: 1, borderColor: 'divider', borderLeft: 4, borderLeftColor: DEPOSIT_COLORS[item.id], borderRadius: 1, p: 2 }}
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 2 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="종류"
            value={item.type}
            onChange={(e) => onChange(changeItemType(item, e.target.value as DepositType))}
          >
            {DEPOSIT_TYPES.map((type) => (
              <MenuItem key={type} value={type}>
                {DEPOSIT_TYPE_LABELS[type]}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 6, md: 2.5 }}>
          <TextField
            fullWidth
            size="small"
            label="이름 (선택)"
            value={item.name}
            onChange={(e) => onChange({ ...item, name: e.target.value })}
            slotProps={{ htmlInput: { maxLength: 30 } }}
          />
        </Grid>
        {stock && (
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="보유 종목 (선택)"
              // 저장해 둔 종목을 지금은 보유하지 않거나 아직 불러오지 못했으면 직접 입력으로 보인다
              value={holdings.items.some((h) => h.securityId === item.securityId) ? item.securityId : ''}
              onChange={(e) => {
                const holding = holdings.items.find((h) => h.securityId === e.target.value);
                onChange(holding ? fillFromHolding(item, holding) : { ...item, securityId: '' });
              }}
              helperText={holdings.help}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            >
              <MenuItem value="">직접 입력</MenuItem>
              {holdings.items.map((h) => (
                <MenuItem key={h.securityId} value={h.securityId} sx={{ whiteSpace: 'normal' }}>
                  {h.name} ({h.symbol})
                </MenuItem>
              ))}
            </TextField>
          </Grid>
        )}
        <Grid size={stock ? { xs: 6, sm: 3, md: 2 } : { xs: 12, sm: 6, md: 2 }}>
          <PercentField
            label={stock ? '연 배당률 (세전)' : '연 금리 (세전)'}
            value={item.rate}
            onValueChange={(rate) => onChange({ ...item, rate: sanitizeRate(rate) })}
            error={!!rateProblem}
            helperText={rateProblem}
            inputMode="decimal"
          />
        </Grid>
        {stock ? (
          <>
            <Grid size={{ xs: 6, sm: 3, md: 2.5 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="배당 주기"
                value={item.cycle}
                onChange={(e) => onChange({ ...item, cycle: e.target.value })}
              >
                {DIVIDEND_CYCLES.map((c) => (
                  <MenuItem key={c.value} value={c.value}>
                    {c.label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: 2 }}>
              {/* 휴대폰 숫자 자판에는 - 가 없어 inputMode를 두지 않는다 */}
              <PercentField
                label="연 주가 상승률"
                value={item.growthRate}
                onValueChange={(growthRate) => onChange({ ...item, growthRate: sanitizeGrowthRate(growthRate) })}
                error={!!growthProblem}
                helperText={growthProblem ?? '하락은 -를 붙입니다.'}
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4, md: 2.5 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="국내/미국"
                value={item.market}
                onChange={(e) => onChange({ ...item, market: e.target.value as StockMarket })}
              >
                <MenuItem value="KR">국내 (15.4%)</MenuItem>
                <MenuItem value="US">미국 (15%)</MenuItem>
              </TextField>
            </Grid>
          </>
        ) : (
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <Stack direction="row" spacing={1}>
              <TextField
                fullWidth
                size="small"
                label={cycleLabel}
                value={item.cycle}
                onChange={(e) => onChange({ ...item, cycle: sanitizeInt(e.target.value) })}
                error={!!cycleProblem}
                helperText={cycleProblem}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              />
              <TextField
                select
                size="small"
                value={item.cycleUnit}
                onChange={(e) => onChange({ ...item, cycleUnit: e.target.value as CycleUnit })}
                slotProps={{ select: { 'aria-label': `${cycleLabel} 단위` } }}
                sx={{ minWidth: 84 }}
              >
                <MenuItem value="MONTH">개월</MenuItem>
                <MenuItem value="DAY">일</MenuItem>
              </TextField>
            </Stack>
          </Grid>
        )}
        <Grid size={stock ? { xs: 12, sm: 4, md: 3 } : { xs: 12, md: 3 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={item.taxFree}
                  onChange={(e) => onChange({ ...item, taxFree: e.target.checked })}
                />
              }
              label="비과세"
            />
            <Box sx={{ whiteSpace: 'nowrap' }}>
              <Tooltip title={item.taxFree ? '과세로 복제' : '비과세로 복제'}>
                <span>
                  <IconButton
                    aria-label={`${name} ${item.taxFree ? '과세로' : '비과세로'} 복제`}
                    disabled={!onCopy}
                    onClick={onCopy}
                  >
                    <ContentCopy fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="삭제">
                <span>
                  <IconButton aria-label={`${name} 삭제`} disabled={!onDelete} onClick={onDelete}>
                    <DeleteOutlined fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
}
