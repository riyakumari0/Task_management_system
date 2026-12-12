"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { type CalendarTask, dayKey, dueKey, formatDueDate, isOverdue, tasksForDay, upcomingDays } from '@/lib/calendar';

const STATUS_LABEL: Record<string, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', REVIEW: 'In review' };
const MAX_SHOWN = 4;

// The dashboard's right-side calendar: the next 6 days and what's due on each.
// Trainees see their own tasks; admins see the whole team's.
export default function CalendarPanel({ isAdmin }: { isAdmin: boolean }) {
  const [today] = useState(() => new Date());
  const [tasks, setTasks] = useState<CalendarTask[]>([]);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    fetch('/api/calendar').then(r => (r.ok ? r.json() : [])).then(setTasks).catch(() => {});
  }, []);

  const days = upcomingDays(6, today);
  const day = days[selected];
  const shown = tasksForDay(tasks, day, today);
  const dueOn = (d: Date) => tasks.filter(t => dueKey(t.dueDate) === dayKey(d)).length;
  const dayName = selected === 0 ? 'today' : `on ${day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;

  return (
    <div className="card" style={{ padding: '24px' }}>
      <div className="flex-between" style={{ marginBottom: '24px' }}>
        <h3 style={{ fontSize: '1rem' }}>{day.toLocaleDateString('en-US', { month: 'long' })}</h3>
        {isAdmin && (
          <Link href="/dashboard/projects" className="badge" style={{ border: 'none', cursor: 'pointer', background: '#f1f5f9', color: 'var(--text-main)', textDecoration: 'none' }}>+ Add Task</Link>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px' }}>
        {days.map((d, i) => {
          const active = i === selected;
          const count = dueOn(d);
          return (
            <button
              key={dayKey(d)}
              type="button"
              onClick={() => setSelected(i)}
              aria-pressed={active}
              aria-label={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${count} due`}
              style={{ position: 'relative', textAlign: 'center', padding: '8px', borderRadius: '8px', background: active ? 'var(--primary)' : 'transparent', color: active ? '#fff' : 'var(--text-muted)', width: '40px', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              <div style={{ fontWeight: 700, marginBottom: '4px', color: active ? '#fff' : 'var(--text-main)' }}>{d.getDate()}</div>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase' }}>{d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
              {count > 0 && (
                <span aria-hidden="true" style={{ position: 'absolute', bottom: '2px', left: '50%', transform: 'translateX(-50%)', width: '4px', height: '4px', borderRadius: '50%', background: active ? '#fff' : 'var(--secondary)' }} />
              )}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {shown.length === 0 && <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Nothing due {dayName}.</p>}
        {shown.slice(0, MAX_SHOWN).map(task => {
          const overdue = isOverdue(task.dueDate, today);
          return (
            <div key={task.id} style={{ borderLeft: `3px solid ${overdue ? 'var(--danger)' : 'var(--primary)'}`, paddingLeft: '12px' }}>
              <div className="flex-between">
                <h4 style={{ fontSize: '0.875rem' }}>{task.title}</h4>
                <Link href={`/dashboard/projects/${task.projectId}`} aria-label={`Open ${task.projectName}`} style={{ display: 'flex' }}>
                  <MoreHorizontal size={16} color="var(--text-muted)" />
                </Link>
              </div>
              <div style={{ fontSize: '0.75rem', color: overdue ? 'var(--danger)' : 'var(--text-muted)' }}>
                {overdue ? `Overdue since ${formatDueDate(task.dueDate)} · ` : ''}
                {task.projectName}
                {isAdmin && task.assigneeName ? ` · ${task.assigneeName}` : ''}
                {` · ${STATUS_LABEL[task.status] ?? task.status}`}
              </div>
            </div>
          );
        })}
        {shown.length > MAX_SHOWN && <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>+{shown.length - MAX_SHOWN} more</p>}
      </div>
    </div>
  );
}
