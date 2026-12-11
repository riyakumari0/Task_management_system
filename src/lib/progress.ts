// Helpers for the trainee dashboard: the weekly progress chart and the task list.

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

// How many dates fall on each of the last `days` days (local time), oldest first, ending today
export function dailyCounts(dates: Date[], days: number, today = new Date()) {
  const counts = new Array<number>(days).fill(0);
  const end = startOfDay(today).getTime();
  for (const date of dates) {
    const daysAgo = Math.round((end - startOfDay(date).getTime()) / DAY_MS);
    if (daysAgo >= 0 && daysAgo < days) counts[days - 1 - daysAgo] += 1;
  }
  return counts;
}

// "+50%", "-20%", "0%", or "New" when there is nothing to compare with
export function changeLabel(current: number, previous: number) {
  if (previous === 0) return current === 0 ? '0%' : 'New';
  const change = Math.round(((current - previous) / previous) * 100);
  return `${change > 0 ? '+' : ''}${change}%`;
}

// The top of the chart's y-axis: at least 5, and always a multiple of 5
export function chartMax(counts: number[]) {
  return Math.max(5, Math.ceil(Math.max(0, ...counts) / 5) * 5);
}

type ListTask = { status: string; dueDate: Date | null; completedAt: Date | null };

// Open tasks first (soonest due date first, no date last), then the most recently finished
export function tasksToShow<T extends ListTask>(tasks: T[], limit = 4): T[] {
  const time = (date: Date | null, fallback: number) => (date ? date.getTime() : fallback);
  const open = tasks
    .filter(t => t.status !== 'DONE')
    .sort((a, b) => time(a.dueDate, Number.MAX_SAFE_INTEGER) - time(b.dueDate, Number.MAX_SAFE_INTEGER));
  const done = tasks
    .filter(t => t.status === 'DONE')
    .sort((a, b) => time(b.completedAt, 0) - time(a.completedAt, 0));
  return [...open, ...done].slice(0, limit);
}
