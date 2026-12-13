import { useState } from 'react';
import { api, formatDate, formatTime, todayIso } from '../api.js';
import { ErrorMessage, Field, StateView, Success, useResource } from '../components.jsx';
import { Link } from '../router.jsx';

export function LabDetail({ labId }) {
  const [date, setDate] = useState(todayIso());
  const [start, setStart] = useState(null);
  const [hours, setHours] = useState(1);
  const [purpose, setPurpose] = useState('');
  const [result, setResult] = useState({ busy: false, error: null, done: null });

  const lab = useResource(() => api('GET', `/labs/${labId}`), [labId]);
  const slots = useResource(() => api('GET', `/labs/${labId}/slots?date=${date}`), [labId, date]);

  const changeDate = (value) => { setDate(value); setStart(null); setResult({ busy: false, error: null, done: null }); };

  const book = async (event) => {
    event.preventDefault();
    const startsAt = new Date(start);
    const endsAt = new Date(startsAt.getTime() + hours * 3600 * 1000);
    setResult({ busy: true, error: null, done: null });
    try {
      const { booking } = await api('POST', '/bookings', { labId, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), purpose });
      setResult({ busy: false, error: null, done: booking });
      setStart(null);
      setPurpose('');
      slots.reload();
    } catch (error) {
      setResult({ busy: false, error: error.message, done: null });
    }
  };

  return (
    <div className="stack">
      <p><Link to="/">← All labs</Link></p>
      <StateView resource={lab} loadingLabel="Loading the lab…" isEmpty={() => false}>
        {({ lab: l }) => (
          <section>
            <h1>{l.name}</h1>
            <p className="muted">{l.building}, room {l.room} · {l.capacity} seats</p>
            {l.description && <p>{l.description}</p>}
            <ul className="chips" aria-label="Equipment">{l.equipment.map((e) => <li key={e.name} className="chip">{e.name} × {e.quantity}</li>)}</ul>
          </section>
        )}
      </StateView>

      <section className="card" aria-labelledby="book-title">
        <h2 id="book-title">Book a slot</h2>
        <Field id="date" label="Date">
          <input id="date" type="date" min={todayIso()} value={date} onChange={(e) => changeDate(e.target.value)} />
        </Field>
        {result.done && (
          <Success>Booked for {formatDate(result.done.startsAt)}, {formatTime(result.done.startsAt)}–{formatTime(result.done.endsAt)}. <Link to="/bookings">See my bookings</Link>.</Success>
        )}
        <div aria-live="polite">
          <StateView resource={slots} loadingLabel="Loading free slots…"
            isEmpty={(data) => !data.slots.some((s) => s.free)}
            empty={<p>Every slot on this day is taken or already over. Pick another date.</p>}>
            {(data) => (
              <form onSubmit={book}>
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="field" style={{ fontWeight: 600 }}>Start time (Sofia time)</legend>
                  <ul className="slots">
                    {data.slots.map((slot) => (
                      <li key={slot.startsAt}>
                        <button type="button" className="slot" disabled={!slot.free} aria-pressed={start === slot.startsAt}
                          aria-label={`${slot.label}${slot.free ? ', free' : ', taken'}`} onClick={() => setStart(slot.startsAt)}>
                          {slot.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </fieldset>
                <div className="row">
                  <Field id="hours" label="Length">
                    <select id="hours" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                      {[1, 2, 3, 4].map((h) => <option key={h} value={h}>{h} hour{h > 1 ? 's' : ''}</option>)}
                    </select>
                  </Field>
                  <Field id="purpose" label="Purpose (optional)">
                    <input id="purpose" maxLength={200} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
                  </Field>
                </div>
                {result.error && <ErrorMessage message={result.error} />}
                <button type="submit" className="btn" style={{ marginTop: 'var(--space-4)' }} disabled={!start || result.busy}>
                  {result.busy ? 'Booking…' : start ? `Book from ${formatTime(start)}` : 'Pick a start time'}
                </button>
              </form>
            )}
          </StateView>
        </div>
      </section>
    </div>
  );
}
