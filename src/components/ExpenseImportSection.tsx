import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import {
  Alert,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid';
import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { useImportExpenseTransactions } from '../api/queries';
import type { ImportExpenseTransactionsResponse, MonthlyExpenseKind } from '../api/types';
import {
  buildExpenseImportRequest,
  expenseCategoryLabel,
  isSavingsTransfer,
  MAX_IMPORT_TRANSACTIONS,
  readBanksaladFile,
  sumByKind,
  type ExpenseImportRow,
  type ParsedExpenseFile,
} from '../lib/expenseImport';
import { formatDate, formatDisplayedRows, formatKrw, formatOccurredAt } from '../lib/format';
import { numericSx } from '../lib/numericSx';
import { EXPENSE_KINDS } from '../lib/taxReserve';
import { KeyValue } from './common';
import { ExpenseKindSelect } from './ExpenseKindSelect';
import { useNotify } from './Notifier';

const ROWS_PER_PAGE = 100;

/**
 * 뱅크샐러드 "데이터 내보내기" 엑셀 업로드: 파일 선택(브라우저에서만 읽음) → 미리보기(종류 수정·제외) → 확인 후 등록.
 * 등록하면 파일의 기간(첫 지출~마지막 지출)에 있는 기존 지출 거래를 모두 지우고 다시 넣는다 (POST /expense-transactions/import)
 */
export function ExpenseImportSection() {
  const notify = useNotify();
  const importExpenses = useImportExpenseTransactions();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [parsed, setParsed] = useState<ParsedExpenseFile | null>(null);
  // 화면에서 종류를 바꾸므로 파일에서 읽은 행을 따로 들고 있는다
  const [rows, setRows] = useState<ExpenseImportRow[]>([]);
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<ImportExpenseTransactionsResponse | null>(null);

  const included = useMemo(() => rows.filter((r) => !excluded.has(r.row)), [rows, excluded]);
  const totals = useMemo(() => sumByKind(included), [included]);
  const tooMany = included.length > MAX_IMPORT_TRANSACTIONS;
  const savingsCount = useMemo(() => rows.filter(isSavingsTransfer).length, [rows]);

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    setResult(null);
    importExpenses.reset();
    const read = await readBanksaladFile(file);
    setReading(false);
    setFileName(file.name);
    if (!read.ok) {
      setParsed(null);
      setRows([]);
      setError(read.error);
      return;
    }
    setError(null);
    setParsed(read.data);
    setRows(read.data.rows);
    // 예금·투자로 옮긴 돈은 지출이 아니라서 처음부터 제외로 둔다 (체크를 풀면 등록할 수 있다)
    setExcluded(new Set(read.data.rows.filter(isSavingsTransfer).map((r) => r.row)));
    setConfirmed(false);
    setPage(0);
  };

  const changeKind = (row: number, kind: MonthlyExpenseKind) =>
    setRows((prev) => prev.map((r) => (r.row === row ? { ...r, kind } : r)));

  const toggleExcluded = (row: number, checked: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (checked) next.add(row);
      else next.delete(row);
      return next;
    });

  const submit = () => {
    if (!parsed) return;
    importExpenses.mutate(buildExpenseImportRequest(included, parsed.from, parsed.to), {
      onSuccess: (response) => {
        setResult(response);
        setParsed(null);
        setRows([]);
        setConfirmed(false);
        notify(`지출 거래 ${response.insertedCount}건을 등록했습니다.`);
      },
    });
  };

  const period = parsed ? `${parsed.from}~${parsed.to}` : '';
  const pageRows = rows.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="h6" component="h2">
              뱅크샐러드 파일 올리기
            </Typography>
            <Typography variant="body2" color="text.secondary">
              뱅크샐러드 앱의 "데이터 내보내기"로 받은 엑셀(.xlsx)의 "가계부 내역" 시트를 읽어 지출 거래만 등록합니다. 이체·수입은
              카드 사용과 겹치거나 지출이 아니라서 등록하지 않습니다. 파일은 브라우저에서만 읽고 서버로 보내지 않습니다.
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
              <Button
                variant="outlined"
                startIcon={<UploadFileOutlined />}
                onClick={() => fileRef.current?.click()}
                loading={reading}
              >
                엑셀 파일 선택
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                hidden
                onChange={readFile}
                aria-label="뱅크샐러드 엑셀 파일"
              />
              <Typography variant="body2" color="text.secondary">
                {fileName ?? '선택한 파일이 없습니다.'}
              </Typography>
            </Stack>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </CardContent>
      </Card>

      {result && (
        <Alert
          severity="success"
          action={
            <Button color="inherit" size="small" onClick={() => fileRef.current?.click()}>
              다른 파일 올리기
            </Button>
          }
        >
          지운 기존 거래 {result.deletedCount}건, 등록한 거래 {result.insertedCount}건입니다. 아래 저장된 내역에 반영했습니다.
        </Alert>
      )}

      {parsed && (
        <>
          <Card>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                미리보기
              </Typography>
              <Grid container spacing={{ xs: 1, md: 4 }}>
                <Grid size={{ xs: 12, md: 5 }}>
                  <KeyValue label="기간" value={`${formatDate(parsed.from)} ~ ${formatDate(parsed.to)}`} />
                  <KeyValue
                    label="지출 거래"
                    value={`${included.length}건${included.length < rows.length ? ` (${rows.length - included.length}건 제외 선택)` : ''}`}
                  />
                  <KeyValue label="제외한 이체·수입" value={`${parsed.excludedCount}건`} />
                  {parsed.zeroAmountCount > 0 && <KeyValue label="금액 0원 제외" value={`${parsed.zeroAmountCount}건`} />}
                </Grid>
                <Grid size={{ xs: 12, md: 5 }}>
                  {EXPENSE_KINDS.map((k) => (
                    <KeyValue key={k.value} label={`${k.label} 합계`} value={formatKrw(totals[k.value])} />
                  ))}
                </Grid>
              </Grid>
              {savingsCount > 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  저축·투자 거래 {savingsCount}건은 기본으로 제외했습니다. 예금·적금·증권 계좌로 옮긴 돈이라 지출이 아니기 때문입니다. 등록하려면
                  제외 체크를 풀어 주세요.
                </Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <Typography variant="body2" color="text.secondary" sx={{ px: 2, pt: 2 }}>
              종류는 내용·분류로 자동 정했습니다. 맞지 않으면 바꾸고, 등록하지 않을 거래는 제외에 체크하세요.
            </Typography>
            <TableContainer sx={{ maxHeight: 520 }}>
              <Table size="small" stickyHeader aria-label="미리보기 거래">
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
                  {pageRows.map((r) => {
                    const isExcluded = excluded.has(r.row);
                    return (
                      <TableRow key={r.row} hover sx={{ opacity: isExcluded ? 0.45 : 1 }}>
                        <TableCell padding="checkbox">
                          <Checkbox
                            checked={isExcluded}
                            onChange={(e) => toggleExcluded(r.row, e.target.checked)}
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
                            onChange={(kind) => changeKind(r.row, kind)}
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
            <TablePagination
              component="div"
              count={rows.length}
              page={page}
              onPageChange={(_, next) => setPage(next)}
              rowsPerPage={ROWS_PER_PAGE}
              rowsPerPageOptions={[ROWS_PER_PAGE]}
              labelDisplayedRows={formatDisplayedRows}
            />
          </Card>

          <Card>
            <CardContent>
              <Stack spacing={1.5}>
                {tooMany && (
                  <Alert severity="error">
                    한 번에 등록할 수 있는 거래는 {MAX_IMPORT_TRANSACTIONS.toLocaleString('ko-KR')}건까지입니다. 지금{' '}
                    {included.length.toLocaleString('ko-KR')}건이라 제외 체크로 줄이거나 기간을 나눠 올려 주세요.
                  </Alert>
                )}
                <Alert severity="warning">
                  {period} 기간의 기존 지출 거래를 지우고 다시 등록합니다. 이 기간 밖의 거래는 그대로 둡니다.
                </Alert>
                <FormControlLabel
                  control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}
                  label={`위 거래내역을 확인했고, ${period} 기간의 기존 지출 거래를 덮어씁니다.`}
                />
                {importExpenses.error && (
                  <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                    {importExpenses.error.message}
                  </Alert>
                )}
                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                  <Button
                    variant="contained"
                    color="error"
                    onClick={submit}
                    disabled={!confirmed || tooMany || included.length === 0}
                    loading={importExpenses.isPending}
                  >
                    지출 {included.length}건 등록
                  </Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </>
      )}
    </Stack>
  );
}
