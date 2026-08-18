import { deflateRawSync } from 'node:zlib';

export interface LeadExportRecord {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  source: string;
  campaignId: string;
  campaignName: string;
  formId: string;
  formName: string;
  city: string;
  selectedBranch: string;
  courseId: string | null;
  courseName: string;
  resolvedArboxAccountId: string | null;
  resolvedArboxAccountName: string;
  resolvedBranchId: string;
  resolvedBranchName: string;
  resolvedAssigneeId: string;
  resolvedAssigneeName: string;
  resolvedSourceId: string;
  resolvedSourceName: string;
  resolvedStatusId: string;
  resolvedStatusName: string;
  routingRuleName: string;
  resolvedCampaign: string;
  resolvedComment: string;
  purchased: boolean;
  purchaseStatus: string;
  purchaseAmount: string | null;
  internalNotes: string;
  status: string;
  errorMessage: string;
  message: string;
  createdAt: Date;
  updatedAt: Date;
}

type ExportValue = string | number | Date | null;

type ExportColumn = {
  header: string;
  width: number;
  value: (lead: LeadExportRecord) => ExportValue;
  kind?: 'date' | 'number';
};

const SOURCE_LABELS: Record<string, string> = {
  facebook: 'פייסבוק',
  website: 'אתר החברה',
  manual: 'הזנה ידנית',
  csv: 'CSV',
  landing_page: 'דף נחיתה',
  rav_messer: 'רב מסר',
  unknown: 'לא ידוע',
};


const PURCHASE_STATUS_LABELS: Record<string, string> = {
  in_progress: 'בטיפול',
  purchased: 'רכש',
  not_relevant: 'לא רלוונטי',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'ממתין',
  sent: 'נשלח',
  failed: 'נכשל',
  duplicate: 'כפול',
  invalid: 'לא תקין',
};

function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

function purchaseStatusLabel(status: string, purchased: boolean): string {
  return PURCHASE_STATUS_LABELS[status] ?? (purchased ? 'רכש' : 'בטיפול');
}

function purchaseAmountValue(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const EXPORT_COLUMNS: ExportColumn[] = [
  { header: 'מזהה ליד', width: 24, value: lead => lead.id },
  { header: 'שם מלא', width: 24, value: lead => lead.fullName },
  { header: 'שם פרטי', width: 18, value: lead => lead.firstName },
  { header: 'שם משפחה', width: 18, value: lead => lead.lastName },
  { header: 'טלפון', width: 18, value: lead => lead.phone },
  { header: 'אימייל', width: 30, value: lead => lead.email },
  { header: 'מקור נכנס', width: 18, value: lead => sourceLabel(lead.source) },
  { header: 'מזהה קמפיין', width: 22, value: lead => lead.campaignId },
  { header: 'שם קמפיין', width: 28, value: lead => lead.campaignName },
  { header: 'מזהה טופס', width: 22, value: lead => lead.formId },
  { header: 'שם טופס', width: 24, value: lead => lead.formName },
  { header: 'עיר', width: 18, value: lead => lead.city },
  { header: 'סניף שנבחר', width: 22, value: lead => lead.selectedBranch },
  { header: 'מזהה קורס', width: 24, value: lead => lead.courseId },
  { header: 'קורס', width: 24, value: lead => lead.courseName },
  { header: 'מזהה חשבון Arbox', width: 24, value: lead => lead.resolvedArboxAccountId },
  { header: 'חשבון Arbox', width: 24, value: lead => lead.resolvedArboxAccountName },
  { header: 'מזהה סניף Arbox', width: 22, value: lead => lead.resolvedBranchId },
  { header: 'סניף Arbox', width: 22, value: lead => lead.resolvedBranchName },
  { header: 'מזהה איש צוות', width: 22, value: lead => lead.resolvedAssigneeId },
  { header: 'איש צוות', width: 24, value: lead => lead.resolvedAssigneeName },
  { header: 'מזהה מקור Arbox', width: 22, value: lead => lead.resolvedSourceId },
  { header: 'מקור Arbox', width: 22, value: lead => lead.resolvedSourceName },
  { header: 'מזהה סטטוס Arbox', width: 22, value: lead => lead.resolvedStatusId },
  { header: 'סטטוס Arbox התחלתי', width: 24, value: lead => lead.resolvedStatusName },
  { header: 'כלל ניתוב', width: 24, value: lead => lead.routingRuleName },
  { header: 'קמפיין שנשלח ל-Arbox', width: 30, value: lead => lead.resolvedCampaign },
  { header: 'הערה שנשלחה ל-Arbox', width: 42, value: lead => lead.resolvedComment },
  { header: 'סטטוס רכישה', width: 16, value: lead => purchaseStatusLabel(lead.purchaseStatus, lead.purchased) },
  { header: 'סכום רכישה', width: 16, value: lead => purchaseAmountValue(lead.purchaseAmount), kind: 'number' },
  { header: 'סטטוס ליד', width: 16, value: lead => statusLabel(lead.status) },
  { header: 'שגיאה', width: 40, value: lead => lead.errorMessage },
  { header: 'הודעה', width: 40, value: lead => lead.message },
  { header: 'הערות פנימיות', width: 48, value: lead => lead.internalNotes },
  { header: 'נוצר בתאריך (UTC)', width: 22, value: lead => lead.createdAt, kind: 'date' },
  { header: 'עודכן בתאריך (UTC)', width: 22, value: lead => lead.updatedAt, kind: 'date' },
];

function csvSafeText(value: string): string {
  return /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
}

function csvEscape(value: ExportValue): string {
  const text = value instanceof Date
    ? value.toISOString()
    : typeof value === 'number'
      ? String(value)
      : csvSafeText(String(value ?? ''));

  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function createLeadsCsv(leads: LeadExportRecord[]): Buffer {
  const rows = [
    EXPORT_COLUMNS.map(column => csvEscape(column.header)).join(','),
    ...leads.map(lead => EXPORT_COLUMNS.map(column => csvEscape(column.value(lead))).join(',')),
  ];

  return Buffer.from(`\uFEFF${rows.join('\r\n')}`, 'utf8');
}

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(index: number): string {
  let value = index + 1;
  let result = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function excelSerial(date: Date): number {
  return date.getTime() / 86_400_000 + 25_569;
}

function inlineStringCell(reference: string, value: string, style: number): string {
  const escaped = xmlEscape(value);
  const preserve = /^\s|\s$|[\n\r\t]/.test(value) ? ' xml:space="preserve"' : '';
  return `<c r="${reference}" t="inlineStr" s="${style}"><is><t${preserve}>${escaped}</t></is></c>`;
}

function numberCell(reference: string, value: number, style: number): string {
  return `<c r="${reference}" t="n" s="${style}"><v>${value}</v></c>`;
}

function buildSheetXml(leads: LeadExportRecord[]): string {
  const rowCount = leads.length + 1;
  const lastColumn = columnName(EXPORT_COLUMNS.length - 1);
  const dimension = `A1:${lastColumn}${Math.max(rowCount, 1)}`;
  const columns = EXPORT_COLUMNS.map((column, index) => (
    `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`
  )).join('');

  const headerCells = EXPORT_COLUMNS.map((column, index) => (
    inlineStringCell(`${columnName(index)}1`, column.header, 1)
  )).join('');

  const dataRows = leads.map((lead, rowIndex) => {
    const excelRow = rowIndex + 2;
    const cells = EXPORT_COLUMNS.map((column, columnIndex) => {
      const reference = `${columnName(columnIndex)}${excelRow}`;
      const value = column.value(lead);

      if (value === null || value === '') return `<c r="${reference}" s="2"/>`;
      if (column.kind === 'date' && value instanceof Date && Number.isFinite(value.getTime())) {
        return numberCell(reference, excelSerial(value), 3);
      }
      if (column.kind === 'number' && typeof value === 'number') {
        return numberCell(reference, value, 4);
      }
      return inlineStringCell(reference, String(value), 2);
    }).join('');
    return `<row r="${excelRow}" ht="18" customHeight="1">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="${dimension}"/>
  <sheetViews>
    <sheetView rightToLeft="1" workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A2" sqref="A2"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${columns}</cols>
  <sheetData>
    <row r="1" ht="24" customHeight="1">${headerCells}</row>
    ${dataRows}
  </sheetData>
  <autoFilter ref="${dimension}"/>
  <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/>
    <numFmt numFmtId="165" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Arial"/><family val="2"/><charset val="177"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Arial"/><family val="2"/><charset val="177"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF4F46E5"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
}

function dosDateTime(date: Date): { date: number; time: number } {
  const year = Math.max(date.getFullYear(), 1980);
  return {
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) ? (0xEDB88320 ^ (value >>> 1)) : (value >>> 1);
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xFFFFFFFF;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

type ZipEntry = {
  name: string;
  data: Buffer;
};

function createZip(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  const timestamp = dosDateTime(new Date());
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const compressed = deflateRawSync(entry.data, { level: 6 });
    const checksum = crc32(entry.data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034B50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(timestamp.time, 10);
    localHeader.writeUInt16LE(timestamp.date, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(name.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, name, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014B50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(timestamp.time, 12);
    centralHeader.writeUInt16LE(timestamp.date, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, name);

    offset += localHeader.length + name.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054B50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

export function createLeadsXlsx(leads: LeadExportRecord[]): Buffer {
  const generatedAt = new Date().toISOString();
  const entries: ZipEntry[] = [
    {
      name: '[Content_Types].xml',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`, 'utf8'),
    },
    {
      name: '_rels/.rels',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`, 'utf8'),
    },
    {
      name: 'docProps/app.xml',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Arbox Lead Router</Application>
</Properties>`, 'utf8'),
    },
    {
      name: 'docProps/core.xml',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>ייצוא לידים</dc:title>
  <dc:creator>Arbox Lead Router</dc:creator>
  <cp:lastModifiedBy>Arbox Lead Router</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${generatedAt}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${generatedAt}</dcterms:modified>
</cp:coreProperties>`, 'utf8'),
    },
    {
      name: 'xl/workbook.xml',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView activeTab="0"/></bookViews>
  <sheets><sheet name="לידים" sheetId="1" r:id="rId1"/></sheets>
</workbook>`, 'utf8'),
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`, 'utf8'),
    },
    { name: 'xl/styles.xml', data: Buffer.from(buildStylesXml(), 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(buildSheetXml(leads), 'utf8') },
  ];

  return createZip(entries);
}
