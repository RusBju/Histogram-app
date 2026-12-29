const SkippedRows = (() => {
  const dialog = document.getElementById('skippedDialog');
  const fileLabel = document.getElementById('skippedFile');
  const container = dialog.querySelector('.raw-rows');

  function show(fileName, { headers, rows }) {
    fileLabel.textContent = `${fileName} · ${rows.length} skipped`;
    const table = document.createElement('table');
    const heading = table.createTHead().insertRow();
    const width = rows.reduce((max, row) => Math.max(max, row.values.length), headers.length);
    const columns = Array.from({ length: width }, (_, index) => headers[index] || `Column ${index + 1}`);
    for (const label of ['Row', 'Reason', ...columns]) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      heading.append(th);
    }

    const body = table.createTBody();
    for (const { number, values, issues } of rows) {
      const row = body.insertRow();
      row.insertCell().textContent = number;
      row.insertCell().textContent = issues.map(issue => issue.reason).join('\n');
      for (let i = 0; i < width; i++) {
        const cell = row.insertCell();
        cell.textContent = values[i] ?? '';
        const issue = issues.find(item => item.column === i);
        if (issue) {
          cell.className = 'invalid-cell';
          cell.title = issue.reason;
        }
      }
    }
    container.replaceChildren(table);
    dialog.showModal();
    container.scrollTo(0, 0);
  }

  // Build the potentially wide table only when requested.
  function appendButton(status, fileName, skipped) {
    if (!skipped) return;
    const count = skipped.rows.length;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);
    button.textContent = `Skipped ${count} incomplete or invalid ${count === 1 ? 'row' : 'rows'}.`;
    button.addEventListener('click', () => show(fileName, skipped));
    status.append(' ', button);
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open) container.replaceChildren();
  });
  return { appendButton };
})();
