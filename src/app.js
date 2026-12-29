(() => {
  const dropArea = document.getElementById('drop-area');
  const picker = document.getElementById('fileInput');
  const chooseFile = document.getElementById('chooseFile');
  const status = document.getElementById('status');
  const percentile = document.getElementById('percentileInput');
  const bucketCount = document.getElementById('bucketCountInput');
  const weekends = document.getElementById('includeWeekendsCheckbox');
  const weeksPerBucket = document.getElementById('weeksPerBucket');
  const averageBuckets = document.getElementById('averageBuckets');
  let tickets = [];
  let importId = 0;

  // Each chart owns its exclusions. Row IDs distinguish repeated ticket names.
  function createChart(calculate, render, inputs) {
    const excludedIds = new Set();
    const settings = {};

    function setExcluded(rowId, checked) {
      if (checked) excludedIds.add(rowId);
      else excludedIds.delete(rowId);
      update();
    }

    function update(resetSelection = false) {
      if (!tickets.length) return;
      // Keep using the last valid value while a numeric field is being edited.
      for (const [key, input] of Object.entries(inputs)) {
        if (input.validity.valid) settings[key] = input.valueAsNumber;
      }
      const { included, excluded } = Metrics.partition(tickets, excludedIds);
      const result = included.length ? calculate(included, settings) : null;
      render(result, { excluded, setExcluded, resetSelection });
    }

    function reset() {
      excludedIds.clear();
      update(true);
    }

    return { update, reset };
  }

  const histogram = createChart(Metrics.histogram, Charts.histogram, { percentile, bucketCount });
  const throughput = createChart(Metrics.throughput, Charts.throughput, { weeksPerBucket, averageBuckets });

  async function loadFile(file) {
    if (!file) return;
    const id = ++importId;
    status.classList.remove('error');
    status.textContent = `Reading ${file.name}…`;
    try {
      const result = await TicketImport.read(file);
      if (id !== importId) return;
      tickets = Metrics.withCycleTimes(result.tickets, weekends.checked);
      // A partially typed control should never leave the old file's chart visible.
      for (const input of [percentile, bucketCount, weeksPerBucket, averageBuckets]) {
        if (!input.validity.valid) input.value = input.defaultValue;
      }
      // Reveal both plot containers before Chart.js measures the canvases.
      document.body.classList.add('has-data');
      chooseFile.querySelector('span').textContent = 'Change file';
      histogram.reset();
      throughput.reset();
      document.getElementById('fileName').textContent = file.name;
      document.getElementById('file-summary').hidden = false;
      const noun = tickets.length === 1 ? 'ticket' : 'tickets';
      const messages = [`${tickets.length} ${noun} imported.`];
      if (result.reversed) {
        const subject = result.reversed === 1 ? '1 ticket ends' : `${result.reversed} tickets end`;
        messages.push(`${subject} before the start date. Original dates kept.`);
      }
      status.textContent = messages.join(' ');
      SkippedRows.appendButton(status, file.name, result.skipped);
    } catch (error) {
      if (id !== importId) return;
      status.classList.add('error');
      const previous = tickets.length ? ' Previous charts remain visible.' : '';
      status.textContent = `Could not load ${file.name}. ${error.message}${previous}`;
      SkippedRows.appendButton(status, file.name, error.skipped);
    }
  }

  chooseFile.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    loadFile(picker.files[0]);
    picker.value = '';
  });
  dropArea.addEventListener('dragover', event => {
    event.preventDefault();
    dropArea.classList.add('dragging');
  });
  dropArea.addEventListener('dragleave', event => {
    if (!dropArea.contains(event.relatedTarget)) dropArea.classList.remove('dragging');
  });
  dropArea.addEventListener('drop', event => {
    event.preventDefault();
    dropArea.classList.remove('dragging');
    loadFile(event.dataTransfer.files[0]);
  });
  percentile.addEventListener('input', () => histogram.update());
  bucketCount.addEventListener('input', () => histogram.update(true));
  weeksPerBucket.addEventListener('input', () => throughput.update(true));
  averageBuckets.addEventListener('input', () => throughput.update());
  weekends.addEventListener('change', () => {
    tickets = Metrics.withCycleTimes(tickets, weekends.checked);
    histogram.update();
    throughput.update();
  });
})();
