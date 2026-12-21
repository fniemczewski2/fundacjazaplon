/**
 * CSV dla polskich ustawień arkusza: średnik, przecinek dziesiętny, CRLF i znacznik BOM.
 * Teksty zaczynające się od znaku formuły dostają apostrof (ochrona przed „CSV injection”).
 */
function cell(value: string | number): string {
  let text: string;
  if (typeof value === 'number') {
    text = Number.isFinite(value) ? String(value).replace('.', ',') : '';
  } else {
    text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  }
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (table: (string | number)[][]): string =>
  `﻿${table.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
