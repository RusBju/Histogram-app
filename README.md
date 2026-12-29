# Cycle Time Histogram & Throughput

Open **Histogram.html** in a browser. This file works on its own, offline. Drag a CSV or XLSX file onto the drop area or click to choose a file. Ticket data stays in the browser.

## Column priorities and ticket links

Edit [config.js](config.js) for the source version. Run `.\build.ps1` to include the settings in **Histogram.html**. If you have only the standalone file, open it in a text editor and look for **Dashboard settings** near the top. Rebuilding replaces any direct edits to the standalone file.

- In `columns.name`, `columns.start` and `columns.end`, move the preferred header to the first position. Matching ignores capitalization.
- In `links`, set `enabled` to `false` to turn links off. Change `idColumn` to read another column or `baseUrl` to change the URL prefix.
- The `ticketUrl(id)` function extracts the digits immediately after `task_`. For example, `__export__.project_task_5108_afe94672` opens `https://atemix.impactic.net/odoo/all-tasks/5108` in a new tab when you click the name. A missing or unrecognized ID leaves the name as plain text.

## Input

The first row contains headers. Excel imports use the first sheet. Both CSV and Excel prioritize **Nimi** for the ticket name, **Töös oleku kuupäev** for the start and **Tehtud kuupäev** for the end, regardless of column order. Hover over a shortened name in either table to read the full text.

The importer also recognizes **Name, Start, End** and Jira's **Issue key**, **Custom field (In progressi sisenemine)** and **Resolved**. An extra **Issue id** is ignored when the issue key is present. If no progress or start column is recognized, **Created** can supply the start date.

CSV supports commas, semicolons and tabs, including quoted fields and whole records exported as single quoted cells. Use UTF-8 or UTF-16LE with a BOM. Dates can be day-first (`02.07.2025`, `02/07/2025`, `02/Jul/25`) or year-first (`2025-07-02`). Numeric day-first dates always put the day before the month. Time information is ignored, as with numeric Excel dates.

Click **Skipped … incomplete or invalid rows** to inspect the source row numbers, reasons and original cell values for every skipped ticket. Highlighted cells show which fields need attention. CSV row numbers count each quoted multiline record once. Excel row numbers match the worksheet and numeric dates appear as the original Excel serial values. Close the list with **Close** or **Esc**.

Reversed dates are reported and retained. An unsuccessful import leaves the last successful charts on screen. If a file has no valid tickets, you can still review its skipped rows.

## Throughput

The six buckets end on the latest completion date in the displayed file. Set **Weeks per bucket** to change how much time each bar covers. **Average over last** selects the most recent one to six buckets for the average, counting empty buckets as zero. The defaults are two weeks per bucket and an average over the latest three buckets.

Select a date range below the chart to see its completed tickets. The newest bucket opens first. The histogram and throughput have separate selections. **Include Weekends** changes cycle times in both tables without changing the completion counts.

## Excluding tickets

Check **Exclude** in either table to remove that row from that chart's calculations. The other chart stays unchanged. The histogram recalculates its ranges and percentile. Throughput recalculates its date ranges, counts and average using the latest remaining completion.

Open **Excluded** under the same chart and uncheck a ticket to restore it. Exclusions stay in place when you change chart settings and reset when a file loads successfully. They are never written to the source file.

## Compatibility

The default chart calculations follow the original gadget. The percentile uses the zero-based index obtained by rounding the product of the percentile fraction and ticket count down, capped at the last ticket.

For compatibility, the original one-day adjustment to numeric Excel dates is also applied to CSV dates. Weekdays use the adjusted local date. Labels use the UTC date, so results can vary by time zone. Fixed 24-hour intervals across daylight saving changes are preserved.

## Development

Open **index.html** to run the editable version directly. No server or package installation is required.

- `config.js` defines column priorities and ticket links.
- `src/import.js` reads exports and validates ticket rows.
- `src/skipped.js` displays the skipped rows from the latest import attempt.
- `src/metrics.js` calculates durations, histogram groups, percentiles and throughput.
- `src/charts.js` draws the charts and ticket tables.
- `src/app.js` handles file selection, status and controls.
- `src/styles.css` styles the dashboard.
- `vendor/` contains the browser libraries and their licenses.

Open **tests/index.html** to run regression checks with synthetic data. After editing the source, run `.\build.ps1` in PowerShell to regenerate **Histogram.html**. The build inlines the scripts, styles and license notices.
