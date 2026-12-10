"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

const OAUTH_MESSAGES: Record<string, string> = {
  oauth_not_configured: 'This sign-in option is not set up yet. Please use your email and password.',
  oauth_pending: 'Your account is pending admin approval.',
  oauth_email_exists: 'An account with this email already exists. Please sign in with your password.',
  oauth_no_email: 'We could not get your email from that account. Please sign up with your email instead.',
  oauth_failed: 'Sign-in was cancelled or failed. Please try again.',
};

export default function LandingAuth() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('MEMBER');
  const [error, setError] = useState('');
  const router = useRouter();

  // Show why a Google, X or Facebook sign-in came back here
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('error');
    if (!code) return;
    setError(OAUTH_MESSAGES[code] || OAUTH_MESSAGES.oauth_failed);
    window.history.replaceState(null, '', '/');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
    const body = isLogin ? { email, password } : { email, password, name, role };
    
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await res.json();
      if (res.ok) {
        if (data.message) {
          // Registration success but pending approval
          setIsLogin(true);
          setError(data.message);
        } else {
          router.push('/dashboard');
        }
      } else {
        setError(data.error || 'Authentication failed');
      }
    } catch (err) {
      setError('Network error occurred.');
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#e6f4ea', /* Soft green fallback */
      padding: '24px'
    }}>
      <div style={{
        position: 'relative',
        width: '100%',
        maxWidth: '1000px',
        minHeight: '600px',
        backgroundColor: '#fff',
        borderRadius: '24px',
        overflow: 'hidden',
        boxShadow: '0 20px 40px rgba(0,0,0,0.1)'
      }}>
        {/* Background Image Container */}
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          zIndex: 0,
          backgroundImage: 'url(/botanical_bg.png)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }} />

        {/* White organic shape, with the form in normal flow above it */}
        <div className="auth-blob" />
        <div className="auth-content">
          {/* Header */}
          <div className="flex-between" style={{ marginBottom: '48px', width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, color: '#f59e0b', fontSize: '1.25rem' }}>
              <span style={{ fontSize: '1.5rem' }}>🌸</span> AstroTask
            </div>
            <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              <button type="button" className="auth-tab" aria-pressed={isLogin} style={{ color: isLogin ? '#f59e0b' : 'inherit' }} onClick={() => setIsLogin(true)}>Sign In</button>|
              <button type="button" className="auth-tab" aria-pressed={!isLogin} style={{ color: !isLogin ? '#f59e0b' : 'inherit' }} onClick={() => setIsLogin(false)}>Sign Up</button>
            </div>
          </div>

          {/* Form Area */}
          <div style={{ maxWidth: '350px', margin: '0 auto', width: '100%' }}>
            <h1 style={{ fontSize: '2rem', color: 'var(--text-main)', marginBottom: '4px', fontWeight: 400 }}>Hello there,</h1>
            <h1 style={{ fontSize: '2rem', color: 'var(--text-main)', marginBottom: '8px', fontWeight: 700 }}>LLM Trainee Portal</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '40px' }}>Sign in to manage your annotation and evaluation tasks.</p>
            
            {error && (
              <div role="alert" style={{ padding: '12px', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', borderRadius: '8px', marginBottom: '24px', fontSize: '0.875rem' }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {!isLogin && (
                <>
                  <div>
                    <label htmlFor="name" style={{ display: 'block', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-main)', marginBottom: '4px' }}>FULL NAME</label>
                    <input id="name" autoComplete="name" required type="text" className="input-clean" value={name} onChange={e => setName(e.target.value)} placeholder="Enter your full name" />
                  </div>
                  <div>
                    <label htmlFor="role" style={{ display: 'block', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-main)', marginBottom: '4px' }}>ROLE</label>
                    <select id="role" className="input-clean" value={role} onChange={e => setRole(e.target.value)}>
                      <option value="MEMBER">LLM Trainee</option>
                      <option value="ADMIN">Lead Evaluator</option>
                    </select>
                  </div>
                </>
              )}
              
              <div>
                <label htmlFor="email" style={{ display: 'block', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-main)', marginBottom: '4px', textTransform: 'uppercase' }}>Email</label>
                <input id="email" autoComplete="email" required type="email" className="input-clean" value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your email address" />
              </div>
              
              <div>
                <label htmlFor="password" style={{ display: 'block', fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.05em', color: 'var(--text-main)', marginBottom: '4px', textTransform: 'uppercase' }}>Password</label>
                <input id="password" autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={isLogin ? undefined : 8} required type="password" className="input-clean" value={password} onChange={e => setPassword(e.target.value)} placeholder={isLogin ? 'Enter your password' : 'At least 8 characters'} />
                <div style={{ textAlign: 'right', marginTop: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setError('Ask your Lead Evaluator to reset your password from Team Management. They will give you a temporary password to log in with.')}
                    style={{ fontSize: '0.65rem', color: 'var(--text-muted)', cursor: 'pointer', background: 'none', border: 'none', padding: 0, fontFamily: 'inherit' }}
                  >
                    Forgot password?
                  </button>
                </div>
              </div>

              <div style={{ marginTop: '8px' }}>
                <button type="submit" className="btn-orange">
                  {isLogin ? 'LOGIN' : 'SIGN UP'}
                </button>
              </div>
            </form>
          </div>
          
          <div style={{ marginTop: 'auto', paddingTop: '24px', fontSize: '0.75rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '16px', justifyContent: 'center' }}>
            <span>Sign in with:</span>
            <a href="/api/auth/oauth/google" aria-label="Sign in with Google" style={{ fontWeight: 'bold', color: '#f59e0b', textDecoration: 'none', padding: '4px' }}>G</a>
            <a href="/api/auth/oauth/x" aria-label="Sign in with X" style={{ fontWeight: 'bold', color: '#f59e0b', textDecoration: 'none', padding: '4px' }}>X</a>
            <a href="/api/auth/oauth/facebook" aria-label="Sign in with Facebook" style={{ fontWeight: 'bold', color: '#f59e0b', textDecoration: 'none', padding: '4px' }}>f</a>
          </div>
        </div>
      </div>
    </div>
  );
}
