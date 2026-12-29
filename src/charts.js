const Charts = (() => {
  const formatDate = date => date.toISOString().slice(0, 10);
  const shortDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC'
  });
  const fullDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
  const ticketCount = count => `${count} ${count === 1 ? 'ticket' : 'tickets'}`;
  const marker = {
    type: 'line',
    borderColor: '#b45520',
    borderWidth: 2,
    borderDash: [5, 4]
  };
  const markerLabel = {
    display: true,
    backgroundColor: '#934414',
    color: '#fff',
    borderRadius: 5,
    padding: { x: 8, y: 5 },
    font: { size: 12, weight: 600 }
  };
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#50665c';
  Chart.defaults.borderColor = '#e1eae4';

  function draw(canvas, labels, counts, scales, annotations, plugins = {}) {
    const color = getComputedStyle(canvas).getPropertyValue('--accent').trim();
    Chart.getChart(canvas)?.destroy();
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Tickets', data: counts, backgroundColor: color,
          borderRadius: 5, maxBarThickness: 82
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280 },
        scales: { ...scales, x: { grid: { display: false }, ...scales.x } },
        plugins: {
          legend: { align: 'start', labels: { usePointStyle: true, pointStyle: 'rectRounded', boxHeight: 10 } },
          ...plugins,
          annotation: { annotations }
        }
      }
    });
  }

  function drawHistogram(canvas, { groups, percentile, value, lineIndex }, summary) {
    const labels = groups.map(group => group.label);
    const counts = groups.map(group => group.tickets.length);
    summary.textContent = ticketCount(counts.reduce((sum, count) => sum + count, 0));
    const stepSize = Math.ceil(Math.max(...counts) / 5) || 1;
    const line = {
      ...marker,
      xMin: lineIndex,
      xMax: lineIndex,
      label: { ...markerLabel, content: `${percentile}% at ${value}d`, position: 'end' }
    };
    draw(canvas, labels, counts,
      {
        y: { beginAtZero: true, ticks: { stepSize } },
        x: { title: { display: true, text: 'Cycle time in days' } }
      },
      { line });
    return groups.map(group => ({ ...group, label: group.label + 'd' }));
  }

  function drawThroughput(canvas, { periods, average, weeksPerBucket, averageBuckets }, summary) {
    summary.textContent = fullDate.formatRange(periods[0].start, periods[periods.length - 1].end);
    const labels = periods.map(p => `${formatDate(p.start)} to ${formatDate(p.end)}`);
    const counts = periods.map(p => p.tickets.length);
    const avgLine = {
      ...marker,
      yMin: Number(average),
      yMax: Number(average),
      label: {
        ...markerLabel,
        content: `Avg (last ${averageBuckets}): ${average}`
      }
    };
    const ranges = periods.map(({ start, end }) => {
      // The heading carries the years for shorter periods that cross New Year.
      if (weeksPerBucket < 52 && start.getUTCFullYear() !== end.getUTCFullYear()) {
        return `${shortDate.format(start)}–${shortDate.format(end)}`;
      }
      return shortDate.formatRange(start, end).replace(/\s*–\s*/g, '–');
    });
    const scales = {
      y: { beginAtZero: true, ticks: { stepSize: 1 } },
      x: {
        title: { display: true, text: `${weeksPerBucket}-week periods` },
        ticks: { callback: index => ranges[index], maxRotation: 0 }
      }
    };
    const plugins = {
      tooltip: { callbacks: { label: context => `Finished: ${context.parsed.y}` } }
    };
    draw(canvas, labels, counts, scales, { avgLine }, plugins);
    return periods.map((period, index) => ({
      tickets: period.tickets,
      label: ranges[index],
      title: labels[index]
    }));
  }

  function showName(cell, { name, url }) {
    cell.className = 'ticket-name';
    cell.title = name;
    let text = cell;
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      cell.append(link);
      text = link;
    }
    // Keep later words intact at the ellipsis. A long first word can still be clipped.
    const [first, ...rest] = name.split(/\s+/);
    text.textContent = first;
    for (const word of rest) {
      const span = document.createElement('span');
      span.textContent = word;
      text.append(' ', span);
    }
  }

  function showTickets(content, { tickets, excluded }, setExcluded, chartName) {
    if (!tickets.length) {
      content.textContent = 'No tickets in this range';
      return;
    }
    const table = document.createElement('table');
    const heading = table.createTHead().insertRow();
    for (const label of ['Name', 'Start', 'End', 'Cycle Time', 'Exclude']) {
      const header = document.createElement('th');
      header.textContent = label;
      heading.append(header);
    }
    const body = table.createTBody();
    for (const ticket of tickets) {
      const row = body.insertRow();
      showName(row.insertCell(), ticket);
      const values = [formatDate(ticket.start), formatDate(ticket.end), ticket.cycleTime];
      for (const value of values) row.insertCell().textContent = value;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(excluded);
      checkbox.setAttribute('aria-label', `Exclude ${ticket.name} from ${chartName}`);
      checkbox.addEventListener('change', () => setExcluded(ticket.rowId, checkbox.checked));
      row.insertCell().append(checkbox);
    }
    content.replaceChildren(table);
  }

  function tabButton(group, content) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = group.label;
    button.setAttribute('aria-controls', content.id);
    if (group.excluded) button.className = 'excluded-tab';
    if (!group.excluded) {
      const count = group.tickets.length;
      const summary = document.createElement('span');
      summary.textContent = ticketCount(count);
      button.append(summary);
      if (group.title) button.title = group.title;
      button.setAttribute('aria-label', `${group.title || group.label}, ${summary.textContent}`);
    }
    return button;
  }

  function createView(chartName, drawChart, defaultIndex) {
    const section = document.getElementById(chartName);
    const canvas = section.querySelector('canvas');
    const summary = section.querySelector('h2 small');
    const empty = section.querySelector('.plot p');
    const tabs = section.querySelector('.tabs');
    const content = section.querySelector('.ticket-list');
    let selected;

    return function render(result, { excluded, setExcluded, resetSelection }) {
      canvas.hidden = !result;
      empty.hidden = Boolean(result);
      if (!result) Chart.getChart(canvas)?.destroy();
      summary.textContent = '';
      const groups = result ? drawChart(canvas, result, summary) : [];
      const initial = defaultIndex(groups);
      // Recalculation can move a ticket outside every visible range.
      // Its checkbox must still be reachable, even when every row is excluded.
      if (excluded.length) {
        groups.push({ label: `Excluded (${excluded.length})`, tickets: excluded, excluded: true });
      }

      const buttons = groups.map((group, index) => {
        const button = tabButton(group, content);
        button.addEventListener('click', () => {
          selected = group.excluded ? 'excluded' : index;
          for (const other of buttons) other.setAttribute('aria-pressed', other === button);
          showTickets(content, group, setExcluded, chartName);
        });
        return button;
      });
      tabs.replaceChildren(...buttons);
      const index = selected === 'excluded' && excluded.length ? groups.length - 1 : selected;
      const active = !resetSelection && buttons[index] ? index : initial;
      buttons[active].click();
    };
  }

  return {
    histogram: createView('histogram', drawHistogram, () => 0),
    throughput: createView('throughput', drawThroughput, groups => Math.max(0, groups.length - 1))
  };
})();
