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
import { useAccounts, useBulkRegisterKis, useBulkRegisterKiwoom, useCreateAccount } from '../api/queries';
import type {
  Account,
  BulkRegisterTradesResponse,
  KisOrderExecution,
  KisSkippedTransaction,
  KiwoomSkippedTransaction,
  KiwoomTransaction,
} from '../api/types';
import { accountLabel } from '../lib/account';
import {
  BROKER_BODY_LIMIT_BYTES,
  brokerAccountBundles,
  brokerAccountName,
  type BrokerImportCompany,
  type BrokerImportGroup,
  brokerRequestBodySize,
  brokerTradeRow,
  type BrokerTradeSide,
  parseBrokerImport,
} from '../lib/brokerImport';
import { FALL_COLOR, formatDate, formatPrice, formatQuantity, RISE_COLOR } from '../lib/format';
import { securityCompanyLabel } from '../lib/securityCompany';
import { stickyCellSx } from '../lib/stickyColumn';
import { AccountSelect } from './AccountSelect';
import { EmptyState, KeyValue } from './common';
import { useNotify } from './Notifier';

const numericSx = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const;
const ROWS_PER_PAGE = 100;

type Skipped = KisSkippedTransaction | KiwoomSkippedTransaction;
type Result = BulkRegisterTradesResponse<Skipped>;

/** 등록할 계좌: 계좌 id, 'new' = 새 일반 계좌를 먼저 만들어 등록, null = 서버 기본값(첫 계좌, 없으면 새 일반 계좌) */
type Target = number | 'new' | null;

interface Group extends BrokerImportGroup {
  target: Target;
  /** target 'new'로 만든 계좌 (다시 시도할 때 또 만들지 않는다) */
  createdAccountId?: number;
  result?: Result;
}

interface BundleChoice {
  checked: boolean;
  target: Target;
}

type Step = { name: 'input' } | { name: 'preview'; groups: Group[] } | { name: 'result'; groups: Group[] };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const PLACEHOLDER: Record<BrokerImportCompany, string> = {
  KOREA_INVESTMENT: '[ { "accountNo": "12345678-01", "transactionList": [ { "side": "BUY", "orderDate": "2026-01-05", ... } ] } ]',
  KIWOOM: '[ { "accountNo": "1234-5678", "transactionList": [ { "side": "BUY", "tradeDate": "2026-01-07", ... } ] } ]',
};

const DATE_NOTE: Record<BrokerImportCompany, string> = {
  KOREA_INVESTMENT:
    '매수일·매도일은 주문일(해외는 현지 날짜)이고, 종목은 종목 코드와 통화로 찾습니다. 미국 주식의 구매 환율은 주문일 환율입니다.',
  KIWOOM:
    '매수일·매도일은 체결일(없으면 거래일자)이고, 종목은 ISIN으로 찾습니다. 미국 주식의 구매 환율은 그날 환율입니다.',
};

const targetName = (
  company: BrokerImportCompany,
  group: Group,
  accounts: readonly Account[] | undefined,
): string => {
  const companyName = securityCompanyLabel(company);
  const id = group.result?.accountId ?? group.createdAccountId ?? group.target;
  if (typeof id === 'number') {
    const account = accounts?.find((a) => a.id === id);
    return account ? accountLabel(account, accounts) : `${companyName} 계좌 #${id}`;
  }
  if (id === 'new') return `새 ${companyName} 일반 계좌`;
  return accounts && accounts.length > 0 ? `첫 ${companyName} 계좌` : `새 ${companyName} 일반 계좌`;
};

const groupTabLabel = (company: BrokerImportCompany, group: Group, accounts: readonly Account[] | undefined) =>
  `${brokerAccountName(group)} → ${targetName(company, group, accounts)} · ${group.transactions.length}건`;

/**
 * 한국투자증권·키움증권 거래내역 일괄등록: JSON 입력 → 미리보기 → 확인 후 계좌마다 POST /balance/kis·/balance/kiwoom.
 * 토스와 같은 흐름이지만 빌려주기·결제일 보정이 없다. companySelect는 입력 단계 맨 위에 그대로 둔다
 */
export function BrokerImportFlow({
  company,
  companySelect,
}: {
  company: BrokerImportCompany;
  companySelect: ReactNode;
}) {
  const [step, setStep] = useState<Step>({ name: 'input' });
  const [text, setText] = useState('');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [choices, setChoices] = useState<ReadonlyMap<number, BundleChoice>>(() => new Map());

  if (step.name === 'preview') {
    return (
      <PreviewStep
        company={company}
        groups={step.groups}
        onGroupsChange={(groups) => setStep({ name: 'preview', groups })}
        onBack={() => setStep({ name: 'input' })}
        onDone={(groups) => setStep({ name: 'result', groups })}
      />
    );
  }
  if (step.name === 'result') {
    return (
      <ResultTabs
        company={company}
        groups={step.groups}
        onRestart={() => {
          setText('');
          setChoices(new Map());
          setStep({ name: 'input' });
        }}
      />
    );
  }
  return (
    <InputStep
      company={company}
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
  );
}

function InputStep({
  company,
  companySelect,
  text,
  onTextChange,
  accountId,
  onAccountChange,
  choices,
  onChoicesChange,
  onPreview,
}: {
  company: BrokerImportCompany;
  companySelect: ReactNode;
  text: string;
  onTextChange: (text: string) => void;
  accountId: number | null;
  onAccountChange: (accountId: number | null) => void;
  choices: ReadonlyMap<number, BundleChoice>;
  onChoicesChange: (choices: ReadonlyMap<number, BundleChoice>) => void;
  onPreview: (groups: Group[]) => void;
}) {
  const companyName = securityCompanyLabel(company);
  const { data: accounts } = useAccounts(company);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bundles = useMemo(() => brokerAccountBundles(text), [text]);
  const choiceOf = (index: number, count: number): BundleChoice =>
    choices.get(index) ?? { checked: count > 0, target: null };
  const setChoice = (index: number, choice: BundleChoice) => onChoicesChange(new Map(choices).set(index, choice));

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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

  /** 계좌별 응답에서 고른 계좌와 등록할 계좌를 그룹으로 (문제가 있으면 오류 문구) */
  const bundleGroups = (parsed: BrokerImportGroup[]): Group[] | string => {
    const selected = parsed
      .map((g) => ({ g, choice: choiceOf(g.index ?? 0, g.transactions.length) }))
      .filter(({ choice }) => choice.checked);
    if (selected.length === 0) return '등록할 계좌를 하나 이상 고르세요.';
    const missing = selected.find(({ choice }) => choice.target === null);
    if (missing) return `${brokerAccountName(missing.g)}을 등록할 계좌를 고르세요.`;
    const used = new Set<number>();
    for (const { choice } of selected) {
      if (typeof choice.target !== 'number') continue;
      if (used.has(choice.target)) {
        const account = accounts?.find((a) => a.id === choice.target);
        const name = account ? accountLabel(account, accounts) : `계좌 #${choice.target}`;
        return `${name}을 두 계좌에 함께 고를 수 없습니다. 나중 등록이 앞 등록을 덮어씁니다.`;
      }
      used.add(choice.target);
    }
    return selected.map(({ g, choice }) => ({ ...g, target: choice.target }));
  };

  const preview = () => {
    const parsed = parseBrokerImport(company, text);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    const groups: Group[] | string = bundles
      ? bundleGroups(parsed.groups)
      : [{ ...parsed.groups[0], target: accountId }];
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
                allLabel={accounts && accounts.length > 0 ? `첫 ${companyName} 계좌` : '새 일반 계좌'}
                size="small"
                width={240}
                helperText={
                  accounts && accounts.length === 0
                    ? `${companyName} 계좌가 없어 등록할 때 일반 계좌가 만들어집니다.`
                    : '이 계좌의 기록을 거래내역으로 다시 등록합니다.'
                }
              />
            )}
          </Stack>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <Button variant="outlined" startIcon={<UploadFileOutlined />} onClick={() => fileRef.current?.click()}>
              JSON 파일 선택
            </Button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={readFile} />
            <Typography variant="body2" color="text.secondary">
              {fileName ?? '또는 아래에 JSON을 붙여넣으세요.'}
            </Typography>
          </Stack>
          <TextField
            label="거래내역 JSON"
            placeholder={PLACEHOLDER[company]}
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
              <Typography variant="subtitle2">계좌별 등록 대상</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                증권사 계좌번호는 이 서비스의 계좌와 연결되지 않습니다. 고른 계좌마다 기존 기록을 지우고 차례로 다시
                등록합니다.
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox" />
                      <TableCell>{companyName} 계좌</TableCell>
                      <TableCell align="right">거래</TableCell>
                      <TableCell>등록할 계좌</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {bundles.map((bundle) => {
                      const choice = choiceOf(bundle.index, bundle.count);
                      const empty = bundle.count === 0;
                      const name = brokerAccountName(bundle);
                      return (
                        <TableRow key={bundle.index}>
                          <TableCell padding="checkbox">
                            <Checkbox
                              checked={!empty && choice.checked}
                              disabled={empty}
                              onChange={(e) => setChoice(bundle.index, { ...choice, checked: e.target.checked })}
                              slotProps={{ input: { 'aria-label': `${name} 등록` } }}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{name}</TableCell>
                          <TableCell align="right" sx={numericSx}>
                            {bundle.count}건
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              label={`${name} 등록 대상`}
                              value={choice.target === null ? '' : String(choice.target)}
                              disabled={empty || !choice.checked}
                              onChange={(e) =>
                                setChoice(bundle.index, {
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

const SIDE_LABEL: Record<BrokerTradeSide, string> = { buy: '매수', sell: '매도', other: '기타' };
const SIDE_COLOR: Partial<Record<BrokerTradeSide, string>> = { buy: RISE_COLOR, sell: FALL_COLOR };

function SideChip({ side, text }: { side: BrokerTradeSide; text?: string | null }) {
  const color = SIDE_COLOR[side];
  return (
    <Chip
      size="small"
      variant="outlined"
      label={side === 'other' ? text || SIDE_LABEL.other : SIDE_LABEL[side]}
      sx={color ? { color, borderColor: color } : undefined}
    />
  );
}

type Filter = 'all' | BrokerTradeSide | 'skipped';

function TradeGrid({ company, group }: { company: BrokerImportCompany; group: Group }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const rows = useMemo(
    () => group.transactions.map((tx, index) => ({ index, ...brokerTradeRow(company, tx) })),
    [company, group.transactions],
  );
  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (filter === 'all') return true;
        if (filter === 'skipped') return row.skipReason !== null;
        return row.side === filter;
      }),
    [rows, filter],
  );
  const pageRows = filtered.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
  const count = (f: Filter) =>
    f === 'all' ? rows.length : f === 'skipped' ? rows.filter((r) => r.skipReason).length : rows.filter((r) => r.side === f).length;
  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: '전체' },
    { value: 'buy', label: '매수' },
    { value: 'sell', label: '매도' },
    { value: 'skipped', label: '제외 예상' },
  ];

  return (
    <Card>
      <Stack direction="row" sx={{ px: 2, pt: 2, pb: 1 }}>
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
            .filter((f) => f.value === 'all' || count(f.value) > 0)
            .map((f) => (
              <ToggleButton key={f.value} value={f.value} sx={{ px: 1.5 }}>
                {f.label} {count(f.value)}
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
                  <TableCell>구분</TableCell>
                  <TableCell>시장</TableCell>
                  <TableCell align="right">수량</TableCell>
                  <TableCell align="right">단가</TableCell>
                  <TableCell>비고</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row) => (
                  <TableRow key={row.index} hover sx={row.skipReason ? { opacity: 0.55 } : undefined}>
                    <TableCell sx={{ ...stickyCellSx(), fontWeight: 600 }}>{row.symbol ?? '-'}</TableCell>
                    <TableCell align="right" sx={numericSx}>
                      {row.index + 1}
                    </TableCell>
                    <TableCell sx={numericSx}>{formatDate(row.date)}</TableCell>
                    <TableCell>
                      <SideChip side={row.side} text={row.sideText} />
                    </TableCell>
                    <TableCell sx={numericSx}>{row.market}</TableCell>
                    <TableCell align="right" sx={numericSx}>
                      {row.quantity === null ? '-' : formatQuantity(row.quantity)}
                    </TableCell>
                    <TableCell align="right" sx={numericSx}>
                      {row.price === null ? '-' : formatPrice(row.price, row.currency)}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {row.skipReason && (
                        <Typography variant="caption" color="text.secondary">
                          {row.skipReason}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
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
            labelDisplayedRows={({ from, to, count: total }) => `${from}–${to} / ${total}건`}
          />
        </>
      )}
    </Card>
  );
}

function PreviewStep({
  company,
  groups,
  onGroupsChange,
  onBack,
  onDone,
}: {
  company: BrokerImportCompany;
  groups: Group[];
  onGroupsChange: (groups: Group[]) => void;
  onBack: () => void;
  onDone: (groups: Group[]) => void;
}) {
  const notify = useNotify();
  const registerKis = useBulkRegisterKis();
  const registerKiwoom = useBulkRegisterKiwoom();
  const createAccount = useCreateAccount();
  const { data: accounts } = useAccounts(company);
  const [tab, setTab] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ index: number; message: string } | null>(null);
  const companyName = securityCompanyLabel(company);

  const multi = groups.length > 1;
  const index = Math.min(tab, groups.length - 1);
  const current = groups[index];
  const oversized = useMemo(
    () =>
      groups
        .map((g) => ({ g, size: brokerRequestBodySize(g.transactions) }))
        .filter(({ size }) => size > BROKER_BODY_LIMIT_BYTES),
    [groups],
  );
  const tooLarge = oversized.length > 0;
  const started = groups.some((g) => g.result);

  const post = (accountId: number | undefined, group: Group): Promise<Result> =>
    company === 'KOREA_INVESTMENT'
      ? registerKis.mutateAsync({
          accountId,
          transactionList: group.transactions as KisOrderExecution[],
        })
      : registerKiwoom.mutateAsync({
          accountId,
          transactionList: group.transactions as KiwoomTransaction[],
        });

  /** 아직 등록하지 않은 계좌를 순서대로 등록하고, 실패하면 거기서 멈춘다 */
  const submit = async () => {
    if (!confirmed || tooLarge || running) return;
    setRunning(true);
    setFailure(null);
    let next = groups;
    const update = (i: number, patch: Partial<Group>) => {
      next = next.map((g, j) => (j === i ? { ...g, ...patch } : g));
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
            accountId = (await createAccount.mutateAsync({ securityCompany: company })).id;
            update(i, { createdAccountId: accountId });
          }
        }
        update(i, { result: await post(accountId, group) });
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
      `${companyName} 거래내역 일괄등록을 마쳤습니다.${multi ? ` (${next.length}개 계좌)` : ''} (매수 ${bought}건 · 매도 ${sold}건)`,
    );
    onDone(next);
  };

  const single = groups[0];
  const singleName = single.target === null ? companyName : targetName(company, single, accounts);

  return (
    <Stack spacing={2}>
      {multi && (
        <Tabs value={index} onChange={(_, value: number) => setTab(value)} variant="scrollable" allowScrollButtonsMobile>
          {groups.map((g, i) => (
            <Tab key={g.index ?? i} label={`${groupTabLabel(company, g, accounts)}${g.result ? ' · 완료' : ''}`} />
          ))}
        </Tabs>
      )}
      <TradeGrid key={current.index ?? 'single'} company={company} group={current} />

      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              {DATE_NOTE[company]} 매도는 최근 매수분부터 차감됩니다. 이 서비스에 없는 종목은 서버에서 제외됩니다.
            </Typography>
            {oversized.map(({ g, size }) => (
              <Alert key={g.index ?? 'single'} severity="error">
                {multi ? `${brokerAccountName(g)}의 ` : ''}요청 크기가 {(size / 1024 / 1024).toFixed(2)}MB로 서버
                한도(1MB)를 넘습니다.
              </Alert>
            ))}
            {multi ? (
              <Alert severity="warning">
                아래 계좌마다 기존 매수·매도 기록을 모두 지우고 해당 거래내역으로 차례로 다시 등록합니다. 한 계좌에서
                매도할 보유 수량이 모자라면 그 계좌는 바뀌지 않지만, 앞에서 등록을 마친 계좌는 이미 반영된 상태로
                남습니다.
                <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5 }}>
                  {groups.map((g, i) => (
                    <li key={g.index ?? i}>
                      {groupTabLabel(company, g, accounts)}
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
              control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}
              label={
                multi
                  ? `위 거래내역을 확인했고, ${groups.length}개 계좌의 기존 기록을 덮어씁니다.`
                  : `위 거래내역을 확인했고, 기존 ${singleName} 기록을 덮어씁니다.`
              }
            />
            {failure && (
              <Alert severity="error" sx={{ whiteSpace: 'pre-line' }}>
                {multi
                  ? `${groupTabLabel(company, groups[failure.index], accounts)} 등록에 실패했습니다.\n${failure.message}`
                  : failure.message}
              </Alert>
            )}
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button color="inherit" onClick={onBack} disabled={running || started}>
                다시 입력
              </Button>
              <Button variant="contained" color="error" onClick={submit} disabled={!confirmed || tooLarge} loading={running}>
                {started ? '남은 계좌 다시 시도' : multi ? `일괄등록 (${groups.length}개 계좌)` : '일괄등록'}
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

function ResultTabs({
  company,
  groups,
  onRestart,
}: {
  company: BrokerImportCompany;
  groups: Group[];
  onRestart: () => void;
}) {
  const { data: accounts } = useAccounts(company);
  const [tab, setTab] = useState(0);
  const index = Math.min(tab, groups.length - 1);
  const group = groups[index];
  const result = group.result;
  const account = result && accounts?.find((a) => a.id === result.accountId);

  return (
    <Stack spacing={2}>
      {groups.length > 1 && (
        <Tabs value={index} onChange={(_, value: number) => setTab(value)} variant="scrollable" allowScrollButtonsMobile>
          {groups.map((g, i) => (
            <Tab key={g.index ?? i} label={groupTabLabel(company, g, accounts)} />
          ))}
        </Tabs>
      )}
      {result && (
        <>
          <Card>
            <CardContent>
              <Stack spacing={0.5} sx={{ maxWidth: 360 }}>
                <KeyValue
                  label="등록한 계좌"
                  value={
                    account
                      ? accountLabel(account, accounts)
                      : `${securityCompanyLabel(company)} 계좌 #${result.accountId}`
                  }
                />
                <KeyValue label="삭제한 기존 기록" value={`${result.deletedCount}건`} />
                <KeyValue label="등록한 매수" value={`${result.boughtCount}건`} />
                <KeyValue label="처리한 매도" value={`${result.soldCount}건`} />
                <KeyValue label="건너뛴 거래" value={`${result.skipped.length}건`} />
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
                      <TableCell>거래일</TableCell>
                      <TableCell>구분</TableCell>
                      <TableCell>사유</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.skipped.map((s, i) => {
                      const date = 'orderDate' in s ? s.orderDate : s.tradeDate;
                      const side = s.side === 'BUY' ? 'buy' : s.side === 'SELL' ? 'sell' : 'other';
                      return (
                        <TableRow key={i}>
                          <TableCell sx={{ ...stickyCellSx(), fontWeight: 600 }}>{s.symbol ?? '-'}</TableCell>
                          <TableCell sx={numericSx}>{formatDate(date)}</TableCell>
                          <TableCell>
                            <SideChip side={side} text={s.side} />
                          </TableCell>
                          <TableCell>{s.reason}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          )}
        </>
      )}
    </Stack>
  );
}
