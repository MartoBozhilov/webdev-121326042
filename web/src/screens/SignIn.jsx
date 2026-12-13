import { useState } from 'react';
import { api } from '../api.js';
import { ErrorMessage, Field } from '../components.jsx';

const GOOGLE_ERRORS = {
  google_unavailable: 'Google sign-in is not set up on this server yet. Use your e-mail and password.',
  google_failed: 'Google sign-in did not finish. Please try again.',
  google_unverified: 'Google has not verified this e-mail address. Sign in with your password first.',
};

export function SignIn({ googleEnabled, search, onSignedIn }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', displayName: '' });
  const [status, setStatus] = useState({ busy: false, error: GOOGLE_ERRORS[new URLSearchParams(search).get('error')] ?? null });
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setStatus({ busy: true, error: null });
    try {
      await api('POST', mode === 'login' ? '/auth/login' : '/auth/register', form);
      await onSignedIn();
    } catch (error) {
      setStatus({ busy: false, error: error.message });
    }
  };

  return (
    <div className="auth-box">
      <h1>{mode === 'login' ? 'Sign in' : 'Create an account'}</h1>
      <p className="muted">Book a university lab for your class, project or study group.</p>
      {status.error && <ErrorMessage message={status.error} />}
      <form onSubmit={submit} noValidate>
        {mode === 'register' && (
          <Field id="name" label="Name"><input id="name" autoComplete="name" value={form.displayName} onChange={set('displayName')} /></Field>
        )}
        <Field id="email" label="E-mail">
          <input id="email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        </Field>
        <Field id="password" label="Password" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
          <input id="password" type="password" required aria-describedby={mode === 'register' ? 'password-hint' : undefined}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={set('password')} />
        </Field>
        <button type="submit" className="btn" disabled={status.busy} style={{ width: '100%' }}>
          {status.busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <div className="divider">or</div>
      {googleEnabled
        ? <a className="btn btn-secondary" style={{ width: '100%' }} href="/api/auth/google">Continue with Google</a>
        : <p className="muted small">Google sign-in is not set up on this server.</p>}
      <p style={{ marginTop: 'var(--space-5)' }}>
        {mode === 'login' ? 'New here? ' : 'Already have an account? '}
        <button type="button" className="btn-link" style={{ textDecoration: 'underline', color: 'var(--color-primary)', padding: 0, minHeight: 'var(--touch-target)' }}
          onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setStatus({ busy: false, error: null }); }}>
          {mode === 'login' ? 'Create an account' : 'Sign in instead'}
        </button>
      </p>
    </div>
  );
}
