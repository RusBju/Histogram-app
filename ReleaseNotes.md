# Release notes

## 2026-12-29 13:52 - 551bb2e - Atemix dashboard refresh

- The dashboard now shares the green styling and compact controls of the other Atemix tools.
- After import, the file picker collapses to show the active file, import status and a Change file button.
- See ticket counts on each histogram bucket and the full reporting period above the throughput chart.
- On phones, ticket dates and cycle time appear below the name so the Exclude checkbox stays in view.

## 2026-12-29 13:35 - 6dba612 - Review skipped import rows

- Click the skipped-row count after a CSV or Excel import to see the original values and row numbers.
- Find missing or invalid fields by their highlights and read why each ticket was skipped.
- Review the skipped rows even when no tickets could be imported. The previous charts stay visible.

## 2026-12-29 13:20 EET — Configurable columns and Odoo links

- Choose which name, start and end columns take priority in CSV and Excel exports. Edit the settings in `config.js` or near the top of the standalone dashboard.
- Click a ticket name in either chart or its Excluded list to open the corresponding Odoo task in a new tab. Tickets without a recognizable task ID remain visible as plain text.
- Change the ID column and destination URL or turn links off in the same settings.

## 2026-12-29 12:59 EET — First GitHub release

- Open the dashboard offline in a single HTML file and import CSV or Excel exports. The dashboard shows the active filename and reports skipped rows.
- Use Estonian or Jira column names. When both are present, the dashboard prioritizes **Nimi**, **Töös oleku kuupäev** and **Tehtud kuupäev**. Hover over a shortened ticket name to read it in full.
- Review completed tickets by date range and adjust the number of weeks per throughput bucket and the number of buckets used for the average.
- Exclude and restore tickets separately for each chart without changing the source file.
- Keep the original default cycle time and throughput calculations for comparison with previous reports.
