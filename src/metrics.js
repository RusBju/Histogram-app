// The same bucket holds the chart count and the tickets shown in its tab.
const Metrics = (() => {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const PERIOD_COUNT = 6;

  function cycleTime(start, end, includeWeekends) {
    if (includeWeekends) return Math.floor((end - start) / DAY_MS) + 1;

    let days = 0;
    for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
      if (date.getDay() !== 0 && date.getDay() !== 6) days++;
    }
    return days || 1;
  }

  function withCycleTimes(tickets, includeWeekends) {
    return tickets.map((ticket, rowId) => ({
      ...ticket,
      rowId,
      cycleTime: cycleTime(ticket.start, ticket.end, includeWeekends)
    }));
  }

  function partition(tickets, excludedIds) {
    const included = [];
    const excluded = [];
    for (const ticket of tickets) {
      const target = excludedIds.has(ticket.rowId) ? excluded : included;
      target.push(ticket);
    }
    return { included, excluded };
  }

  function histogram(tickets, { bucketCount, percentile }) {
    const sorted = tickets.map(ticket => ticket.cycleTime).sort((a, b) => a - b);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const size = Math.ceil((max - min + 1) / bucketCount);
    const bucketIndex = days => Math.min(Math.floor((days - min) / size), bucketCount - 1);

    const groups = Array.from({ length: bucketCount }, (_, index) => {
      const start = min + index * size;
      return { label: `${start}-${start + size - 1}`, tickets: [] };
    });
    for (const ticket of tickets) {
      groups[bucketIndex(ticket.cycleTime)].tickets.push(ticket);
    }

    // Preserve the original zero-based percentile selection, including 100%.
    const rank = Math.floor((percentile / 100) * sorted.length);
    const value = sorted[Math.min(rank, sorted.length - 1)];
    return { groups, percentile, value, lineIndex: bucketIndex(value) };
  }

  function throughput(tickets, { weeksPerBucket = 2, averageBuckets = 3 } = {}) {
    const periodDays = weeksPerBucket * 7;
    const finished = tickets.map(({ end }) =>
      new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
    );
    const latest = finished.reduce((a, b) => Math.max(a, b));

    // Keep fixed 24-hour offsets and inclusive boundaries, even across DST.
    const periods = Array.from({ length: PERIOD_COUNT }, (_, index) => {
      const end = latest - (PERIOD_COUNT - 1 - index) * periodDays * DAY_MS;
      const start = end - (periodDays - 1) * DAY_MS;
      const completed = tickets.filter((_, i) => finished[i] >= start && finished[i] <= end);
      return { start: new Date(start), end: new Date(end), tickets: completed };
    });
    const recent = periods.slice(-averageBuckets);
    const average = (recent.reduce((sum, p) => sum + p.tickets.length, 0) / recent.length).toFixed(2);
    return { periods, average, weeksPerBucket, averageBuckets };
  }

  return { withCycleTimes, partition, histogram, throughput };
})();
