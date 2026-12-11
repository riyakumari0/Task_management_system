"use client";
import { useState } from 'react';

const labelStyle = { display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' } as const;

export default function AccountPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (newPassword !== confirmPassword) {
      setMessage({ ok: false, text: 'The new passwords do not match.' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setMessage({ ok: true, text: 'Password changed. You are still logged in here, and logged out on your other devices.' });
      } else {
        setMessage({ ok: false, text: data.error || 'Could not change your password.' });
      }
    } catch {
      setMessage({ ok: false, text: 'Network error occurred.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ paddingBottom: '40px' }}>
      <h2 style={{ fontSize: '1.25rem', marginBottom: '24px' }}>Account</h2>

      <div className="card">
        <h3 style={{ fontSize: '1rem', marginBottom: '16px', color: 'var(--text-main)' }}>Change Password</h3>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '24px' }}>
          Got a temporary password from your Lead Evaluator? Change it here to one only you know.
        </p>

        {message && (
          <div
            role={message.ok ? 'status' : 'alert'}
            style={{
              padding: '12px',
              borderRadius: '8px',
              marginBottom: '24px',
              fontSize: '0.875rem',
              fontWeight: 600,
              background: message.ok ? 'var(--primary-light)' : 'rgba(239, 68, 68, 0.1)',
              color: message.ok ? 'var(--primary)' : 'var(--danger)',
            }}
          >
            {message.text}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '400px' }}>
          <div>
            <label htmlFor="current-password" style={labelStyle}>Current Password</label>
            <input id="current-password" type="password" autoComplete="current-password" required className="input-clean" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label htmlFor="new-password" style={labelStyle}>New Password</label>
            <input id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} className="input-clean" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          <div>
            <label htmlFor="confirm-password" style={labelStyle}>Confirm New Password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} className="input-clean" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
          </div>
          <button type="submit" className="btn-orange" disabled={saving} style={{ marginTop: '8px' }}>
            {saving ? 'Saving...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
