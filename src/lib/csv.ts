// CSV helpers for report downloads.

// Quote every cell, and stop spreadsheet apps from running a cell as a formula.
export function csvCell(value: unknown) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

// Cells joined with commas, rows with CRLF (what Excel expects), ending with a new line.
export function toCsv(rows: unknown[][]) {
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
