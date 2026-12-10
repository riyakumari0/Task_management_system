import { describe, expect, it, vi } from 'vitest';
import { appUrl, callbackUrl, getProvider } from '@/lib/oauth';

describe('getProvider', () => {
  it('returns nothing for a provider without keys', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', '');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect(getProvider('google')).toBeNull();
  });

  it.each(['github', '__proto__', 'constructor', 'toString'])('rejects the unknown name %j', (name) => {
    expect(getProvider(name)).toBeNull();
  });

  it('returns the provider with its keys once they are set', () => {
    vi.stubEnv('X_CLIENT_ID', 'id');
    vi.stubEnv('X_CLIENT_SECRET', 'secret');
    expect(getProvider('x')).toMatchObject({ clientId: 'id', clientSecret: 'secret', pkce: true, basicAuth: true });
  });

  it('uses a Google email only when Google has verified it', () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', 'id');
    vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secret');
    const google = getProvider('google')!;
    const profile = { sub: '1', name: 'Asha', email: 'asha@example.com' };
    expect(google.toProfile({ ...profile, email_verified: false }).email).toBeNull();
    expect(google.toProfile({ ...profile, email_verified: true }).email).toBe('asha@example.com');
  });
});

describe('appUrl and callbackUrl', () => {
  it('use APP_URL when set, without a trailing slash', () => {
    vi.stubEnv('APP_URL', 'https://astrotask.example.com/');
    const req = new Request('http://10.0.0.5:3000/api/auth/oauth/google');
    expect(appUrl(req)).toBe('https://astrotask.example.com');
    expect(callbackUrl(req, 'google')).toBe('https://astrotask.example.com/api/auth/oauth/google/callback');
  });

  it('fall back to the address the request came to', () => {
    vi.stubEnv('APP_URL', '');
    expect(appUrl(new Request('http://localhost:3000/api/auth/oauth/x'))).toBe('http://localhost:3000');
  });
});
