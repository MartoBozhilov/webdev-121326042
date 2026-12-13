import { useState } from 'react';
import { api, formatDate, formatTime } from '../api.js';
import { ErrorMessage, StateView, Success, useResource } from '../components.jsx';
import { Link } from '../router.jsx';

export function MyBookings() {
  const bookings = useResource(() => api('GET', '/bookings/mine'), []);
  const [action, setAction] = useState({ busyId: null, error: null, done: null });

  const cancel = async (booking) => {
    setAction({ busyId: booking.id, error: null, done: null });
    try {
      await api('DELETE', `/bookings/${booking.id}`);
      setAction({ busyId: null, error: null, done: `Cancelled ${booking.labName} on ${formatDate(booking.startsAt)}, ${formatTime(booking.startsAt)}.` });
      bookings.reload();
    } catch (error) {
      setAction({ busyId: null, error: error.message, done: null });
    }
  };

  return (
    <div className="stack">
      <h1>My bookings</h1>
      {action.done && <Success>{action.done}</Success>}
      {action.error && <ErrorMessage message={action.error} />}
      <div aria-live="polite">
        <StateView resource={bookings} loadingLabel="Loading your bookings…"
          isEmpty={(data) => data.bookings.length === 0}
          empty={<p>You have no upcoming bookings. <Link to="/">Browse labs</Link> to book one.</p>}>
          {(data) => (
            <ul className="list">
              {data.bookings.map((b) => (
                <li key={b.id} className="card list-item">
                  <div>
                    <strong>{b.labName}</strong>
                    <div>{formatDate(b.startsAt)}, {formatTime(b.startsAt)}–{formatTime(b.endsAt)}</div>
                    {b.purpose && <div className="muted small">{b.purpose}</div>}
                  </div>
                  <button type="button" className="btn btn-danger" disabled={action.busyId === b.id} onClick={() => cancel(b)}
                    aria-label={`Cancel ${b.labName} on ${formatDate(b.startsAt)} at ${formatTime(b.startsAt)}`}>
                    {action.busyId === b.id ? 'Cancelling…' : 'Cancel'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </StateView>
      </div>
    </div>
  );
}
