import Refresh from '@mui/icons-material/Refresh';
import {
  Alert,
  Button,
  Card,
  Chip,
  Link,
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
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import type { Dayjs } from 'dayjs';
import { useState, type FormEvent } from 'react';
import { useRequestLogs } from '../api/queries';
import type { RequestLogItem } from '../api/types';
import { EmptyState, ErrorAlert, PageHeader } from '../components/common';
import { TableCardSkeleton } from '../components/skeletons';
import { formatDateTime } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import {
  EMPTY_REQUEST_LOG_FILTERS,
  requestLogFilterError,
  requestStatusColor,
  STATUS_GROUPS,
  toRequestLogQuery,
  type RequestLogFilters,
} from '../lib/requestLogs';

const ISO = 'YYYY-MM-DD';
const toIso = (date: Dayjs | null): string => (date?.isValid() ? date.format(ISO) : '');

/**
 * 관리자: 백엔드 API 요청 기록 (GET /admin/request-logs). 누가(사용자 ID)·어느 IP로·언제·무엇을 호출했고
 * 결과(상태코드)가 무엇이었는지를 최신순으로 보여 준다. "더 보기"로 다음 쪽(beforeId)을 이어 붙인다.
 * IP·사용자 ID 칸을 누르면 그 값으로 필터를 채워 다시 조회한다
 */
export function AdminRequestLogPage() {
  // 입력 중인 값(draft)과 조회에 쓰인 값(applied)을 나눈다. "조회"를 눌러야 draft가 applied가 된다
  const [from, setFrom] = useState<Dayjs | null>(null);
  const [to, setTo] = useState<Dayjs | null>(null);
  const [text, setText] = useState({ ip: '', userId: '', path: '' });
  const [statusGroup, setStatusGroup] = useState<RequestLogFilters['statusGroup']>('');
  const [applied, setApplied] = useState<RequestLogFilters>(EMPTY_REQUEST_LOG_FILTERS);

  const draft: RequestLogFilters = { from: toIso(from), to: toIso(to), statusGroup, ...text };
  const filterError = requestLogFilterError(draft);

  const { data, isLoading, error, refetch, isFetching, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useRequestLogs(toRequestLogQuery(applied));
  const rows = data?.pages.flat() ?? [];

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!filterError) setApplied(draft);
  };

  const reset = () => {
    setFrom(null);
    setTo(null);
    setText({ ip: '', userId: '', path: '' });
    setStatusGroup('');
    setApplied(EMPTY_REQUEST_LOG_FILTERS);
  };

  /** 표의 IP·사용자 ID 칸: 그 값으로 필터를 채우고 바로 조회 */
  const filterBy = (field: 'ip' | 'userId', value: string) => {
    setText((prev) => ({ ...prev, [field]: value }));
    const next = { ...draft, [field]: value };
    if (!requestLogFilterError(next)) setApplied(next);
  };

  return (
    <>
      <PageHeader
        title="요청 기록"
        subtitle="백엔드 API 호출 기록 · 최신순 · /auth 요청은 쿼리 제외 · nginx에서 끝난 요청(301·502 등)과 OPTIONS는 기록되지 않음"
        action={
          <Button variant="outlined" startIcon={<Refresh />} onClick={() => refetch()} disabled={isFetching}>
            새로고침
          </Button>
        }
      />

      <Card component="form" onSubmit={submit} sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1.5, alignItems: 'flex-start' }}>
          <DatePicker
            label="시작일"
            value={from}
            onChange={setFrom}
            maxDate={to ?? undefined}
            format="YYYY.MM.DD"
            slotProps={{ textField: { size: 'small', sx: { width: 160 } }, field: { clearable: true } }}
          />
          <DatePicker
            label="종료일"
            value={to}
            onChange={setTo}
            minDate={from ?? undefined}
            format="YYYY.MM.DD"
            slotProps={{ textField: { size: 'small', sx: { width: 160 } }, field: { clearable: true } }}
          />
          <TextField
            size="small"
            label="IP"
            value={text.ip}
            onChange={(e) => setText((prev) => ({ ...prev, ip: e.target.value }))}
            sx={{ width: 170 }}
          />
          <TextField
            size="small"
            label="사용자 ID"
            value={text.userId}
            onChange={(e) => setText((prev) => ({ ...prev, userId: e.target.value }))}
            error={Boolean(filterError)}
            sx={{ width: 120 }}
          />
          <TextField
            select
            size="small"
            label="상태"
            value={statusGroup}
            onChange={(e) => setStatusGroup(e.target.value as RequestLogFilters['statusGroup'])}
            sx={{ width: 110 }}
          >
            <MenuItem value="">전체</MenuItem>
            {STATUS_GROUPS.map((g) => (
              <MenuItem key={g.value} value={g.value}>
                {g.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="경로"
            placeholder="/admin 처럼 앞부분"
            value={text.path}
            onChange={(e) => setText((prev) => ({ ...prev, path: e.target.value }))}
            sx={{ width: 220 }}
          />
          <Button type="submit" variant="contained" disabled={Boolean(filterError)} sx={{ height: 40 }}>
            조회
          </Button>
          <Button variant="outlined" onClick={reset} sx={{ height: 40 }}>
            초기화
          </Button>
        </Stack>
        {filterError && (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            {filterError}
          </Typography>
        )}
      </Card>

      {isLoading ? (
        <TableCardSkeleton label="요청 기록" />
      ) : error && !data ? (
        <ErrorAlert error={error} onRetry={() => refetch()} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title="요청 기록이 없습니다." />
        </Card>
      ) : (
        <>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error.message}
            </Alert>
          )}
          <Card sx={{ opacity: isFetching && !isFetchingNextPage ? 0.6 : 1, transition: 'opacity .2s' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2, pt: 1.5 }}>
              {rows.length}건 표시
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>시각</TableCell>
                    <TableCell>IP</TableCell>
                    <TableCell>사용자 ID</TableCell>
                    <TableCell>메서드</TableCell>
                    <TableCell>URL</TableCell>
                    <TableCell>상태</TableCell>
                    <TableCell align="right">처리 시간(ms)</TableCell>
                    <TableCell>User-Agent</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((item) => (
                    <RequestLogRow key={item.id} item={item} onFilter={filterBy} />
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Stack sx={{ alignItems: 'center', py: 1.5 }}>
              {hasNextPage ? (
                <Button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
                  {isFetchingNextPage ? '불러오는 중…' : '더 보기'}
                </Button>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  마지막 기록입니다.
                </Typography>
              )}
            </Stack>
          </Card>
        </>
      )}
    </>
  );
}

/** 누르면 그 값으로 필터링하는 칸. 값이 없으면 '-' */
function FilterCell({ value, onClick }: { value: string | null; onClick: (value: string) => void }) {
  if (value === null) return <>-</>;
  return (
    <Link component="button" type="button" underline="hover" onClick={() => onClick(value)}>
      {value}
    </Link>
  );
}

function RequestLogRow({
  item,
  onFilter,
}: {
  item: RequestLogItem;
  onFilter: (field: 'ip' | 'userId', value: string) => void;
}) {
  return (
    <TableRow hover>
      <TableCell sx={numericSx}>{formatDateTime(item.requestedAt)}</TableCell>
      <TableCell sx={numericSx}>
        <FilterCell value={item.ip} onClick={(v) => onFilter('ip', v)} />
      </TableCell>
      <TableCell sx={numericSx}>
        <FilterCell value={item.userId === null ? null : String(item.userId)} onClick={(v) => onFilter('userId', v)} />
      </TableCell>
      <TableCell sx={{ fontWeight: 600 }}>{item.method}</TableCell>
      <TableCell sx={{ maxWidth: 360, wordBreak: 'break-all', fontFamily: 'monospace', fontSize: 12 }}>
        {item.url}
      </TableCell>
      <TableCell>
        <Chip
          size="small"
          variant="outlined"
          label={item.status}
          color={requestStatusColor(item.status)}
          sx={{ height: 22, fontSize: 12 }}
        />
      </TableCell>
      <TableCell align="right" sx={numericSx}>
        {item.durationMs.toLocaleString()}
      </TableCell>
      <TableCell sx={{ maxWidth: 240 }}>
        {item.userAgent ? (
          <Tooltip title={item.userAgent}>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              {item.userAgent}
            </Typography>
          </Tooltip>
        ) : (
          '-'
        )}
      </TableCell>
    </TableRow>
  );
}
