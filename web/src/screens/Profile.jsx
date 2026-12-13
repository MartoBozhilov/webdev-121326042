import { useState } from 'react';
import { api } from '../api.js';
import { ErrorMessage, Success } from '../components.jsx';

export function Profile({ user }) {
  const [state, setState] = useState({ busy: false, token: null, error: null });

  const create = async () => {
    setState({ busy: true, token: null, error: null });
    try {
      const { token } = await api('POST', '/auth/mcp-token');
      setState({ busy: false, token, error: null });
    } catch (error) {
      setState({ busy: false, token: null, error: error.message });
    }
  };

  return (
    <div className="stack">
      <h1>Profile</h1>
      <section className="card">
        <p><strong>{user.displayName}</strong></p>
        <p className="muted">{user.email} · {user.role === 'admin' ? 'Lab manager' : 'Member'}</p>
      </section>
      <section className="card" aria-labelledby="mcp-title">
        <h2 id="mcp-title">MCP token</h2>
        <p>An MCP token lets an AI agent book labs for you, with exactly your permissions and no more. It is valid for 90 days.</p>
        {user.role === 'admin'
          ? <p className="muted">The MCP server never acts as an admin. Sign in with a member account to create a token.</p>
          : <button type="button" className="btn" onClick={create} disabled={state.busy}>{state.busy ? 'Creating…' : 'Create MCP token'}</button>}
        {state.error && <ErrorMessage message={state.error} />}
        {state.token && (
          <Success>
            <p>Copy this token now; it is shown only once. Store it as the <code>MCP_TOKEN</code> secret, never in git.</p>
            <p className="token">{state.token}</p>
          </Success>
        )}
      </section>
    </div>
  );
}
