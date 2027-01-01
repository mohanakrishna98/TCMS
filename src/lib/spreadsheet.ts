import type { Cell, CellValue } from 'exceljs';

// Loaded only when someone imports or exports, because it is large
export const loadExcel = async () => (await import('exceljs')).default;

const MAX_FILE_MB = 10;

function toText(value: CellValue): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value !== 'object') return String(value);
  if ('richText' in value) return value.richText.map(part => part.text).join('');
  if ('text' in value) return toText(value.text as CellValue); // link
  if ('result' in value) return toText(value.result as CellValue); // formula
  return ''; // formula without a result, or an error such as #N/A
}

// Only the first cell of a merged block holds its value
const cellText = (cell: Cell) => cell.isMerged && cell.master !== cell ? '' : toText(cell.value);

/** Reads the first sheet of an .xlsx file. The first row that isn't empty holds the column names. */
export async function readXlsx(file: File): Promise<Record<string, string>[]> {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error('Only .xlsx and .csv files can be imported. Open the file in Excel and save it as .xlsx first.');
  }
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    throw new Error(`The file is larger than ${MAX_FILE_MB} MB. Split it into smaller files.`);
  }

  const ExcelJS = await loadExcel();
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch (err) {
    console.error('Could not read the Excel file:', err);
    throw new Error('This file could not be read. Check that it opens in Excel and has no password.');
  }

  let names: string[] | undefined;
  const rows: Record<string, string>[] = [];
  workbook.worksheets[0]?.eachRow(row => {
    const cells: string[] = [];
    row.eachCell((cell, column) => { cells[column] = cellText(cell); });
    if (!cells.some(text => text?.trim())) return;
    if (!names) {
      names = Array.from(cells, text => (text || '').trim());
      return;
    }
    const entry: Record<string, string> = {};
    names.forEach((name, column) => { if (name && !(name in entry)) entry[name] = cells[column] || ''; });
    rows.push(entry);
  });
  return rows;
}

export function downloadXlsx(buffer: ArrayBuffer, filename: string): void {
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
