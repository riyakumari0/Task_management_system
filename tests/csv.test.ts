import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '@/lib/csv';

describe('csvCell', () => {
  it('quotes every cell', () => {
    expect(csvCell('Riya')).toBe('"Riya"');
    expect(csvCell(42)).toBe('"42"');
  });

  it('doubles quotes inside a cell', () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it('keeps commas and new lines inside one cell', () => {
    expect(csvCell('a,b\nc')).toBe('"a,b\nc"');
  });

  it('writes missing values as empty cells', () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1'])('stops %j from running as a formula', (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`);
  });
});

describe('toCsv', () => {
  it('joins cells with commas and rows with CRLF, ending with a new line', () => {
    expect(toCsv([['Name', 'XP'], ['Asha', 150]])).toBe('"Name","XP"\r\n"Asha","150"\r\n');
  });
});
