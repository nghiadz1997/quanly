import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function belongsToCampus(
  item: { campusId?: string; campusIds?: string[] },
  targetCampusId?: string
): boolean {
  if (!targetCampusId) return true;
  if (item.campusIds && item.campusIds.length > 0) {
    return item.campusIds.includes(targetCampusId);
  }
  if (item.campusId) {
    return item.campusId === targetCampusId;
  }
  // Empty campusId/campusIds means shared across all campuses
  return true;
}

export function getCampusIdsList(item: { campusId?: string; campusIds?: string[] }): string[] {
  if (item.campusIds && item.campusIds.length > 0) return item.campusIds;
  if (item.campusId) return [item.campusId];
  return [];
}

export function toDate(value: Timestamp | Date | string | number | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function formatDate(value: Timestamp | Date | string | number | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return format(date, 'dd/MM/yyyy');
  }
}

export function formatDateTime(value: Timestamp | Date | string | number | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return format(date, 'dd/MM/yyyy HH:mm');
  }
}

export function formatVND(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) return '—';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function exportToExcel<T extends Record<string, unknown>>(
  filename: string,
  sheetName: string,
  columns: { header: string; key: string; width?: number }[],
  rows: T[]
): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NSG IT Asset Management';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName);
  worksheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width ?? 20,
  }));

  // Style header row
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF10243A' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  rows.forEach((row) => {
    const cleanRow: Record<string, unknown> = {};
    for (const col of columns) {
      const val = row[col.key];
      cleanRow[col.key] = typeof val === 'string' ? sanitizeCsvCell(val) : (val ?? '');
    }
    worksheet.addRow(cleanRow);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
