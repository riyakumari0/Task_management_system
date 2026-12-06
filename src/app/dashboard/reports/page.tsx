"use client";
import { useEffect, useState } from 'react';

type Counts = { total: number; TODO: number; IN_PROGRESS: number; REVIEW: number; DONE: number };
type Report =
  | { role: 'ADMIN'; trainees: number; pendingApprovals: number; tasks: Counts; completionRate: number }
  | { role: 'MEMBER'; xp: number; level: number; tasks: Counts; completionRate: number };

export default function ReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    fetch('/api/reports')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setReport)
      .catch(() => setError('Could not load the report. Please refresh the page.'));
  }, []);

  const downloadCsv = async () => {
    setDownloading(true);
    try {
      const res = await fetch('/api/reports?format=csv');
      if (!res.ok) throw new Error(String(res.status));
      const name = res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'astrotask-report.csv';
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      alert('Could not download the report. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  if (error) return <div className="card">{error}</div>;
  if (!report) return <div>Loading...</div>;

  const { tasks } = report;

  return (
    <div className="card">
      <h2 style={{ marginBottom: '24px' }}>Evaluation Reports</h2>
      {report.role === 'ADMIN' ? (
        <div>
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>Global Trainee Performance Report</h3>
          <div style={{ padding: '24px', background: 'var(--primary-light)', borderRadius: '12px', marginBottom: '16px' }}>
            <p><strong>Active Trainees:</strong> {report.trainees}</p>
            <p><strong>Tasks Completed:</strong> {tasks.DONE} of {tasks.total} ({report.completionRate}%)</p>
            <p><strong>In Progress / In Review:</strong> {tasks.IN_PROGRESS} / {tasks.REVIEW}</p>
            <p><strong>Accounts Waiting for Approval:</strong> {report.pendingApprovals}</p>
          </div>
          <button className="btn-primary" onClick={downloadCsv} disabled={downloading}>
            {downloading ? 'Preparing...' : 'Download CSV Report'}
          </button>
        </div>
      ) : (
        <div>
          <h3 style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>Your Progress Report</h3>
          <div style={{ padding: '24px', background: 'var(--primary-light)', borderRadius: '12px', marginBottom: '16px' }}>
            <p><strong>Tasks Completed:</strong> {tasks.DONE} of {tasks.total} ({report.completionRate}%)</p>
            <p><strong>In Progress / In Review:</strong> {tasks.IN_PROGRESS} / {tasks.REVIEW}</p>
            <p><strong>XP:</strong> {report.xp} (Level {report.level})</p>
          </div>
          <button className="btn-primary" onClick={downloadCsv} disabled={downloading}>
            {downloading ? 'Preparing...' : 'Download My Report'}
          </button>
        </div>
      )}
    </div>
  );
}
