import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { Box, IconButton, Stack, ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { Dayjs } from 'dayjs';
import { canGoNext, DateRange, nextPeriod, PeriodStep, shiftPeriod } from '../lib/periodShift';

export type { DateRange } from '../lib/periodShift';

export interface RangePreset {
  key: string;
  label: string;
  range: () => DateRange;
  /** 이전/다음 기간 화살표의 이동 단위 (없으면 화살표를 숨김) */
  step?: PeriodStep;
}

const ISO = 'YYYY-MM-DD';
/** 화살표 아이콘을 조금 굵게: 아이콘 path에 같은 색 외곽선을 덧그림 */
const ARROW_SX = { stroke: 'currentColor', strokeWidth: 1.2 };
const today = () => dayjs().format(ISO);

export const PRESETS: Record<string, RangePreset> = {
  thisYear: {
    key: 'thisYear',
    label: '올해',
    step: 'year',
    range: () => ({ from: dayjs().startOf('year').format(ISO), to: dayjs().endOf('year').format(ISO) }),
  },
  lastYear: {
    key: 'lastYear',
    label: '작년',
    step: 'year',
    range: () => {
      const y = dayjs().subtract(1, 'year');
      return { from: y.startOf('year').format(ISO), to: y.endOf('year').format(ISO) };
    },
  },
  ytd: {
    key: 'ytd',
    label: '올해(오늘까지)',
    step: 'year',
    range: () => ({ from: dayjs().startOf('year').format(ISO), to: today() }),
  },
  today: {
    key: 'today',
    label: '오늘',
    step: 'day',
    range: () => ({ from: today(), to: today() }),
  },
  /**
   * 오늘 ~ 오늘: 기간 수익률은 시작일 전날 종가가 기준이라 어제 종가 대비 오늘 하루 변동
   * (미국 종목은 어젯밤 미국장)을 본다
   */
  last1d: {
    key: 'last1d',
    label: '하루',
    step: 'day',
    range: () => ({ from: today(), to: today() }),
  },
  /** 이번 주 시작일(월요일) ~ 오늘 */
  wtd: {
    key: 'wtd',
    label: '이번주',
    step: 'week',
    range: () => {
      const d = dayjs();
      return { from: d.subtract((d.day() + 6) % 7, 'day').format(ISO), to: today() };
    },
  },
  /** 이번 달 1일 ~ 오늘 */
  mtd: {
    key: 'mtd',
    label: '이번달',
    step: 'month',
    range: () => ({ from: dayjs().startOf('month').format(ISO), to: today() }),
  },
  /** 이번 분기 시작일(1·4·7·10월 1일) ~ 오늘 */
  qtd: {
    key: 'qtd',
    label: '이번분기',
    step: 'quarter',
    range: () => {
      const monthStart = dayjs().startOf('month');
      const quarterStart = monthStart.month(monthStart.month() - (monthStart.month() % 3));
      return { from: quarterStart.format(ISO), to: today() };
    },
  },
  last12m: {
    key: 'last12m',
    label: '최근 1년',
    step: 'rolling-year',
    range: () => ({ from: dayjs().subtract(1, 'year').add(1, 'day').format(ISO), to: today() }),
  },
  /** 처음부터 ~ 오늘: 기간 수익률용 (from 생략 = 모든 매수분을 원금 기준으로) */
  sinceStart: { key: 'sinceStart', label: '전체', range: () => ({ to: today() }) },
  all: { key: 'all', label: '전체', range: () => ({}) },
};

/** 프리셋 버튼 + 시작일/종료일 직접 선택 */
export function DateRangeBar({
  presets,
  presetKey,
  range,
  onChange,
  required,
}: {
  presets: RangePreset[];
  presetKey: string | null;
  range: DateRange;
  onChange: (range: DateRange, presetKey: string | null) => void;
  /** true면 시작일·종료일 모두 필수 (비울 수 없음) */
  required?: boolean;
}) {
  const from = range.from ? dayjs(range.from) : null;
  const to = range.to ? dayjs(range.to) : null;

  const changeDate = (which: 'from' | 'to', value: Dayjs | null) => {
    if (value && !value.isValid()) return;
    if (!value && required) return;
    const next = { ...range, [which]: value ? value.format(ISO) : undefined };
    // 시작일이 종료일보다 늦으면 다른 쪽을 맞춰줌
    if (next.from && next.to && next.from > next.to) {
      if (which === 'from') next.to = next.from;
      else next.from = next.to;
    }
    onChange(next, null);
  };

  const preset = presets.find((p) => p.key === presetKey);
  const step = preset?.step;

  return (
    <Stack
      direction={{ xs: 'column', md: 'row' }}
      spacing={1.5}
      sx={{ alignItems: { md: 'center' }, mb: 3 }}
    >
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={presetKey}
          onChange={(_, key: string | null) => {
            const selected = presets.find((p) => p.key === key);
            if (selected) onChange(selected.range(), selected.key);
          }}
          sx={{ flexWrap: 'wrap' }}
        >
          {presets.map((p) => (
            <ToggleButton key={p.key} value={p.key} sx={{ px: 1.5 }}>
              {p.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {preset && step && (
          <Stack direction="row" spacing={0.5}>
            <Tooltip title="이전 기간">
              <IconButton
                size="small"
                aria-label="이전 기간"
                onClick={() => onChange(shiftPeriod(range, step, -1), preset.key)}
              >
                <ChevronLeft fontSize="small" sx={ARROW_SX} />
              </IconButton>
            </Tooltip>
            <Tooltip title="다음 기간">
              <span>
                <IconButton
                  size="small"
                  aria-label="다음 기간"
                  disabled={!canGoNext(range, preset.range())}
                  onClick={() => onChange(nextPeriod(range, step, preset.range()), preset.key)}
                >
                  <ChevronRight fontSize="small" sx={ARROW_SX} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        )}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}>
        <DatePicker
          label="시작일"
          value={from}
          onChange={(v) => changeDate('from', v)}
          format="YYYY.MM.DD"
          slotProps={{
            textField: { size: 'small', sx: { width: { xs: '100%', sm: required ? 160 : 200 } } },
            field: { clearable: !required },
          }}
        />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>~</Box>
        <DatePicker
          label="종료일"
          value={to}
          onChange={(v) => changeDate('to', v)}
          format="YYYY.MM.DD"
          slotProps={{
            textField: { size: 'small', sx: { width: { xs: '100%', sm: required ? 160 : 200 } } },
            field: { clearable: !required },
          }}
        />
      </Stack>
    </Stack>
  );
}
