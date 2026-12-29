const Charts = (() => {
  const formatDate = date => date.toISOString().slice(0, 10);
  const shortDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC'
  });

  function draw(canvas, labels, counts, style, scales, annotations, plugins = {}) {
    Chart.getChart(canvas)?.destroy();
    new Chart(canvas, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Tickets', data: counts, ...style }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales,
        plugins: { ...plugins, annotation: { annotations } }
      }
    });
  }

  function drawHistogram(canvas, { groups, percentile, value, lineIndex }) {
    const labels = groups.map(group => group.label);
    const counts = groups.map(group => group.tickets.length);
    const stepSize = Math.ceil(Math.max(...counts) / 5) || 1;
    const line = {
      type: 'line',
      xMin: lineIndex,
      xMax: lineIndex,
      borderColor: 'red',
      borderWidth: 2,
      borderDash: [6, 6],
      label: { display: true, content: `${percentile}% at ${value}d`, position: 'start' }
    };
    draw(canvas, labels, counts,
      { backgroundColor: 'lightblue' },
      { y: { beginAtZero: true, ticks: { stepSize } } },
      { line });
    return groups.map(group => ({ ...group, label: group.label + 'd' }));
  }

  function drawThroughput(canvas, { periods, average, weeksPerBucket, averageBuckets }) {
    const labels = periods.map(p => `${formatDate(p.start)} to ${formatDate(p.end)}`);
    const counts = periods.map(p => p.tickets.length);
    const avgLine = {
      type: 'line',
      yMin: Number(average),
      yMax: Number(average),
      borderColor: 'red',
      borderWidth: 2,
      borderDash: [6, 4],
      label: {
        display: true,
        content: `Avg (last ${averageBuckets}): ${average}`,
        backgroundColor: 'rgba(255,255,255,0.9)',
        color: 'red',
        font: { style: 'italic', weight: 'bold' }
      }
    };
    const style = {
      backgroundColor: 'rgba(75, 192, 75, 0.7)',
      borderColor: 'rgb(75, 192, 75)',
      borderWidth: 1
    };
    const scales = {
      y: { beginAtZero: true, ticks: { stepSize: 1 }, title: { display: true, text: 'Tickets Count' } },
      x: { title: { display: true, text: `${weeksPerBucket}-week periods` } }
    };
    const plugins = {
      legend: { labels: { boxWidth: 20, color: '#333', font: { size: 14 } } },
      tooltip: { callbacks: { label: context => `Finished: ${context.parsed.y}` } }
    };
    draw(canvas, labels, counts, style, scales, { avgLine }, plugins);
    return periods.map((period, index) => ({
      tickets: period.tickets,
      label: shortDate.formatRange(period.start, period.end),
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
    if (group.title) {
      const count = group.tickets.length;
      const summary = document.createElement('span');
      summary.textContent = `${count} ${count === 1 ? 'ticket' : 'tickets'}`;
      button.append(summary);
      button.title = group.title;
      button.setAttribute('aria-label', `${group.title}, ${summary.textContent}`);
    }
    return button;
  }

  function createView(chartName, drawChart, defaultIndex) {
    const section = document.getElementById(chartName);
    const canvas = section.querySelector('canvas');
    const empty = section.querySelector('.plot p');
    const tabs = section.querySelector('.tabs');
    const content = section.querySelector('.ticket-list');
    let selected;

    return function render(result, { excluded, setExcluded, resetSelection }) {
      canvas.hidden = !result;
      empty.hidden = Boolean(result);
      if (!result) Chart.getChart(canvas)?.destroy();
      const groups = result ? drawChart(canvas, result) : [];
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
