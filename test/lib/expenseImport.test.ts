import type { SheetData } from 'read-excel-file/universal-single-thread';
import {
  buildExpenseImportRequest,
  classifyExpense,
  expenseCategoryLabel,
  groupRowsByMonth,
  isSavingsTransfer,
  MAX_IMPORT_TRANSACTIONS,
  parseBanksaladSheet,
  readBanksaladFile,
  sortByOccurredAt,
  sumByKind,
  type ExpenseImportRow,
} from '../../src/lib/expenseImport';
import { BANKSALAD_HEADER, banksaladSheets, excelDate, excelTime, xlsxFile } from '../xlsxFixture';

describe('classifyExpense', () => {
  const kind = (category: string, subcategory: string | null, content = '가짜상점') =>
    classifyExpense({ category, subcategory, content });

  it('내용에 연금이 있으면 국민연금, 건강이 있으면 건강보험 (분류보다 먼저)', () => {
    expect(kind('금융', '보험', '지역연금자동이체_건강보험공단')).toBe('NATIONAL_PENSION');
    expect(kind('금융', '보험', '지역건강자동이체_건강보험공단')).toBe('HEALTH_INSURANCE');
    expect(kind('식비', '점심', '건강식당')).toBe('HEALTH_INSURANCE');
  });

  it('세무서에 낸 부가세·종합소득세는 관리비로 분류돼 있어도 기타 (다른 규칙보다 먼저)', () => {
    expect(kind('주거/통신', '관리비', '관악(145)부가세')).toBe('OTHER');
    expect(kind('주거/통신', '관리비', '관악(145)종합세')).toBe('OTHER');
    expect(kind('금융', '세금/과태료', '관악세무서')).toBe('OTHER');
    expect(kind('주거/통신', '관리비', '(주)가짜관리사무소')).toBe('UTILITY');
  });

  it('주거/통신의 전기세·가스비·관리비·수도는 공과금, 나머지는 고정비', () => {
    expect(kind('주거/통신', '전기세')).toBe('UTILITY');
    expect(kind('주거/통신', '가스비')).toBe('UTILITY');
    expect(kind('주거/통신', '관리비')).toBe('UTILITY');
    expect(kind('주거/통신', '수도요금')).toBe('UTILITY');
    expect(kind('주거/통신', '월세')).toBe('FIXED');
    expect(kind('주거/통신', '휴대폰')).toBe('FIXED');
    expect(kind('주거/통신', null)).toBe('FIXED');
  });

  it('금융/보험과 온라인쇼핑/서비스구독은 고정비, 나머지 금융은 기타', () => {
    expect(kind('금융', '보험')).toBe('FIXED');
    expect(kind('온라인쇼핑', '서비스구독')).toBe('FIXED');
    expect(kind('금융', '은행')).toBe('OTHER');
    expect(kind('금융', '증권/투자')).toBe('OTHER');
    expect(kind('금융', '카드')).toBe('OTHER');
    expect(kind('금융', null)).toBe('OTHER');
  });

  it('나머지는 생활비', () => {
    expect(kind('식비', '점심')).toBe('LIVING');
    expect(kind('온라인쇼핑', '인터넷쇼핑')).toBe('LIVING');
    expect(kind('온라인쇼핑', '앱스토어')).toBe('LIVING');
    expect(kind('교통', null)).toBe('LIVING');
  });
});

/** 파싱 단위 테스트용 시트 (읽은 뒤의 셀 값: 날짜·시간은 Date, 나머지는 글자·숫자) */
const header = BANKSALAD_HEADER;
const dateCell = (iso: string) => new Date(`${iso}T00:00:00Z`);
const timeCell = (time: string) => new Date(Date.UTC(1899, 11, 30) + excelTime(time) * 86_400_000);
const sheet = (...rows: SheetData): SheetData => [header, ...rows];

describe('isSavingsTransfer', () => {
  const is = (category: string, subcategory: string | null) => isSavingsTransfer({ category, subcategory });

  it('대분류가 금융이고 소분류에 증권·투자·저축·예금·적금이 있으면 저축·투자 이동', () => {
    expect(is('금융', '증권/투자')).toBe(true);
    expect(is('금융', '저축')).toBe(true);
    expect(is('금융', '예금')).toBe(true);
    expect(is('금융', '적금')).toBe(true);
    expect(is('금융', '청약저축')).toBe(true);
  });

  it('금융이어도 보험·세금 같은 다른 소분류나 소분류가 없으면 아니다', () => {
    expect(is('금융', '보험')).toBe(false);
    expect(is('금융', '세금/과태료')).toBe(false);
    expect(is('금융', null)).toBe(false);
  });

  it('대분류가 금융이 아니면 소분류에 단어가 있어도 아니다', () => {
    expect(is('식비', '투자')).toBe(false);
    expect(is('미분류', '예금')).toBe(false);
  });

  it('종류는 기타로 분류된다 (계좌번호만 있는 내용)', () => {
    expect(classifyExpense({ category: '금융', subcategory: '증권/투자', content: '6064152899286' })).toBe('OTHER');
  });
});

describe('parseBanksaladSheet', () => {
  it('지출만 남기고 부호를 뒤집는다 (지출 양수, 환불 음수), 이체·수입·금액 0은 뺀다', () => {
    const result = parseBanksaladSheet(
      sheet(
        [dateCell('2026-03-05'), timeCell('19:08:06'), '지출', '식비', '점심', '가짜식당', -12000, 'KRW', '가짜카드', null],
        [dateCell('2026-03-06'), timeCell('09:00:00'), '지출', '식비', '점심', '가짜식당', 3000, 'KRW', '가짜카드', null],
        [dateCell('2026-03-07'), timeCell('10:00:00'), '이체', '미분류', '내계좌이체', '카드대금', -500000, 'KRW', '가짜은행', null],
        [dateCell('2026-03-08'), timeCell('10:00:00'), '수입', '급여', '급여', '월급', 3000000, 'KRW', '가짜은행', null],
        [dateCell('2026-03-09'), timeCell('10:00:00'), '지출', '식비', '점심', '무료쿠폰', 0, 'KRW', '가짜카드', null],
        [null, null, null, null, null, null, null, null, null, null],
      ),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows.map((r) => [r.occurredAt, r.amount])).toEqual([
      ['2026-03-05T19:08:06', 12000],
      ['2026-03-06T09:00:00', -3000],
    ]);
    expect(result.data.excludedCount).toBe(2);
    expect(result.data.zeroAmountCount).toBe(1);
    expect([result.data.from, result.data.to]).toEqual(['2026-03-05', '2026-03-06']);
    expect(result.data.rows[0]).toMatchObject({ row: 2, category: '식비', subcategory: '점심', content: '가짜식당', paymentMethod: '가짜카드', kind: 'LIVING' });
  });

  it('기간은 지출 거래 날짜의 최소·최대 (이체·수입 날짜는 보지 않는다)', () => {
    const result = parseBanksaladSheet(
      sheet(
        [dateCell('2026-01-01'), timeCell('10:00:00'), '수입', '급여', '급여', '월급', 100, 'KRW', 'a', null],
        [dateCell('2026-05-20'), timeCell('10:00:00'), '지출', '식비', '점심', 'b', -100, 'KRW', 'a', null],
        [dateCell('2026-02-10'), timeCell('10:00:00'), '지출', '식비', '점심', 'c', -100, 'KRW', 'a', null],
        [dateCell('2026-12-31'), timeCell('10:00:00'), '이체', '미분류', '내계좌이체', 'd', -100, 'KRW', 'a', null],
      ),
    );
    expect(result.ok && [result.data.from, result.data.to]).toEqual(['2026-02-10', '2026-05-20']);
  });

  it('날짜·시간이 일련번호(숫자)나 글자로 와도 같은 일시로 읽는다', () => {
    const result = parseBanksaladSheet(
      sheet(
        [excelDate('2026-12-14'), 0.7972916666666667, '지출', '식비', '점심', 'a', -1, 'KRW', 'x', null],
        ['2026.03.05', '07:05', '지출', '식비', '점심', 'b', '-2,000', 'KRW', 'x', null],
        [dateCell('2026-01-01'), null, '지출', '식비', '점심', 'c', -3, 'KRW', 'x', null],
      ),
    );
    expect(result.ok && result.data.rows.map((r) => [r.occurredAt, r.amount])).toEqual([
      ['2026-12-14T19:08:06', 1],
      ['2026-03-05T07:05:00', 2000],
      ['2026-01-01T00:00:00', 3],
    ]);
  });

  it('시간은 초 단위로 반올림하고 자정을 넘기지 않는다', () => {
    const result = parseBanksaladSheet(
      sheet(
        [excelDate('2026-03-05'), 0.50000868, '지출', '식비', '점심', 'a', -1, 'KRW', 'x', null],
        [excelDate('2026-03-05'), 0.9999999999, '지출', '식비', '점심', 'b', -1, 'KRW', 'x', null],
      ),
    );
    expect(result.ok && result.data.rows.map((r) => r.occurredAt)).toEqual(['2026-03-05T12:00:01', '2026-03-05T23:59:59']);
  });

  it('종류를 자동 분류하고, 소분류가 비면 null, 분류가 비면 미분류로 둔다', () => {
    const result = parseBanksaladSheet(
      sheet(
        [dateCell('2026-03-05'), null, '지출', '주거/통신', '월세', '가짜월세', -500000, 'KRW', 'x', null],
        [dateCell('2026-03-05'), null, '지출', '금융', '보험', '지역건강자동이체_건강보험공단', -100000, 'KRW', 'x', null],
        [dateCell('2026-03-05'), null, '지출', null, '  ', '이름없음', -100, 'KRW', 'x', null],
      ),
    );
    expect(result.ok && result.data.rows.map((r) => [r.kind, r.category, r.subcategory])).toEqual([
      ['FIXED', '주거/통신', '월세'],
      ['HEALTH_INSURANCE', '금융', '보험'],
      ['LIVING', '미분류', null],
    ]);
  });

  it('서버 글자 수 한도에 맞춰 자른다', () => {
    const result = parseBanksaladSheet(
      sheet([dateCell('2026-03-05'), null, '지출', '가'.repeat(60), '나'.repeat(60), '다'.repeat(300), -1, 'KRW', '라'.repeat(150), null]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const row = result.data.rows[0];
    expect([row.category.length, row.subcategory?.length, row.content.length, row.paymentMethod.length]).toEqual([50, 50, 200, 100]);
  });

  it('열 제목이 다르면 뱅크샐러드 파일이 아니라고 안내한다', () => {
    const result = parseBanksaladSheet([['A', 'B'], [1, 2]]);
    expect(result).toEqual({ ok: false, error: expect.stringContaining('뱅크샐러드 내보내기 파일이 아닙니다') });
    expect(parseBanksaladSheet([])).toMatchObject({ ok: false });
  });

  it('지출이 하나도 없으면 등록할 수 없다고 안내한다', () => {
    const result = parseBanksaladSheet(
      sheet([dateCell('2026-03-07'), null, '이체', '미분류', '내계좌이체', '카드대금', -500000, 'KRW', 'x', null]),
    );
    expect(result).toEqual({ ok: false, error: expect.stringContaining('지출 거래가 없어') });
  });

  it('읽을 수 없는 날짜·금액과 원화가 아닌 거래는 행 번호와 함께 거절한다', () => {
    const bad = (row: SheetData[number]) => parseBanksaladSheet(sheet(row));
    expect(bad(['언젠가', null, '지출', '식비', '점심', 'a', -1, 'KRW', 'x', null])).toEqual({
      ok: false,
      error: '2행의 날짜를 읽지 못했습니다.',
    });
    expect(bad([dateCell('2026-03-05'), '아침', '지출', '식비', '점심', 'a', -1, 'KRW', 'x', null])).toEqual({
      ok: false,
      error: '2행의 시간을 읽지 못했습니다.',
    });
    expect(bad([dateCell('2026-03-05'), null, '지출', '식비', '점심', 'a', -1.5, 'KRW', 'x', null])).toEqual({
      ok: false,
      error: '2행의 금액이 원 단위 정수가 아닙니다.',
    });
    expect(bad([dateCell('2026-03-05'), null, '지출', '식비', '점심', 'a', -1, 'USD', 'x', null])).toEqual({
      ok: false,
      error: expect.stringContaining('2행이 원화(KRW)가 아닌 USD 거래'),
    });
  });
});

describe('readBanksaladFile', () => {
  it('실제 파일 구조(두 시트, 날짜·시간 서식 셀, 공유 문자열)의 .xlsx에서 지출을 읽는다', async () => {
    const result = await readBanksaladFile(
      xlsxFile(
        banksaladSheets([
          { date: '2026-12-14', time: '19:08:06', amount: -4500, category: '식비', subcategory: '카페', content: '가짜카페' },
          { date: '2026-12-13', time: '08:30:00', type: '이체', category: '미분류', subcategory: '내계좌이체', content: '카드대금', amount: -900000 },
          { date: '2026-12-12', time: '23:59:59', type: '지출', category: '주거/통신', subcategory: '전기세', content: '가짜전력', amount: -35000 },
        ]),
      ),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows.map((r) => [r.occurredAt, r.content, r.amount, r.kind])).toEqual([
      ['2026-12-14T19:08:06', '가짜카페', 4500, 'LIVING'],
      ['2026-12-12T23:59:59', '가짜전력', 35000, 'UTILITY'],
    ]);
    expect(result.data.excludedCount).toBe(1);
    expect([result.data.from, result.data.to]).toEqual(['2026-12-12', '2026-12-14']);
  });

  it('"가계부 내역" 시트가 없으면 뱅크샐러드 파일이 아니라고 안내한다', async () => {
    const result = await readBanksaladFile(xlsxFile({ 뱅샐현황: [['항목'], ['값']] }));
    expect(result).toEqual({ ok: false, error: expect.stringContaining('"가계부 내역" 시트가 없습니다') });
  });

  it('열 제목이 다른 시트는 뱅크샐러드 파일이 아니라고 안내한다', async () => {
    const result = await readBanksaladFile(xlsxFile({ '가계부 내역': [['이름', '값'], ['a', 1]] }));
    expect(result).toEqual({ ok: false, error: expect.stringContaining('뱅크샐러드 내보내기 파일이 아닙니다') });
  });

  it('엑셀이 아닌 파일은 읽지 못했다고 안내한다', async () => {
    const result = await readBanksaladFile(new File(['날짜,시간\n'], 'a.csv', { type: 'text/csv' }));
    expect(result).toEqual({ ok: false, error: expect.stringContaining('엑셀 파일(.xlsx)을 읽지 못했습니다') });
  });
});

describe('sumByKind·buildExpenseImportRequest', () => {
  const row = (over: Partial<ExpenseImportRow>): ExpenseImportRow => ({
    row: 2,
    occurredAt: '2026-03-05T10:00:00',
    category: '식비',
    subcategory: null,
    content: '가짜식당',
    amount: 1000,
    paymentMethod: '가짜카드',
    kind: 'LIVING',
    ...over,
  });

  it('종류별로 합산하고 환불은 뺀다', () => {
    const totals = sumByKind([row({ amount: 1000 }), row({ amount: -300 }), row({ kind: 'FIXED', amount: 500 })]);
    expect(totals).toEqual({
      NATIONAL_PENSION: 0,
      HEALTH_INSURANCE: 0,
      LIVING: 700,
      UTILITY: 0,
      FIXED: 500,
      OTHER: 0,
    });
  });

  it('등록 본문의 금액은 문자열이고 환불은 음수다', () => {
    expect(buildExpenseImportRequest([row({ amount: -300, subcategory: '점심', kind: 'OTHER' })], '2026-03-01', '2026-03-31')).toEqual({
      from: '2026-03-01',
      to: '2026-03-31',
      transactions: [
        {
          occurredAt: '2026-03-05T10:00:00',
          category: '식비',
          subcategory: '점심',
          content: '가짜식당',
          amount: '-300',
          paymentMethod: '가짜카드',
          kind: 'OTHER',
        },
      ],
    });
  });

  it('등록 한도는 서버와 같은 3,000건', () => {
    expect(MAX_IMPORT_TRANSACTIONS).toBe(3000);
  });
});

describe('groupRowsByMonth·sortByOccurredAt', () => {
  const at = (row: number, occurredAt: string) => ({ row, occurredAt });

  it('월(YYYY-MM)별로 묶고 월은 오름차순, 월 안의 순서는 입력 순서를 지킨다', () => {
    const groups = groupRowsByMonth([
      at(2, '2026-03-05T10:00:00'),
      at(3, '2026-01-31T23:59:59'),
      at(4, '2026-03-01T00:00:00'),
      at(5, '2025-12-25T08:00:00'),
    ]);
    expect(groups.map((g) => g.month)).toEqual(['2025-12', '2026-01', '2026-03']);
    expect(groups[2].rows.map((r) => r.row)).toEqual([2, 4]);
  });

  it('거래가 없으면 빈 목록', () => {
    expect(groupRowsByMonth([])).toEqual([]);
  });

  it('최신순(시각 내림차순)으로 정렬하고 같은 시각은 행 번호순이며, 원본은 바꾸지 않는다', () => {
    const rows = [at(5, '2026-03-05T10:00:00'), at(2, '2026-03-05T10:00:00'), at(3, '2026-02-28T23:00:00')];
    expect(sortByOccurredAt(rows).map((r) => r.row)).toEqual([2, 5, 3]);
    expect(rows.map((r) => r.row)).toEqual([5, 2, 3]);
  });
});

describe('expenseCategoryLabel', () => {
  it('소분류가 있으면 "대분류 / 소분류", 없으면 대분류만', () => {
    expect(expenseCategoryLabel({ category: '주거/통신', subcategory: '월세' })).toBe('주거/통신 / 월세');
    expect(expenseCategoryLabel({ category: '미분류', subcategory: null })).toBe('미분류');
  });
});
