// Helpers for due dates and the dashboard calendar.
// Due dates are calendar days saved as UTC midnight (from <input type="date">), so they
// are compared as "YYYY-MM-DD" text and never shifted by the viewer's time zone.

export type CalendarTask = {
  id: string;
  title: string;
  status: string;
  dueDate: string;
  projectId: string;
  projectName: string;
  assigneeName: string | null;
};

const pad = (n: number) => String(n).padStart(2, '0');

// A local date as "YYYY-MM-DD"
export function dayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// A due date as "YYYY-MM-DD"
export function dueKey(dueDate: string | Date) {
  return new Date(dueDate).toISOString().slice(0, 10);
}

// A due date as "20 Dec"
export function formatDueDate(dueDate: string | Date) {
  return new Date(dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
}

// True when an unfinished task's due day is before today
export function isOverdue(dueDate: string | Date, today = new Date()) {
  return dueKey(dueDate) < dayKey(today);
}

// `count` days starting today, at local midnight
export function upcomingDays(count: number, today = new Date()) {
  return Array.from({ length: count }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
}

// What to list for one day: tasks due that day. For today, overdue tasks come first.
export function tasksForDay<T extends { dueDate: string | Date }>(tasks: T[], day: Date, today = new Date()) {
  const key = dayKey(day);
  const overdue = key === dayKey(today) ? tasks.filter(t => isOverdue(t.dueDate, today)) : [];
  return [...overdue, ...tasks.filter(t => dueKey(t.dueDate) === key)];
}

// A due date from a form or JSON: empty means none (null), a valid date gives a Date,
// anything else gives undefined so the API can refuse it.
export function parseDueDate(value: unknown): Date | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
