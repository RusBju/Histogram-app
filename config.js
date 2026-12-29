// Dashboard settings. The first matching header in each list wins.
const TicketConfig = {
  columns: {
    name: ['Nimi', 'Issue key', 'Key', 'Ticket', 'Name', 'Summary', 'Issue id', 'ID'],
    start: ['Töös oleku kuupäev', 'In progressi sisenemine', 'In progress', 'Progress',
      'Start', 'Start date', 'Started', 'Created', 'Created date'],
    end: ['Tehtud kuupäev', 'Resolved', 'End', 'End date', 'Resolution date',
      'Resolved date', 'Completed', 'Completed date', 'Closed', 'Closed date', 'Finished']
  },

  links: {
    enabled: true, // Set to false to display plain ticket names.
    idColumn: 'ID',
    baseUrl: 'https://atemix.impactic.net/odoo/all-tasks/'
  }
};

// Example ID: __export__.project_task_5108_afe94672 → 5108
function ticketUrl(id) {
  const { enabled, baseUrl } = TicketConfig.links;
  if (!enabled || !baseUrl) return null;

  const number = String(id ?? '').match(/task_(\d+)/i)?.[1];
  return number ? baseUrl + number : null;
}
