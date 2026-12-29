const results = document.getElementById('results');
const tests = [];
const test = (name, check) => tests.push({ name, check });
const csv = text => TicketImport.read(new File([text], 'tickets.csv'));

function equal(actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function ticket(start, end = start) {
  return { name: 'A', start: new Date(2025, 0, start), end: new Date(2025, 0, end) };
}

test('Weekend minimum, inclusive counts, empty buckets and percentile selection', () => {
  const tickets = [ticket(4, 5), ticket(3, 6), ticket(6, 8), ticket(6, 9)];
  const settings = { bucketCount: 5, percentile: 50 };
  const working = Metrics.histogram(Metrics.withCycleTimes(tickets, false), settings);
  equal(working.groups.map(group => group.tickets.length), [1, 1, 1, 1, 0]);
  equal([working.value, working.lineIndex], [3, 2]);
  const all = Metrics.histogram(Metrics.withCycleTimes(tickets, true), { ...settings, percentile: 100 });
  equal(all.groups.map(group => group.tickets.length), [1, 1, 2, 0, 0]);
  equal([all.groups[0].label, all.value, all.lineIndex], ['2-2', 4, 2]);
});

test('Six inclusive fortnights ending on the last completion and last-three average', () => {
  const tickets = [0, 13, 14, 27, 28, 83, 84].map(offset => ticket(28 - offset));
  const result = Metrics.throughput(tickets);
  equal(result.periods.map(period => period.tickets.length), [1, 0, 0, 1, 2, 2]);
  equal(result.average, '1.67');
  equal(result.periods[5].end, tickets[0].end);
});

test('Weekly throughput uses completion dates, includes boundaries and omits older tickets', () => {
  const tickets = [0, 6, 7, 21, 41, 42].map(offset => ({
    ...ticket(-20, 28 - offset), name: String(offset)
  }));
  const result = Metrics.throughput(tickets, { weeksPerBucket: 1, averageBuckets: 2 });
  equal(result.periods.map(p => p.tickets.map(t => t.name)), [['41'], [], ['21'], [], ['7'], ['0', '6']]);
  equal(result.periods[5].start, new Date(2025, 0, 22));
  equal(result.average, '1.50');
  equal(Metrics.throughput(tickets, { weeksPerBucket: 1, averageBuckets: 6 }).average, '0.83');
});

test('A four-week bucket and a one-bucket average use the latest 28 days', () => {
  const tickets = [ticket(1), ticket(2), ticket(28), ticket(29)];
  const result = Metrics.throughput(tickets, { weeksPerBucket: 4, averageBuckets: 1 });
  equal(result.periods[5].tickets, tickets.slice(1));
  equal(result.periods[4].tickets, tickets.slice(0, 1));
  equal(result.average, '3.00');
});

test('Excluding an outlier recalculates histogram ranges and percentile independently', () => {
  const rows = Metrics.withCycleTimes([ticket(1), ticket(1, 3), ticket(1, 20)], true);
  const settings = { bucketCount: 2, percentile: 80 };
  const histogram = Metrics.partition(rows, new Set([2]));
  const throughput = Metrics.partition(rows, new Set());
  const result = Metrics.histogram(histogram.included, settings);
  equal(result.value, 3);
  equal(result.groups.map(group => group.label), ['1-2', '3-4']);
  equal(histogram.excluded, [rows[2]]);
  equal(Metrics.throughput(throughput.included).periods[5].end, rows[2].end);
  equal(Metrics.histogram(rows, settings).value, 20);
});

test('Exclusions distinguish duplicate names and survive weekend changes', () => {
  const rows = Metrics.withCycleTimes([ticket(3, 6), ticket(3, 6), ticket(8)], false);
  const excludedIds = new Set([1, 2]);
  const updated = Metrics.withCycleTimes(rows, true);
  const { included, excluded } = Metrics.partition(updated, excludedIds);
  equal(included.map(row => row.rowId), [0]);
  equal(excluded.map(row => row.rowId), [1, 2]);
  equal(excluded[0].cycleTime, 4);
  const throughput = Metrics.throughput(included);
  equal(throughput.periods[5].end, rows[0].end);
  equal(throughput.average, '0.33');
  excludedIds.add(0);
  equal(Metrics.partition(updated, excludedIds), { included: [], excluded: updated });
  excludedIds.clear();
  equal(Metrics.partition(updated, excludedIds), { included: updated, excluded: [] });
});

test('Jira extra ID, day-first timestamps, reordered fields and whole-row quoting', async () => {
  const standard = await csv('Name,Start,End\nA,02.07.2025,03.07.2025');
  const jira = await csv('Resolved,Issue id,Issue key,Custom field (In progressi sisenemine)\n03.07.2025 15:50,430064,A,02.07.2025 14:20');
  const quoted = await csv('"Name,Start,End"\r\n"A,02.07.2025,03.07.2025"');
  equal(jira, standard);
  equal(quoted, standard);
  equal(jira.tickets[0].start.getMonth(), 6);
});

test('Estonian headers take priority over Jira columns in CSV and Excel', async () => {
  const headers = ['Issue key', 'Custom field (In progressi sisenemine)', 'Resolved',
    'Tehtud kuupäev', 'Nimi', 'Töös oleku kuupäev'];
  const name = 'Ülesande pikk nimi koos kõigi sõnadega';
  const expected = [{ ...ticket(2, 10), name }];
  const row = ['ABC-1', '03.01.2025', '04.01.2025', '09.01.2025', name, '01.01.2025'];
  const result = await csv(headers.join(';') + '\n' + row.join(';'));
  equal(result.tickets, expected);

  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([headers, ['ABC-1', 45660, 45661, 45666, name, 45658]]);
  XLSX.utils.book_append_sheet(book, sheet, 'Tickets');
  const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const excel = await TicketImport.read(new File([data], 'test.xlsx'));
  equal(excel.tickets, expected);
});

test('Each Estonian header can be used alongside existing alternatives', async () => {
  const result = await csv('Issue key,Resolved,NIMI,Created\nABC-1,09.01.2025,Õun,01.01.2025');
  equal(result.tickets, [{ ...ticket(2, 10), name: 'Õun' }]);
});

test('CSV and Excel link the name using the first task number in the ID column', async () => {
  const headers = ['Issue id', 'Nimi', 'Töös oleku kuupäev', 'ID', 'Tehtud kuupäev'];
  const id = '__export__.project_task_5108_afe94672';
  const url = 'https://atemix.impactic.net/odoo/all-tasks/5108';
  const row = ['task_999', 'A', '01.01.2025', id, '09.01.2025'];
  const result = await csv(headers.join(';') + '\n' + row.join(';'));
  equal(result.tickets, [{ ...ticket(2, 10), url }]);
  equal(ticketUrl('7_task_5108_task_921'), url);

  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([headers, ['task_999', 'A', 45658, id, 45666]]);
  XLSX.utils.book_append_sheet(book, sheet, 'Tickets');
  const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  equal(await TicketImport.read(new File([data], 'test.xlsx')), result);
});

test('Missing or unrelated IDs leave tickets in the charts without a link', async () => {
  const result = await csv('Name,Start,End,ID\nA,01.01.2025,09.01.2025,\nA,01.01.2025,09.01.2025,project_5108\nA,01.01.2025,09.01.2025,task_invalid_123');
  equal(result.tickets, [ticket(2, 10), ticket(2, 10), ticket(2, 10)]);
  equal(ticketUrl(5108), null);
});

test('Changing the settings controls priority, ID column, link prefix and link visibility', async () => {
  const { columns, links } = TicketConfig;
  const sample = 'Nimi,Start,End,Key,External ID\nA,01.01.2025,09.01.2025,B,task_42';
  try {
    TicketConfig.columns = { ...columns, name: ['Key', 'Nimi'] };
    TicketConfig.links = { enabled: true, idColumn: 'External ID', baseUrl: 'https://example.org/tickets/' };
    const linked = await csv(sample);
    equal(linked.tickets[0].name, 'B');
    equal(linked.tickets[0].url, 'https://example.org/tickets/42');
    TicketConfig.links.enabled = false;
    equal((await csv(sample)).tickets, [{ ...ticket(2, 10), name: 'B' }]);
  } finally {
    TicketConfig.columns = columns;
    TicketConfig.links = links;
  }
});

test('Excel serial dates and equivalent CSV calendar dates produce identical inputs', async () => {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([['Ticket', 'Progress', 'End'], ['A', 45658.5, 45666]]);
  XLSX.utils.book_append_sheet(book, sheet, 'Tickets');
  const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const excel = await TicketImport.read(new File([data], 'test.xlsx'));
  equal(excel.tickets, [ticket(2, 10)]);
  equal(await csv('Name,Start,End\nA,2025-01-01,2025-01-09'), excel);
});

test('UTF-8 BOM, semicolons, escaped quotes, multiline fields and Jira month names', async () => {
  const data = await csv('\uFEFFsep=;\r\nName;Start;End\r\n"Üks; ""kaks""\r\nkolm";01/Jan/25 9:05 AM;09/Jan/25 12:45 PM');
  equal(data.tickets, [{ ...ticket(2, 10), name: 'Üks; "kaks"\r\nkolm' }]);
  equal(await csv('Name\tStart\tEnd\nA\t01/01/2025\t09/01/2025'),
    { tickets: [ticket(2, 10)], skipped: null, reversed: 0 });
});

test('Incomplete and impossible dates are skipped, reversed dates are retained', async () => {
  const data = await csv('Name,Start,End\nA,03.01.2025,01.01.2025\nB,,01.01.2025\nC,31.02.2025,01.03.2025');
  equal(data.tickets, [ticket(4, 2)]);
  equal(data.reversed, 1);
  equal(data.skipped.headers, ['Name', 'Start', 'End']);
  equal(data.skipped.rows, [
    { number: 3, values: ['B', '', '01.01.2025'], issues: [{ column: 1, reason: 'Missing start date' }] },
    { number: 4, values: ['C', '31.02.2025', '01.03.2025'], issues: [{ column: 1, reason: 'Invalid start date' }] }
  ]);
});

test('CSV diagnostics preserve original fields, blank lines, multiline content and multiple issues', async () => {
  const data = await csv('sep=;\r\nNimi;Start;End;Notes\r\nA;01.01.2025;09.01.2025;ok\r\n\r\n ;bad;;"Üks; kaks\r\nkolm";extra');
  equal(data.skipped.headers, ['Nimi', 'Start', 'End', 'Notes']);
  equal(data.skipped.rows, [{
    number: 5, values: [' ', 'bad', '', 'Üks; kaks\r\nkolm', 'extra'],
    issues: [
      { column: 0, reason: 'Missing ticket name' },
      { column: 1, reason: 'Invalid start date' },
      { column: 2, reason: 'Missing end date' }
    ]
  }]);
});

test('CSV delimiter detection ignores gaps without losing the skipped row number', async () => {
  const data = await csv('Name;Start;End\n\n\n\nA;01.01.2025;09.01.2025\nB;;09.01.2025\n');
  equal(data.tickets, [ticket(2, 10)]);
  equal(data.skipped.rows[0].number, 6);
});

test('Excel diagnostics preserve worksheet row numbers and raw values across gaps', async () => {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([[], [], ['Name', 'Start', 'End', 'Notes'],
    ['A', 45658, 45666, 'ok'], [], ['B', 45658.5, undefined, '  original  ']]);
  XLSX.utils.book_append_sheet(book, sheet, 'Tickets');
  const buffer = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const data = await TicketImport.read(new File([buffer], 'test.xlsx'));
  equal(data.tickets, [ticket(2, 10)]);
  equal(data.skipped.rows, [{
    number: 6, values: ['B', 45658.5, null, '  original  '],
    issues: [{ column: 2, reason: 'Missing end date' }]
  }]);
});

test('Diagnostics are available even when all ticket rows are skipped', async () => {
  let report;
  try { await csv('Name,Start,End\nA,not-a-date,01.01.2025'); } catch (error) { report = error.skipped; }
  equal(report.rows[0].number, 2);
  equal(report.rows[0].values, ['A', 'not-a-date', '01.01.2025']);
});

test('Reject empty files, broken quotes and files with no usable dates', async () => {
  for (const input of ['', 'Name,Start,End\nA,not-a-date,01.01.2025', 'Name,Start,End\n"A,01.01.2025,02.01.2025']) {
    let rejected = false;
    try { await csv(input); } catch { rejected = true; }
    equal(rejected, true);
  }
});

async function runTests() {
  let passed = 0;
  for (const { name, check } of tests) {
    try {
      await check();
      results.textContent += `PASS  ${name}\n`;
      passed++;
    } catch (error) {
      results.textContent += `FAIL  ${name}\n      ${error.message}\n`;
    }
  }
  results.textContent += `\n${passed}/${tests.length} passed\n`;
}

runTests();
