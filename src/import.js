const TicketImport = (() => {
  function readCsv(text) {
    // Excel sometimes writes a delimiter directive before the header.
    const directive = text.match(/^sep=([,;\t])\r?\n/i);
    const options = {
      delimiter: directive?.[1] || '',
      delimitersToGuess: [',', ';', '\t'],
      skipEmptyLines: 'greedy'
    };
    const csv = text.slice(directive?.[0].length || 0);
    let result = Papa.parse(csv, options);

    // Some exports put each entire CSV record inside one quoted cell.
    // Unwrap one level only, keeping normal quoted fields and newlines intact.
    if (result.data.length && result.data.every(row => row.length === 1)) {
      result = Papa.parse(result.data.map(row => row[0]).join('\n'), options);
    }
    if (result.errors.some(error => error.type === 'Quotes')) {
      throw new Error('CSV contains mismatched quotes. Check the export and try again.');
    }
    return result.data;
  }

  function readWorkbook(buffer) {
    const workbook = XLSX.read(buffer, { type: 'array', sheets: 0 });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet?.['!ref']) return [];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, blankrows: false });
  }

  function columns(header) {
    const names = header.map(value => String(value ?? '').trim().toLowerCase()
      .replace(/^custom field \((.*)\)$/, '$1'));
    function find(...choices) {
      for (const choice of choices) {
        const index = names.indexOf(choice);
        if (index !== -1) return index;
      }
      return -1;
    }

    const name = find('nimi', 'issue key', 'key', 'ticket', 'name', 'summary', 'issue id', 'id');
    const start = find('töös oleku kuupäev', 'in progressi sisenemine', 'in progress',
      'progress', 'start', 'start date', 'started', 'created', 'created date');
    const end = find('tehtud kuupäev', 'resolved', 'end', 'end date', 'resolution date',
      'resolved date', 'completed', 'completed date', 'closed', 'closed date', 'finished');
    if (name >= 0 && start >= 0 && end >= 0) return { name, start, end };

    // Preserve the original positional layout for custom header names.
    if (header.length >= 3 && names[1] !== 'issue id') return { name: 0, start: 1, end: 2 };
    throw new Error('Expected ticket, start and end columns. Check the header row.');
  }

  function spreadsheetDate(year, month, day) {
    // The original gadget advances Excel serial dates by one local day.
    // Use that convention for CSV calendar dates too, so both formats agree.
    return new Date(year, month - 1, day + 1);
  }

  function excelDate(value) {
    if (typeof value !== 'number') return new Date(value);
    const date = XLSX.SSF.parse_date_code(value);
    return date && spreadsheetDate(date.y, date.m, date.d);
  }

  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun',
    'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  function csvDate(value) {
    // Keep the calendar day, as for Excel serial dates with a time fraction.
    const date = value.trim().replace(
      /[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?[ap]m|Z|[+-]\d{2}:?\d{2})?$/i, ''
    );
    let year, month, day;
    const iso = date.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    const local = date.match(/^(\d{1,2})[./-](\d{1,2}|[a-z]{3})[./-](\d{2}|\d{4})$/i);
    if (iso) {
      [, year, month, day] = iso.map(Number);
    } else if (local) {
      day = Number(local[1]);
      month = Number(local[2]) || months.indexOf(local[2].toLowerCase()) + 1;
      year = Number(local[3]) + (local[3].length === 2 ? 2000 : 0);
    } else {
      return null;
    }
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) {
      return null;
    }
    return spreadsheetDate(year, month, day);
  }

  function parseRows(rows, parseDate) {
    if (rows.length < 2) throw new Error('Expected a header followed by ticket rows.');
    const { name, start, end } = columns(rows[0]);
    const tickets = [];
    let skipped = 0;
    let reversed = 0;
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const key = String(row[name] ?? '').trim();
      const from = row[start];
      const to = row[end];
      if (!key || !String(from ?? '').trim() || !String(to ?? '').trim()) {
        skipped++;
        continue;
      }
      const first = parseDate(from);
      const last = parseDate(to);
      if (!Number.isFinite(first?.getTime()) || !Number.isFinite(last?.getTime())) {
        skipped++;
        continue;
      }
      if (last < first) reversed++;
      tickets.push({ name: key, start: first, end: last });
    }
    if (!tickets.length) {
      throw new Error('No valid tickets. Check column order and dates such as 31.12.2025 or 2025-12-31.');
    }
    return { tickets, skipped, reversed };
  }

  async function read(file) {
    if (/\.csv$/i.test(file.name)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' : 'utf-8';
      const text = new TextDecoder(encoding).decode(bytes);
      return parseRows(readCsv(text), csvDate);
    }
    if (/\.xlsx$/i.test(file.name)) {
      return parseRows(readWorkbook(await file.arrayBuffer()), excelDate);
    }
    throw new Error('Choose a .csv or .xlsx file.');
  }

  return { read };
})();
