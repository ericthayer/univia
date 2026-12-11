import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadCsv, escapeCsvCell, toCsv } from './csv';

describe('escapeCsvCell', () => {
  it('leaves plain values as they are', () => {
    expect(escapeCsvCell('Ada Lovelace')).toBe('Ada Lovelace');
    expect(escapeCsvCell(4)).toBe('4');
    expect(escapeCsvCell(-3)).toBe('-3');
  });

  it('writes null and undefined as empty fields', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(escapeCsvCell('Hopper, Grace')).toBe('"Hopper, Grace"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('neutralises text a spreadsheet would run as a formula', () => {
    expect(escapeCsvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(escapeCsvCell('+1')).toBe("'+1");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    expect(escapeCsvCell('-2')).toBe("'-2");
  });
});

describe('toCsv', () => {
  it('joins the header and rows with CRLF', () => {
    expect(toCsv(['Name', 'Audits'], [['Ada', 4], ['Grace', 0]])).toBe('Name,Audits\r\nAda,4\r\nGrace,0');
  });
});

describe('downloadCsv', () => {
  const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };

  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(URL, original);
  });

  it('clicks a temporary link to the CSV blob and releases it', async () => {
    let blob: Blob | undefined;
    const createObjectURL = vi.fn((value: Blob) => {
      blob = value;
      return 'blob:csv';
    });
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('users.csv');
      expect(this.href).toBe('blob:csv');
    });

    downloadCsv('users.csv', 'Name\r\nAda');

    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv');
    expect(blob?.type).toBe('text/csv;charset=utf-8');
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob as Blob, 'utf-8');
    });
    // readAsText drops a leading BOM, so check the byte length for it: 3 BOM bytes + 9 text bytes.
    expect(blob?.size).toBe(12);
    expect(text).toBe('Name\r\nAda');
  });
});
