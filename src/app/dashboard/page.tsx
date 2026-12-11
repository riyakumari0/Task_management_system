"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { changeLabel, chartMax, dailyCounts } from '@/lib/progress';

type Progress = {
  xp: number;
  level: number;
  total: number;
  counts: { TODO: number; IN_PROGRESS: number; REVIEW: number; DONE: number };
  completedAt: string[];
  tasks: { id: string; title: string; status: string; dueDate: string | null; projectId: string; projectName: string }[];
};

const STATUS_LABEL: Record<string, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', REVIEW: 'In review', DONE: 'Done' };
const DAY_MS = 24 * 60 * 60 * 1000;

// Due dates are calendar days, so show them in UTC to avoid shifting a day
const formatDue = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const isOverdue = (iso: string) => new Date(iso).getTime() + DAY_MS < Date.now();

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [projects, setProjects] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json()).then(data => {
      setUser(data.user);
      if (data.user) {
        fetch('/api/projects').then(r => r.json()).then(setProjects);
        if (data.user.role === 'ADMIN') {
          fetch('/api/users/leaderboard').then(r => r.json()).then(setLeaderboard);
        } else {
          fetch('/api/me/progress').then(r => (r.ok ? r.json() : null)).then(setProgress).catch(() => {});
        }
      }
      setLoading(false);
    });
  }, []);

  if (loading) return <div>Loading dashboard...</div>;

  const isAdmin = user?.role === 'ADMIN';

  // Trainee chart: tasks finished on each of the last 7 days, compared with the 7 before
  const twoWeeks = dailyCounts((progress?.completedAt ?? []).map(d => new Date(d)), 14);
  const week = twoWeeks.slice(7);
  const doneThisWeek = week.reduce((sum, n) => sum + n, 0);
  const doneLastWeek = twoWeeks.slice(0, 7).reduce((sum, n) => sum + n, 0);
  const yMax = chartMax(week);
  const weekDays = week.map((_, i) => new Date(Date.now() - (6 - i) * DAY_MS));
  const totalTasks = progress?.total ?? 0;
  const doneTasks = progress?.counts.DONE ?? 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', paddingBottom: '40px' }}>
      {/* Banner */}
      <div className="card" style={{ background: 'var(--primary-light)', padding: '32px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: '60%', position: 'relative', zIndex: 1 }}>
          <h2 style={{ fontSize: '2rem', marginBottom: '8px', color: 'var(--text-main)' }}>
            {isAdmin ? 'Lead Evaluator Overview' : 'Today Task'}
          </h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
            {isAdmin ? 'Monitor deployment progress and team performance.' : 'Check your daily tasks and schedules'}
          </p>
          <button className="btn-primary" style={{ borderRadius: '12px' }}>
            {isAdmin ? 'View Reports' : 'Today\'s schedule'}
          </button>
        </div>
        <div style={{ position: 'absolute', right: '-20px', top: '50%', transform: 'translateY(-50%)', width: '250px', height: '250px', backgroundImage: 'url(/dashboard_banner_green.png)', backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }} />
      </div>

      {isAdmin ? (
        // --- ADMIN VIEW ---
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '24px' }}>
          {/* Active Deployments (Projects) */}
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', marginBottom: '24px' }}>Active Deployments</h3>
            {projects.length === 0 && <div style={{ color: 'var(--text-muted)' }}>No active projects found. Create one!</div>}
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {projects.map((project: any) => {
                const totalTasks = project.tasks?.length || 0;
                const doneTasks = project.tasks?.filter((t: any) => t.status === 'DONE').length || 0;
                const progress = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);
                
                return (
                  <div key={project.id} style={{ padding: '16px', background: 'var(--primary-light)', borderRadius: '12px' }}>
                    <div className="flex-between" style={{ marginBottom: '12px' }}>
                      <Link href={`/dashboard/projects/${project.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                        <h4 style={{ fontSize: '1rem', fontWeight: 600 }}>{project.name}</h4>
                      </Link>
                      <span className="badge" style={{ background: '#fff', color: 'var(--primary)', fontWeight: 600 }}>{progress}% Complete</span>
                    </div>
                    
                    <div className="progress-bg" style={{ marginBottom: '8px' }}>
                      <div className="progress-fill" style={{ width: `${progress}%`, background: 'var(--primary)' }}></div>
                    </div>
                    
                    <div className="flex-between" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      <span>{doneTasks} of {totalTasks} Tasks Completed</span>
                      <span>{project.description || 'No description'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Performers Leaderboard */}
          <div className="card">
            <h3 style={{ fontSize: '1.25rem', marginBottom: '24px' }}>Top Performers</h3>
            {leaderboard.length === 0 && <div style={{ color: 'var(--text-muted)' }}>No performers yet.</div>}
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {leaderboard.map((member: any, idx: number) => (
                <div key={member.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', background: 'var(--primary-light)', borderRadius: '12px' }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: idx === 0 ? '#f59e0b' : 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}>
                    {idx + 1}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{member.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Level {member.level} Trainee</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--secondary)' }}>{member.xp}</div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>XP</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        // --- MEMBER VIEW (Original) ---
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
            {projects.length === 0 && <div style={{ color: 'var(--text-muted)' }}>No active projects found. Wait for an assignment.</div>}
            {projects.map((project: any, index) => {
              const colors = [ 'var(--primary)', 'var(--secondary)', '#ec4899', '#3b82f6' ];
              const c = colors[index % colors.length];
              
              const totalTasks = project.tasks?.length || 0;
              const doneTasks = project.tasks?.filter((t: any) => t.status === 'DONE').length || 0;
              const progress = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

              return (
                <Link href={`/dashboard/projects/${project.id}`} key={project.id} style={{ textDecoration: 'none' }}>
                  <div className="card" style={{ cursor: 'pointer', transition: 'all 0.2s', height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ fontSize: '1rem', color: 'var(--text-main)', marginBottom: '4px' }}>{project.name}</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '16px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.description || 'Designing'}</p>
                    
                    <div style={{ marginTop: 'auto' }}>
                      <div className="flex-between" style={{ fontSize: '0.75rem', marginBottom: '4px' }}>
                        <span>Progress</span>
                        <span style={{ fontWeight: 600 }}>{progress}%</span>
                      </div>
                      <div className="progress-bg" style={{ marginBottom: '16px' }}>
                        <div className="progress-fill" style={{ width: `${progress}%`, background: c }}></div>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '24px' }}>
            {/* Tasks Progress: tasks finished on each of the last 7 days */}
            <div className="card">
              <div className="flex-between" style={{ marginBottom: '24px' }}>
                <h3 style={{ fontSize: '1rem' }}>Tasks Progress</h3>
                <select className="input-clean" style={{ width: 'auto', padding: '4px', border: 'none', background: '#f1f5f9', borderRadius: '8px', fontSize: '0.75rem' }}>
                  <option>Weekly</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: '24px' }}>
                <div
                  role="img"
                  aria-label={`Tasks finished in the last 7 days: ${week.map((n, i) => `${weekDays[i].toLocaleDateString('en-US', { weekday: 'long' })} ${n}`).join(', ')}`}
                  style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: '150px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', position: 'relative' }}
                >
                  {week.map((n, i) => (
                    <div key={i} title={`${n} finished`} style={{ width: '12px', height: `${(n / yMax) * 100}%`, minHeight: '4px', opacity: n ? 1 : 0.25, background: 'var(--primary)', borderRadius: '6px 6px 0 0' }}></div>
                  ))}
                  {/* Y Axis Labels */}
                  <div style={{ position: 'absolute', left: '-20px', top: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                    {[5, 4, 3, 2, 1, 0].map(step => {
                      const value = (yMax / 5) * step;
                      return <span key={step}>{value === 0 ? '0' : String(value).padStart(2, '0')}</span>;
                    })}
                  </div>
                </div>
                <div style={{ width: '100px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Done This Week</div>
                    <div className="flex-between"><span style={{ fontWeight: 700 }}>{doneThisWeek}</span> <span className="badge" title="Compared with the week before" style={{ background: '#ffedd5', color: 'var(--secondary)' }}>{changeLabel(doneThisWeek, doneLastWeek)}</span></div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Tasks Completed</div>
                    <div className="flex-between"><span style={{ fontWeight: 700 }}>{doneTasks}</span> <span className="badge" title="Share of your tasks that are done" style={{ background: '#ffedd5', color: 'var(--secondary)' }}>{totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100)}%</span></div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Total XP</div>
                    <div className="flex-between"><span style={{ fontWeight: 700 }}>{progress?.xp ?? 0}</span> <span className="badge" style={{ background: '#ffedd5', color: 'var(--secondary)' }}>Lvl {progress?.level ?? 1}</span></div>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', paddingLeft: '4px', paddingRight: '120px', fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {weekDays.map((day, i) => <span key={i}>{day.toLocaleDateString('en-US', { weekday: 'narrow' })}</span>)}
              </div>
            </div>

            {/* My Tasks: open tasks first (soonest due), then recently finished */}
            <div className="card">
              <h3 style={{ fontSize: '1rem', marginBottom: '8px' }}>My Tasks ({totalTasks})</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--secondary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: 'var(--secondary)' }}></span> {doneTasks}/{totalTasks} completed
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {(progress?.tasks ?? []).length === 0 && <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>No tasks assigned yet.</div>}
                {(progress?.tasks ?? []).map(task => {
                  const done = task.status === 'DONE';
                  const overdue = !done && task.dueDate !== null && isOverdue(task.dueDate);
                  return (
                    <div key={task.id} className="flex-between">
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <input type="checkbox" checked={done} readOnly aria-label={done ? 'Done' : 'Not done'} style={{ accentColor: 'var(--primary)', marginTop: '4px' }} />
                        <div>
                          <Link href={`/dashboard/projects/${task.projectId}`} style={{ textDecoration: 'none' }}>
                            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: done ? 'var(--text-muted)' : 'var(--text-main)' }}>{task.title}</div>
                          </Link>
                          <div style={{ fontSize: '0.65rem', color: overdue ? 'var(--danger)' : 'var(--text-muted)' }}>
                            {task.projectName}{task.dueDate ? ` · ${overdue ? 'Overdue' : 'Due'} ${formatDue(task.dueDate)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 700 }}>{STATUS_LABEL[task.status] ?? task.status}</div>
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Status</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
