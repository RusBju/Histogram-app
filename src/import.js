const TicketImport = (() => {
  function readCsv(text) {
    // Excel sometimes writes a delimiter directive before the header.
    const directive = text.match(/^sep=([,;\t])\r?\n/i);
    function parseRecords(content) {
      // Ignore blanks when guessing the delimiter, but retain them for row numbering.
      const delimiter = directive?.[1] || Papa.parse(content, {
        preview: 10, skipEmptyLines: 'greedy', delimitersToGuess: [',', ';', '\t']
      }).meta.delimiter;
      return Papa.parse(content, { delimiter });
    }
    const csv = text.slice(directive?.[0].length || 0);
    let result = parseRecords(csv);

    // Some exports put each entire CSV record inside one quoted cell.
    // Unwrap one level only, keeping normal quoted fields and newlines intact.
    if (result.data.length && result.data.every(row => row.length === 1)) {
      result = parseRecords(result.data.map(row => row[0]).join('\n'));
    }
    if (result.errors.some(error => error.type === 'Quotes')) {
      throw new Error('CSV contains mismatched quotes. Check the export and try again.');
    }
    return { rows: result.data, firstRow: directive ? 2 : 1 };
  }

  function readWorkbook(buffer) {
    const workbook = XLSX.read(buffer, { type: 'array', sheets: 0 });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet?.['!ref']) throw new Error('The first worksheet is empty.');
    const range = XLSX.utils.decode_range(sheet['!ref']);
    // Keep gaps until validation so the reported row numbers match the sheet.
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, blankrows: true });
    return { rows, firstRow: range.s.r + 1 };
  }

  function normalizeHeader(value) {
    return String(value ?? '').trim().toLowerCase().replace(/^custom field \((.*)\)$/, '$1');
  }

  function columns(header) {
    const names = header.map(normalizeHeader);
    function find(choices) {
      for (const choice of choices) {
        const index = names.indexOf(normalizeHeader(choice));
        if (index !== -1) return index;
      }
      return -1;
    }

    const name = find(TicketConfig.columns.name);
    const start = find(TicketConfig.columns.start);
    const end = find(TicketConfig.columns.end);
    const id = names.indexOf(normalizeHeader(TicketConfig.links.idColumn));
    if (name >= 0 && start >= 0 && end >= 0) return { name, start, end, id };

    // Preserve the original positional layout for custom header names.
    if (header.length >= 3 && names[1] !== 'issue id') return { name: 0, start: 1, end: 2, id };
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

  function hasValue(value) {
    return String(value ?? '').trim() !== '';
  }

  function parseRows({ rows, firstRow }, parseDate) {
    const headerIndex = rows.findIndex(row => row.some(hasValue));
    if (headerIndex < 0) throw new Error('Expected a header followed by ticket rows.');
    const headers = rows[headerIndex];
    const { name, start, end, id } = columns(headers);
    const tickets = [];
    const skipped = { headers, rows: [] };
    let reversed = 0;
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row.some(hasValue)) continue;
      const key = String(row[name] ?? '').trim();
      const issues = [];
      if (!key) issues.push({ column: name, reason: 'Missing ticket name' });
      function readDate(column, label) {
        if (!hasValue(row[column])) {
          issues.push({ column, reason: 'Missing ' + label });
          return null;
        }
        const date = parseDate(row[column]);
        if (!Number.isFinite(date?.getTime())) issues.push({ column, reason: 'Invalid ' + label });
        return date;
      }
      const first = readDate(start, 'start date');
      const last = readDate(end, 'end date');
      if (issues.length) {
        skipped.rows.push({ number: firstRow + i, values: row, issues });
        continue;
      }
      if (last < first) reversed++;
      const ticket = { name: key, start: first, end: last };
      const url = ticketUrl(row[id]);
      if (url) ticket.url = url;
      tickets.push(ticket);
    }
    if (!tickets.length) {
      if (!skipped.rows.length) throw new Error('Expected a header followed by ticket rows.');
      const error = new Error('No valid tickets. Check column order and dates such as 31.12.2025 or 2025-12-31.');
      error.skipped = skipped;
      throw error;
    }
    return { tickets, skipped: skipped.rows.length ? skipped : null, reversed };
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
