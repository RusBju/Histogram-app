# Release notes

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
