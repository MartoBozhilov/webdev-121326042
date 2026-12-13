import { useState } from 'react';
import { api, formatDate, formatTime } from '../api.js';
import { ErrorMessage, Field, Success } from '../components.jsx';
import { Link } from '../router.jsx';

/** The model feature. It shows when it is working, labels its answer as a suggestion,
 *  says when the AI failed, and never books anything until the member presses Book. */
export function Assistant() {
  const [text, setText] = useState('');
  const [state, setState] = useState({ status: 'idle' });

  const ask = async (event) => {
    event.preventDefault();
    setState({ status: 'thinking' });
    try {
      const { suggestion } = await api('POST', '/assistant/suggest', { text });
      setState({ status: 'done', suggestion });
    } catch (error) {
      setState({ status: 'error', error: `The assistant could not answer: ${error.message}` });
    }
  };

  const book = async () => {
    const { suggestion } = state;
    setState({ ...state, booking: true, bookError: null });
    try {
      await api('POST', '/bookings', { labId: suggestion.lab.id, startsAt: suggestion.startsAt, endsAt: suggestion.endsAt, purpose: text.slice(0, 200) });
      setState({ status: 'booked', suggestion });
    } catch (error) {
      setState({ ...state, booking: false, bookError: error.message });
    }
  };

  const s = state.suggestion;
  return (
    <section className="assistant" aria-labelledby="assistant-title">
      <h2 id="assistant-title">Ask the booking assistant</h2>
      <form onSubmit={ask}>
        <Field id="assistant-text" label="What do you need?" hint="For example: a room for 25 students with MATLAB on Thursday afternoon for 2 hours. Do not type personal data: this text is sent to an AI service.">
          <textarea id="assistant-text" value={text} onChange={(e) => setText(e.target.value)} aria-describedby="assistant-text-hint" maxLength={500} />
        </Field>
        <button type="submit" className="btn" disabled={state.status === 'thinking' || text.trim().length < 3}>
          {state.status === 'thinking' ? 'Thinking…' : 'Suggest a lab'}
        </button>
      </form>

      <div aria-live="polite">
        {state.status === 'thinking' && (
          <div className="state state-loading" role="status"><span className="spinner" aria-hidden="true" />Thinking… this can take a few seconds.</div>
        )}
        {state.status === 'error' && <ErrorMessage message={state.error} />}
        {state.status === 'booked' && (
          <Success>Booked {s.lab.name} on {formatDate(s.startsAt)}, {formatTime(s.startsAt)}–{formatTime(s.endsAt)}. <Link to="/bookings">See my bookings</Link>.</Success>
        )}
        {state.status === 'done' && s.source === 'none' && (
          <div className="state state-empty">{s.notice && <p>{s.notice}</p>}<p>{s.message}</p></div>
        )}
        {state.status === 'done' && s.source !== 'none' && (
          <div className="card" style={{ marginTop: 'var(--space-3)' }}>
            {s.source === 'model'
              ? <span className="ai-label">AI suggestion: check before booking</span>
              : <><span className="rules-label">Rule-based suggestion</span><p className="small" style={{ marginTop: 'var(--space-2)' }}>{s.notice}</p></>}
            <p style={{ marginTop: 'var(--space-2)' }}><strong>{s.lab.name}</strong> · {formatDate(s.startsAt)}, {formatTime(s.startsAt)}–{formatTime(s.endsAt)}</p>
            <p className="muted">{s.reason}</p>
            {state.bookError && <ErrorMessage message={state.bookError} />}
            <div className="row">
              <button type="button" className="btn" onClick={book} disabled={state.booking}>{state.booking ? 'Booking…' : 'Book this'}</button>
              <Link className="btn btn-secondary" to={`/labs/${s.lab.id}`}>Open the lab</Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
