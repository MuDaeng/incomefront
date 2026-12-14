/**
 * 테스트용 .xlsx 파일 만들기 (엑셀을 열지 않고 zip 안의 XML을 직접 쓴다).
 * 뱅크샐러드 내보내기와 같은 구조: 글자는 sharedStrings, 날짜·시간은 숫자 일련번호에 날짜·시간 서식(styles)을 붙인다.
 * 내용은 모두 가짜 값이다. 실제 거래내역 파일은 저장소에 두지 않는다
 */
import { strToU8, zipSync } from 'fflate';

export type XlsxCell = string | number | null | { date: number } | { time: number };
export type XlsxSheets = Record<string, XlsxCell[][]>;

const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' → 엑셀 날짜 일련번호 (1900 체계, 2026-12-14 = 46370) */
export const excelDate = (iso: string): number => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DAY_MS;

/** 'HH:mm:ss' → 하루 중 비율 (뱅크샐러드 "시간" 칸, 0.7972916…) */
export const excelTime = (time: string): number => {
  const [h, m, s] = time.split(':').map(Number);
  return (h * 3600 + m * 60 + s) / 86_400;
};

const escapeXml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const columnName = (i: number) => String.fromCharCode(65 + i);

export function buildXlsx(sheets: XlsxSheets): Uint8Array {
  const names = Object.keys(sheets);
  const strings: string[] = [];
  const stringIndex = (value: string) => {
    const found = strings.indexOf(value);
    if (found >= 0) return found;
    strings.push(value);
    return strings.length - 1;
  };

  const sheetXml = (rows: XlsxCell[][]) => {
    const body = rows
      .map((row, r) => {
        const cells = row
          .map((cell, c) => {
            const ref = `${columnName(c)}${r + 1}`;
            if (cell === null) return '';
            if (typeof cell === 'string') return `<c r="${ref}" t="s"><v>${stringIndex(cell)}</v></c>`;
            if (typeof cell === 'number') return `<c r="${ref}"><v>${cell}</v></c>`;
            // styles.xml의 cellXfs: 1 = 날짜(yyyy-mm-dd), 2 = 시간(h:mm:ss)
            return 'date' in cell
              ? `<c r="${ref}" s="1"><v>${cell.date}</v></c>`
              : `<c r="${ref}" s="2"><v>${cell.time}</v></c>`;
          })
          .join('');
        return `<row r="${r + 1}">${cells}</row>`;
      })
      .join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  };

  const files: Record<string, Uint8Array> = {};
  names.forEach((name, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheets[name]));
  });

  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  files['[Content_Types].xml'] = strToU8(
    `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      names
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('') +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
      '</Types>',
  );
  files['_rels/.rels'] = strToU8(
    `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  files['xl/workbook.xml'] = strToU8(
    `${header}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>` +
      names.map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      '</sheets></workbook>',
  );
  files['xl/_rels/workbook.xml.rels'] = strToU8(
    `${header}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      names
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId${names.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      '</Relationships>',
  );
  files['xl/styles.xml'] = strToU8(
    `${header}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="h:mm:ss"/></numFmts>' +
      '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
      '</styleSheet>',
  );
  // 시트 XML을 모두 만든 뒤에 sharedStrings를 쓴다 (stringIndex가 채운다)
  files['xl/sharedStrings.xml'] = strToU8(
    `${header}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">` +
      strings.map((s) => `<si><t>${escapeXml(s)}</t></si>`).join('') +
      '</sst>',
  );

  return zipSync(files);
}

/** 브라우저 파일 선택에서 받는 File처럼 만든다 */
export const xlsxFile = (sheets: XlsxSheets, name = '뱅크샐러드.xlsx') =>
  new File([buildXlsx(sheets) as Uint8Array<ArrayBuffer>], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

export const BANKSALAD_HEADER = ['날짜', '시간', '타입', '대분류', '소분류', '내용', '금액', '화폐', '결제수단', '메모'];

/** 뱅크샐러드 "가계부 내역" 한 행 (값은 가짜). 금액은 파일 그대로 지출 음수, 환불 양수 */
export interface BanksaladRow {
  date: string;
  time?: string;
  type?: '지출' | '이체' | '수입';
  category?: string;
  subcategory?: string;
  content?: string;
  amount: number;
  currency?: string;
  paymentMethod?: string;
}

export const banksaladRow = (r: BanksaladRow): XlsxCell[] => [
  { date: excelDate(r.date) },
  { time: excelTime(r.time ?? '12:00:00') },
  r.type ?? '지출',
  r.category ?? '식비',
  r.subcategory ?? '점심',
  r.content ?? '가짜식당',
  r.amount,
  r.currency ?? 'KRW',
  r.paymentMethod ?? '가짜카드',
  null,
];

/** "뱅샐현황"과 "가계부 내역" 두 시트로 된 뱅크샐러드 파일 */
export const banksaladSheets = (rows: BanksaladRow[]): XlsxSheets => ({
  뱅샐현황: [['항목', '금액'], ['순자산', 1]],
  '가계부 내역': [BANKSALAD_HEADER, ...rows.map(banksaladRow)],
});
