import Add from '@mui/icons-material/Add';
import ContentCopy from '@mui/icons-material/ContentCopy';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import {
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
import { DEPOSIT_COLORS } from '../lib/chart';
import {
  changeItemType,
  cycleError,
  DEPOSIT_TYPE_LABELS,
  DEPOSIT_TYPES,
  MAX_ITEMS,
  newDepositItem,
  nextItemId,
  rateError,
  sanitizeRate,
  type CycleUnit,
  type DepositItem,
  type DepositType,
} from '../lib/depositSimulator';
import { sanitizeInt } from '../lib/numberInput';

interface Props {
  items: DepositItem[];
  onChange: (items: DepositItem[]) => void;
}

/** 예금 시뮬레이터의 비교 항목 목록: 항목마다 종류, 이름, 금리, 만기(지급 주기), 비과세 여부를 고른다 */
export function DepositItemsForm({ items, onChange }: Props) {
  const freeId = nextItemId(items);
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
          {items.map((item, index) => (
            <DepositItemRow
              key={item.id}
              item={item}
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

function DepositItemRow({
  item,
  number,
  onChange,
  onCopy,
  onDelete,
}: {
  item: DepositItem;
  number: number;
  onChange: (item: DepositItem) => void;
  /** 없으면 항목이 가득 찬 것 */
  onCopy?: () => void;
  /** 없으면 마지막 하나라 지울 수 없는 것 */
  onDelete?: () => void;
}) {
  const name = `항목 ${number}`;
  const rateProblem = rateError(item.rate);
  const cycleProblem = cycleError(item);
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
        <Grid size={{ xs: 12, sm: 6, md: 2 }}>
          <TextField
            fullWidth
            size="small"
            label="연 금리 (세전)"
            value={item.rate}
            onChange={(e) => onChange({ ...item, rate: sanitizeRate(e.target.value) })}
            error={!!rateProblem}
            helperText={rateProblem}
            slotProps={{
              htmlInput: { inputMode: 'decimal' },
              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
            }}
          />
        </Grid>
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
        <Grid size={{ xs: 12, md: 3 }}>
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
