import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  FormControlLabel,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { type ChangeEvent, type ReactNode, useMemo, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useAccounts, useBulkRegisterToss, useCreateAccount } from '../api/queries';
import type {
  Account,
  BulkRegisterTossResponse,
  Currency,
  TossTransaction,
  TossTransferKey,
} from '../api/types';
import { AccountSelect } from '../components/AccountSelect';
import { BrokerImportFlow } from '../components/BrokerImportFlow';
import { EmptyState, KeyValue, PageHeader } from '../components/common';
import { useNotify } from '../components/Notifier';
import { SecurityCompanySelect } from '../components/SecurityCompanySelect';
import { accountLabel } from '../lib/account';
import { CHECKBOX_COLUMN_WIDTH, stickyCellSx, stickyCheckboxCellSx } from '../lib/stickyColumn';
import type { SecurityCompany } from '../lib/securityCompany';
import {
  FALL_COLOR,
  formatDate,
  formatExchangeRate,
  formatPrice,
  formatQuantity,
  RISE_COLOR,
} from '../lib/format';
import {
  parseTossImport,
  summarizeTossTransactions,
  type TossAccountBundle,
  tossAccountBundles,
  type TossImportGroup,
  TOSS_BODY_LIMIT_BYTES,
  TOSS_KIND_LABEL,
  type TossKind,
  tossRequestBodySize,
  tossSkipReason,
  tossTradeDate,
  tossTransactionKind,
  tossTransferKeyId,
  mergeTransferKeys,
} from '../lib/tossImport';

/** 토스 흐름의 증권사 */
const IMPORT_COMPANY: SecurityCompany = 'TOSS';
/** 일괄등록을 지원하는 증권사 (POST /balance/toss, /balance/kis, /balance/kiwoom) */
const IMPORT_COMPANIES: readonly SecurityCompany[] = [IMPORT_COMPANY, 'KOREA_INVESTMENT', 'KIWOOM'];

const numericSx ={ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const;
const ROWS_PER_PAGE = 100;

/**
 * 등록할 계좌: 계좌 id, 'new' = 새 토스증권 일반 계좌를 먼저 만들어 등록,
 * null = 서버 기본값(첫 토스증권 계좌, 없으면 새 일반 계좌, 거래 배열 형식에서만)
 */
type Target = number | 'new' | null;

/** 한 번의 POST /balance/toss 단위 */
interface Group extends TossImportGroup {
  target: Target;
  /** target 'new'로 만든 계좌 (다시 시도할 때 또 만들지 않는다) */
  createdAccountId?: number;
  result?: BulkRegisterTossResponse;
  /** 지금까지 실제 출고로 확인해 매도 처리한 출고 */
  confirmed: TossTransferKey[];
}

/** trgetter 계좌별 응답에서 토스 계좌마다 고른 값 */
interface BundleChoice {
  checked: boolean;
  target: Target;
}

type Step =
  | { name: 'input' }
  | { name: 'preview'; groups: Group[] }
  | { name: 'result'; groups: Group[] };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const targetName = (group: Group, accounts: readonly Account[] | undefined): string => {
  const id = group.result?.accountId ?? group.createdAccountId ?? group.target;
  if (typeof id === 'number') {
    const account = accounts?.find((a) => a.id === id);
    return account ? accountLabel(account, accounts) : `토스증권 계좌 #${id}`;
  }
  if (id === 'new') return '새 토스증권 일반 계좌';
  return accounts && accounts.length > 0 ? '첫 토스증권 계좌' : '새 토스증권 일반 계좌';
};

const groupTabLabel = (group: Group, accounts: readonly Account[] | undefined) =>
  `토스 #${group.accountSeq} → ${targetName(group, accounts)} · ${group.transactions.length}건`;

/**
 * 증권사 거래내역 일괄등록. 토스증권은 이 파일의 흐름, 한국투자증권·키움증권은 BrokerImportFlow.
 * 증권사를 바꾸면 흐름을 새로 시작한다
 */
export function TossImportPage() {
  const [company, setCompany] = useState<SecurityCompany>(IMPORT_COMPANY);
  const companySelect = (
    <SecurityCompanySelect
      value={company}
      companies={IMPORT_COMPANIES}
      onChange={(next) => next && setCompany(next)}
      size="small"
      width={240}
    />
  );
  return (
    <>
      <PageHeader
        title="일괄등록"
        subtitle="증권사 거래내역 JSON으로 매수·매도 기록을 다시 등록합니다."
      />
      {company === 'KOREA_INVESTMENT' || company === 'KIWOOM' ? (
        <BrokerImportFlow key={company} company={company} companySelect={companySelect} />
      ) : (
        <TossImportFlow companySelect={companySelect} />
      )}
    </>
  );
}

/**
 * Toss 거래내역 일괄등록: JSON(파일·붙여넣기) 입력 → 그리드 미리보기 → 확인 후 POST /balance/toss.
 * trgetter 계좌별 응답이면 고른 토스 계좌마다 등록할 계좌를 정해 차례로 호출한다.
 * 미리보기까지는 서버를 호출하지 않는다
 */
function TossImportFlow({ companySelect }: { companySelect: ReactNode }) {
  const [step, setStep] = useState<Step>({ name: 'input' });
  const [text, setText] = useState('');
  // 등록할 Toss 계좌 (거래 배열 형식, null = 첫 Toss 계좌, 없으면 서버가 일반 계좌를 새로 만든다)
  const [accountId, setAccountId] = useState<number | null>(null);
  // trgetter 계좌별 응답의 토스 계좌별 선택 (accountSeq → 선택)
  const [choices, setChoices] = useState<ReadonlyMap<number, BundleChoice>>(() => new Map());

  return (
    <>
      {step.name === 'input' && (
        <InputStep
          companySelect={companySelect}
          text={text}
          onTextChange={(next) => {
            setText(next);
            setChoices(new Map());
          }}
          accountId={accountId}
          onAccountChange={setAccountId}
          choices={choices}
          onChoicesChange={setChoices}
          onPreview={(groups) => setStep({ name: 'preview', groups })}
        />
      )}
      {step.name === 'preview' && (
        <PreviewStep
          groups={step.groups}
          onGroupsChange={(groups) => setStep({ name: 'preview', groups })}
          onBack={() => setStep({ name: 'input' })}
          onDone={(groups) => setStep({ name: 'result', groups })}
        />
      )}
      {step.name === 'result' && (
        <ResultTabs
          groups={step.groups}
          onGroupChange={(index, group) => {
            // 서버가 처음 등록 때 정한 계좌를 다음 요청에도 그대로 쓴다
            if (step.groups.length === 1 && group.result) setAccountId(group.result.accountId);
            setStep({ name: 'result', groups: step.groups.map((g, i) => (i === index ? group : g)) });
          }}
          onRestart={() => {
            setText('');
            setChoices(new Map());
            setStep({ name: 'input' });
          }}
        />
      )}
    </>
  );
}

function InputStep({
  companySelect,
  text,
  onTextChange,
  accountId,
  onAccountChange,
  choices,
  onChoicesChange,
  onPreview,
}: {
  companySelect: ReactNode;
  text: string;
  onTextChange: (text: string) => void;
  accountId: number | null;
  onAccountChange: (accountId: number | null) => void;
  choices: ReadonlyMap<number, BundleChoice>;
  onChoicesChange: (choices: ReadonlyMap<number, BundleChoice>) => void;
  onPreview: (groups: Group[]) => void;
}) {
  const { data: accounts } = useAccounts(IMPORT_COMPANY);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bundles = useMemo(() => tossAccountBundles(text), [text]);
  const choiceOf = (bundle: TossAccountBundle): BundleChoice =>
    choices.get(bundle.accountSeq) ?? { checked: bundle.count > 0, target: null };
  const setChoice = (accountSeq: number, choice: BundleChoice) =>
    onChoicesChange(new Map(choices).set(accountSeq, choice));

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // 같은 파일을 다시 골라도 change가 나도록 비운다
    e.target.value = '';
    if (!file) return;
    try {
      onTextChange(await file.text());
      setFileName(file.name);
      setError(null);
    } catch {
      setError('파일을 읽지 못했습니다.');
    }
  };

  /** 계좌별 응답에서 고른 토스 계좌와 등록할 계좌를 그룹으로 (문제가 있으면 오류 문구) */
  const bundleGroups = (parsed: TossImportGroup[]): Group[] | string => {
    const selected = parsed
      .map((g) => ({ g, choice: choices.get(g.accountSeq!) ?? { checked: true, target: null } }))
      .filter(({ choice }) => choice.checked);
    if (selected.length === 0) return '등록할 토스 계좌를 하나 이상 고르세요.';
    const missing = selected.find(({ choice }) => choice.target === null);
    if (missing) return `토스 계좌 #${missing.g.accountSeq}을 등록할 계좌를 고르세요.`;
    const used = new Set<number>();
    for (const { choice } of selected) {
      if (typeof choice.target !== 'number') continue;
      if (used.has(choice.target)) {
        const account = accounts?.find((a) => a.id === choice.target);
        const name = account ? accountLabel(account, accounts) : `계좌 #${choice.target}`;
        return `${name}을 두 토스 계좌에 함께 고를 수 없습니다. 나중 등록이 앞 등록을 덮어씁니다.`;
      }
      used.add(choice.target);
    }
    return selected.map(({ g, choice }) => ({ ...g, target: choice.target, confirmed: [] }));
  };

  const preview = () => {
    const parsed = parseTossImport(text);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    const groups: Group[] | string = bundles
      ? bundleGroups(parsed.groups)
      : [{ ...parsed.groups[0], target: accountId, confirmed: [] }];
    if (typeof groups === 'string') {
      setError(groups);
      return;
    }
    setError(null);
    onPreview(groups);
  };

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {companySelect}
            {!bundles && (
              <AccountSelect
                value={accountId}
                onChange={onAccountChange}
                accounts={accounts}
                allowAll
                allLabel={accounts && accounts.length > 0 ? '첫 토스증권 계좌' : '새 일반 계좌'}
                size="small"
                width={240}
                helperText={
                  accounts && accounts.length === 0
                    ? '토스증권 계좌가 없어 등록할 때 일반 계좌가 만들어집니다.'
                    : '이 계좌의 기록을 거래내역으로 다시 등록합니다.'
                }
              />
            )}
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<UploadFileOutlined />}
              onClick={() => fileRef.current?.click()}
            >
              JSON 파일 선택
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={readFile}
            />
            <Typography variant="body2" color="text.secondary">
              {fileName ?? '또는 아래에 JSON을 붙여넣으세요.'}
            </Typography>
          </Stack>
          <TextField
            label="거래내역 JSON"
            placeholder='[ { "accountSeq": 1, "transactionList": [ { "transactionType": "BUY", ... } ] } ]'
            value={text}
            onChange={(e) => {
              onTextChange(e.target.value);
              setFileName(null);
            }}
            multiline
            minRows={10}
            maxRows={20}
            fullWidth
            slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace', fontSize: 13 } } }}
          />
          {bundles && (
            <Box>
              <Typography variant="subtitle2">토스 계좌별 등록 대상</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                토스 계좌 번호는 이 서비스의 계좌와 다릅니다. 고른 계좌마다 기존 기록을 지우고 차례로 다시 등록합니다.
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox" />
                      <TableCell>토스 계좌</TableCell>
                      <TableCell align="right">거래</TableCell>
                      <TableCell>등록할 계좌</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {bundles.map((bundle) => {
                      const choice = choiceOf(bundle);
                      const empty = bundle.count === 0;
                      return (
                        <TableRow key={bundle.accountSeq}>
                          <TableCell padding="checkbox">
                            <Checkbox
                              checked={!empty && choice.checked}
                              disabled={empty}
                              onChange={(e) => setChoice(bundle.accountSeq, { ...choice, checked: e.target.checked })}
                              slotProps={{ input: { 'aria-label': `토스 계좌 #${bundle.accountSeq} 등록` } }}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>토스 계좌 #{bundle.accountSeq}</TableCell>
                          <TableCell align="right" sx={numericSx}>
                            {bundle.count}건
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              label={`토스 계좌 #${bundle.accountSeq} 등록 대상`}
                              value={choice.target === null ? '' : String(choice.target)}
                              disabled={empty || !choice.checked}
                              onChange={(e) =>
                                setChoice(bundle.accountSeq, {
                                  ...choice,
                                  target: e.target.value === 'new' ? 'new' : Number(e.target.value),
                                })
                              }
                              sx={{ width: 240 }}
                            >
                              {(accounts ?? []).map((a) => (
                                <MenuItem key={a.id} value={String(a.id)}>
                                  {accountLabel(a, accounts)}
                                </MenuItem>
                              ))}
                              <MenuItem value="new">새 일반 계좌 만들기</MenuItem>
                            </TextField>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Box>
            <Button variant="contained" onClick={preview} disabled={!text.trim()}>
              미리보기
            </Button>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

type Filter = 'all' | Exclude<TossKind, 'other'> | 'skipped' | 'other';

const KIND_COLOR: Partial<Record<TossKind, string>> = { buy: RISE_COLOR, sell: FALL_COLOR };

function KindChip({ kind }: { kind: TossKind }) {
  const color = KIND_COLOR[kind];
  return (
    <Chip
      size="small"
      label={TOSS_KIND_LABEL[kind]}
      variant="outlined"
      sx={color ? { color, borderColor: color } : undefined}
    />
  );
}

/** 거래 목록 미리보기 표 (유형 필터 + 페이지) */
function TransactionGrid({ transactions }: { transactions: TossTransaction[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);

  const rows = useMemo(
    () =>
      transactions.map((tx, index) => ({
        index,
        tx,
        kind: tossTransactionKind(tx),
        tradeDate: tossTradeDate(tx),
        skipReason: tossSkipReason(tx),
      })),
    [transactions],
  );
  const summary = useMemo(() => summarizeTossTransactions(transactions), [transactions]);

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (filter === 'all') return true;
        if (filter === 'skipped') return row.kind !== 'other' && row.skipReason !== null;
        return row.kind === filter;
      }),
    [rows, filter],
  );
  const pageRows = filtered.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);

  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: '전체', count: summary.total },
    { value: 'buy', label: '매수', count: summary.buy },
    { value: 'sell', label: '매도', count: summary.sell },
    { value: 'transferIn', label: '입고', count: summary.transferIn },
    { value: 'transferOut', label: '출고', count: summary.transferOut },
    { value: 'skipped', label: '제외 예상', count: summary.skipped },
    { value: 'other', label: '기타', count: summary.other },
  ];

  return (
    <Card>
      <Stack
        direction="row"
        spacing={1}
        sx={{ px: 2, pt: 2, pb: 1, flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filter}
          onChange={(_, value: Filter | null) => {
            if (value) {
              setFilter(value);
              setPage(0);
            }
          }}
          sx={{ flexWrap: 'wrap' }}
        >
          {filters
            .filter((f) => f.value === 'all' || f.count > 0)
            .map((f) => (
              <ToggleButton key={f.value} value={f.value} sx={{ px: 1.5 }}>
                {f.label} {f.count}
              </ToggleButton>
            ))}
        </ToggleButtonGroup>
      </Stack>
      {filtered.length === 0 ? (
        <EmptyState title="해당하는 거래가 없습니다." />
      ) : (
        <>
          <TableContainer sx={{ maxHeight: 560 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  <TableCell align="right">#</TableCell>
                  <TableCell>거래일</TableCell>
                  <TableCell>유형</TableCell>
                  <TableCell>시장</TableCell>
                  <TableCell align="right">수량</TableCell>
                  <TableCell align="right">단가</TableCell>
                  <TableCell align="right">환율</TableCell>
                  <TableCell>결제</TableCell>
                  <TableCell>비고</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map(({ index, tx, kind, tradeDate, skipReason }) => {
                  const currency: Currency = tx.currency === 'KRW' ? 'KRW' : 'USD';
                  return (
                    <TableRow key={index} hover sx={skipReason ? { opacity: 0.55 } : undefined}>
                      <TableCell sx={{ ...stickyCellSx(), fontWeight: 600 }}>{tx.symbol ?? '-'}</TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {index + 1}
                      </TableCell>
                      <TableCell sx={numericSx}>{formatDate(tradeDate)}</TableCell>
                      <TableCell>
                        <KindChip kind={kind} />
                      </TableCell>
                      <TableCell sx={numericSx}>
                        {tx.marketCountry} · {tx.currency}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {formatQuantity(tx.quantity)}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {tx.filledPrice === null ? '-' : formatPrice(tx.filledPrice, currency)}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {tx.exchangeRate === null ? '-' : formatExchangeRate(tx.exchangeRate)}
                      </TableCell>
                      <TableCell sx={numericSx}>{tx.settled ? '완료' : '미결제'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {skipReason && (
                          <Typography variant="caption" color="text.secondary">
                            {skipReason}
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={filtered.length}
            page={page}
            onPageChange={(_, next) => setPage(next)}
            rowsPerPage={ROWS_PER_PAGE}
            rowsPerPageOptions={[ROWS_PER_PAGE]}
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}건`}
          />
        </>
      )}
    </Card>
  );
}

function PreviewStep({
  groups,
  onGroupsChange,
  onBack,
  onDone,
}: {
  groups: Group[];
  onGroupsChange: (groups: Group[]) => void;
  onBack: () => void;
  onDone: (groups: Group[]) => void;
}) {
  const notify = useNotify();
  const register = useBulkRegisterToss();
  const createAccount = useCreateAccount();
  const { data: accounts } = useAccounts(IMPORT_COMPANY);
  const [tab, setTab] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ index: number; message: string } | null>(null);

  const multi = groups.length > 1;
  const current = groups[Math.min(tab, groups.length - 1)];
  const oversized = useMemo(
    () =>
      groups
        .map((g) => ({ g, size: tossRequestBodySize(g.transactions) }))
        .filter(({ size }) => size > TOSS_BODY_LIMIT_BYTES),
    [groups],
  );
  const tooLarge = oversized.length > 0;
  const started = groups.some((g) => g.result);

  /** 아직 등록하지 않은 그룹을 순서대로 등록하고, 실패하면 거기서 멈춘다 */
  const submit = async () => {
    if (!confirmed || tooLarge || running) return;
    setRunning(true);
    setFailure(null);
    let next = groups;
    const update = (index: number, patch: Partial<Group>) => {
      next = next.map((g, i) => (i === index ? { ...g, ...patch } : g));
      onGroupsChange(next);
    };
    for (let i = 0; i < next.length; i++) {
      const group = next[i];
      if (group.result) continue;
      try {
        let accountId: number | undefined;
        if (typeof group.target === 'number') accountId = group.target;
        else if (group.target === 'new') {
          accountId = group.createdAccountId;
          if (accountId === undefined) {
            accountId = (await createAccount.mutateAsync({ securityCompany: IMPORT_COMPANY })).id;
            update(i, { createdAccountId: accountId });
          }
        }
        const result = await register.mutateAsync({ accountId, transactionList: group.transactions });
        update(i, { result });
      } catch (error) {
        setFailure({ index: i, message: errorMessage(error) });
        setTab(i);
        setRunning(false);
        return;
      }
    }
    setRunning(false);
    const bought = next.reduce((sum, g) => sum + (g.result?.boughtCount ?? 0), 0);
    const sold = next.reduce((sum, g) => sum + (g.result?.soldCount ?? 0), 0);
    notify(
      `Toss 거래내역 일괄등록을 마쳤습니다.${multi ? ` (${next.length}개 계좌)` : ''} (매수 ${bought}건 · 매도 ${sold}건)`,
    );
    onDone(next);
  };

  const single = groups[0];
  const singleName = single.target === null ? '토스증권' : targetName(single, accounts);

  return (
    <Stack spacing={2}>
      {multi && (
        <Tabs
          value={Math.min(tab, groups.length - 1)}
          onChange={(_, value: number) => setTab(value)}
          variant="scrollable"
          allowScrollButtonsMobile
        >
          {groups.map((g, i) => (
            <Tab key={g.accountSeq ?? i} label={`${groupTabLabel(g, accounts)}${g.result ? ' · 완료' : ''}`} />
          ))}
        </Tabs>
      )}
      <TransactionGrid key={current.accountSeq ?? 'single'} transactions={current.transactions} />

      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              거래일은 결제일에서 2거래일 앞당긴 체결일입니다. 미리보기는 주말만 빼고 계산해서, 공휴일이 끼면 서버에
              등록되는 날짜가 더 이를 수 있습니다. 매도는 최근 매수분부터 차감됩니다.
              출고는 주식 빌려주기로 보고 매도하지 않으며, 뒤에 같은 종목 입고가 있으면 반환으로 상쇄합니다. 실제로
              주식이 나간 출고(타사 이체 등)는 등록 후 결과 화면에서 골라 매도로 다시 등록할 수 있습니다.
              입고는 체결가가 없어 입고일 이전 최근 종가로 등록되고, 시세가 없으면 서버에서 제외됩니다.
            </Typography>
            {oversized.map(({ g, size }) => (
              <Alert key={g.accountSeq ?? 'single'} severity="error">
                {multi ? `토스 계좌 #${g.accountSeq}의 ` : ''}요청 크기가 {(size / 1024 / 1024).toFixed(2)}MB로 서버
                한도(1MB)를 넘습니다.
              </Alert>
            ))}
            {multi ? (
              <Alert severity="warning">
                아래 계좌마다 기존 매수·매도 기록을 모두 지우고 해당 토스 계좌의 거래내역으로 차례로 다시 등록합니다.
                한 계좌에서 매도할 보유 수량이 모자라면 그 계좌는 바뀌지 않지만, 앞에서 등록을 마친 계좌는 이미 반영된
                상태로 남습니다.
                <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5 }}>
                  {groups.map((g, i) => (
                    <li key={g.accountSeq ?? i}>
                      {groupTabLabel(g, accounts)}
                      {g.result ? ' (등록 완료)' : failure?.index === i ? ' (실패)' : ''}
                    </li>
                  ))}
                </Box>
              </Alert>
            ) : (
              <Alert severity="warning">
                일괄등록하면 {singleName} 계좌의 기존 매수·매도 기록을 모두 지우고 이 거래내역{' '}
                {single.transactions.length}건으로 다시 등록합니다. 매도할 보유 수량이 모자라면 아무것도 바뀌지 않습니다.
              </Alert>
            )}
            <FormControlLabel
              control={
                <Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              }
              label={
                multi
                  ? `위 거래내역을 확인했고, ${groups.length}개 계좌의 기존 기록을 덮어씁니다.`
                  : `위 거래내역을 확인했고, 기존 ${singleName} 기록을 덮어씁니다.`
              }
            />
            {failure && (
              <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                {multi
                  ? `${groupTabLabel(groups[failure.index], accounts)} 등록에 실패했습니다.\n${failure.message}`
                  : failure.message}
              </Alert>
            )}
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button color="inherit" onClick={onBack} disabled={running || started}>
                다시 입력
              </Button>
              <Button
                variant="contained"
                color="error"
                onClick={submit}
                disabled={!confirmed || tooLarge}
                loading={running}
              >
                {started ? '남은 계좌 다시 시도' : multi ? `일괄등록 (${groups.length}개 계좌)` : '일괄등록'}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

/** 결과: 그룹이 여럿이면 탭으로 나눠 그룹마다 ResultStep */
function ResultTabs({
  groups,
  onGroupChange,
  onRestart,
}: {
  groups: Group[];
  onGroupChange: (index: number, group: Group) => void;
  onRestart: () => void;
}) {
  const { data: accounts } = useAccounts(IMPORT_COMPANY);
  const [tab, setTab] = useState(0);
  const index = Math.min(tab, groups.length - 1);
  const group = groups[index];
  return (
    <Stack spacing={2}>
      {groups.length > 1 && (
        <Tabs value={index} onChange={(_, value: number) => setTab(value)} variant="scrollable" allowScrollButtonsMobile>
          {groups.map((g, i) => (
            <Tab key={g.accountSeq ?? i} label={groupTabLabel(g, accounts)} />
          ))}
        </Tabs>
      )}
      {group.result && (
        <ResultStep
          key={group.accountSeq ?? 'single'}
          transactions={group.transactions}
          result={group.result}
          confirmed={group.confirmed}
          onResubmitted={(result, confirmed) => onGroupChange(index, { ...group, result, confirmed })}
          onRestart={onRestart}
        />
      )}
    </Stack>
  );
}

function ResultStep({
  transactions,
  result,
  confirmed,
  onResubmitted,
  onRestart,
}: {
  transactions: TossTransaction[];
  result: BulkRegisterTossResponse;
  confirmed: TossTransferKey[];
  onResubmitted: (result: BulkRegisterTossResponse, confirmed: TossTransferKey[]) => void;
  onRestart: () => void;
}) {
  const notify = useNotify();
  const register = useBulkRegisterToss();
  const { data: accounts } = useAccounts(IMPORT_COMPANY);
  const account = accounts?.find((a) => a.id === result.accountId);
  // 대여 중으로 본 출고 중 실제 출고로 고른 것 (키 문자열)
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());

  // skipped·lentTransfers에는 isinCode만 오므로 입력 목록에서 심볼을 찾아 보여준다 (securityId는 화면에 노출하지 않음)
  const symbolByIsin = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of transactions) {
      if (tx.isinCode && tx.symbol) map.set(tx.isinCode, tx.symbol);
    }
    return map;
  }, [transactions]);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const resubmit = () => {
    if (checked.size === 0 || register.isPending) return;
    const added = result.lentTransfers
      .filter((l) => checked.has(tossTransferKeyId(l.key)))
      .map((l) => l.key);
    const nextConfirmed = mergeTransferKeys(confirmed, added);
    register.mutate(
      {
        accountId: result.accountId,
        transactionList: transactions,
        confirmedTransfersOut: nextConfirmed,
      },
      {
        onSuccess: (next) => {
          notify(`출고 ${added.length}건을 매도로 처리해 다시 등록했습니다.`);
          setChecked(new Set());
          onResubmitted(next, nextConfirmed);
        },
      },
    );
  };

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Stack spacing={0.5} sx={{ maxWidth: 360 }}>
            <KeyValue
              label="등록한 계좌"
              value={account ? accountLabel(account, accounts) : `토스증권 계좌 #${result.accountId}`}
            />
            <KeyValue label="삭제한 기존 기록" value={`${result.deletedCount}건`} />
            <KeyValue label="등록한 매수·입고" value={`${result.boughtCount}건`} />
            <KeyValue label="처리한 매도·출고" value={`${result.soldCount}건`} />
            <KeyValue label="건너뛴 거래" value={`${result.skipped.length}건`} />
            <KeyValue label="대여 중으로 본 출고" value={`${result.lentTransfers.length}건`} />
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="contained" component={RouterLink} to="/">
              통합잔고로
            </Button>
            <Button color="inherit" onClick={onRestart}>
              새로 입력
            </Button>
          </Stack>
        </CardContent>
      </Card>
      {result.lentTransfers.length > 0 && (
        <Card>
          <CardContent sx={{ pb: 1 }}>
            <Typography variant="subtitle2">대여 중으로 본 출고</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              주식 빌려주기로 보고 매도하지 않은 출고입니다. 타사 이체처럼 실제로 주식이 나간 출고를 고르면 같은
              거래내역으로 다시 등록하면서 최근 매수분부터 매도합니다.
            </Typography>
          </CardContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={stickyCheckboxCellSx({ header: true })} />
                  <TableCell sx={stickyCellSx({ header: true, left: CHECKBOX_COLUMN_WIDTH })}>종목</TableCell>
                  <TableCell>거래일</TableCell>
                  <TableCell align="right">출고 수량</TableCell>
                  <TableCell align="right">미반환 수량</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.lentTransfers.map((l) => {
                  const id = tossTransferKeyId(l.key);
                  return (
                    <TableRow key={id} hover onClick={() => toggle(id)} sx={{ cursor: 'pointer' }}>
                      <TableCell padding="checkbox" sx={stickyCheckboxCellSx()}>
                        <Checkbox
                          checked={checked.has(id)}
                          slotProps={{ input: { 'aria-label': '실제 출고' } }}
                        />
                      </TableCell>
                      <TableCell sx={{ ...stickyCellSx({ left: CHECKBOX_COLUMN_WIDTH }), fontWeight: 600 }}>
                        {symbolByIsin.get(l.key.isinCode) ?? '-'}
                      </TableCell>
                      <TableCell sx={numericSx}>
                        {formatDate(tossTradeDate({ settlementDate: l.key.settlementDate }))}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {formatQuantity(l.key.quantity)}
                      </TableCell>
                      <TableCell align="right" sx={numericSx}>
                        {formatQuantity(l.remainingQuantity)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack spacing={1.5} sx={{ p: 2 }}>
            {register.error && (
              <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                {register.error.message}
              </Alert>
            )}
            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
              <Button
                variant="contained"
                color="error"
                onClick={resubmit}
                disabled={checked.size === 0}
                loading={register.isPending}
              >
                선택한 출고 {checked.size}건을 매도로 다시 등록
              </Button>
            </Stack>
          </Stack>
        </Card>
      )}
      {result.skipped.length > 0 && (
        <Card>
          <Typography variant="subtitle2" sx={{ px: 2, pt: 2 }}>
            건너뛴 거래
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCellSx({ header: true })}>종목</TableCell>
                  <TableCell>유형</TableCell>
                  <TableCell>사유</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.skipped.map((s, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ ...stickyCellSx(), fontWeight: 600 }}>
                      {(s.isinCode && symbolByIsin.get(s.isinCode)) || '-'}
                    </TableCell>
                    <TableCell>
                      <KindChip kind={tossTransactionKind(s)} />
                    </TableCell>
                    <TableCell>{s.reason}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </Stack>
  );
}
