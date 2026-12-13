import { useState } from 'react';
import { api } from '../api.js';
import { ErrorMessage, Field, StateView, Success, useResource } from '../components.jsx';

const EMPTY = { name: '', building: '', room: '', capacity: '', description: '', equipment: '' };

// "PC x 30" per line <-> [{ name: 'PC', quantity: 30 }]
const parseEquipment = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
  const match = /^(.*?)\s*[x×]\s*(\d+)$/i.exec(line);
  return match ? { name: match[1], quantity: Number(match[2]) } : { name: line, quantity: 1 };
});
const showEquipment = (items) => items.map((e) => `${e.name} x ${e.quantity}`).join('\n');

export function ManageLabs() {
  const labs = useResource(() => api('GET', '/labs'), []);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [status, setStatus] = useState({ busy: false, error: null, done: null });
  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const edit = (lab) => {
    setEditing(lab.id);
    setForm({ ...lab, capacity: String(lab.capacity), equipment: showEquipment(lab.equipment) });
    setStatus({ busy: false, error: null, done: null });
    document.getElementById('lab-name')?.focus();
  };

  const save = async (event) => {
    event.preventDefault();
    setStatus({ busy: true, error: null, done: null });
    const body = { ...form, capacity: Number(form.capacity), equipment: parseEquipment(form.equipment) };
    try {
      if (editing) await api('PUT', `/labs/${editing}`, body);
      else await api('POST', '/labs', body);
      setStatus({ busy: false, error: null, done: `Saved ${form.name}.` });
      setForm(EMPTY);
      setEditing(null);
      labs.reload();
    } catch (error) {
      setStatus({ busy: false, error: error.message, done: null });
    }
  };

  const remove = async (lab) => {
    setStatus({ busy: true, error: null, done: null });
    try {
      await api('DELETE', `/labs/${lab.id}`);
      setConfirmDelete(null);
      setStatus({ busy: false, error: null, done: `Deleted ${lab.name} and its bookings.` });
      labs.reload();
    } catch (error) {
      setStatus({ busy: false, error: error.message, done: null });
    }
  };

  return (
    <div className="stack">
      <h1>Manage labs</h1>
      {status.done && <Success>{status.done}</Success>}
      <section className="card" aria-labelledby="form-title">
        <h2 id="form-title">{editing ? 'Edit lab' : 'Add a lab'}</h2>
        {status.error && <ErrorMessage message={status.error} />}
        <form onSubmit={save}>
          <div className="row">
            <Field id="lab-name" label="Name"><input id="lab-name" value={form.name} onChange={set('name')} required /></Field>
            <Field id="lab-building" label="Building"><input id="lab-building" value={form.building} onChange={set('building')} required /></Field>
            <Field id="lab-room" label="Room"><input id="lab-room" value={form.room} onChange={set('room')} required /></Field>
            <Field id="lab-capacity" label="Seats"><input id="lab-capacity" type="number" min="1" max="500" value={form.capacity} onChange={set('capacity')} required /></Field>
          </div>
          <Field id="lab-description" label="Description (optional)"><textarea id="lab-description" value={form.description} onChange={set('description')} /></Field>
          <Field id="lab-equipment" label="Equipment" hint='One per line, for example "PC x 30".'>
            <textarea id="lab-equipment" value={form.equipment} onChange={set('equipment')} aria-describedby="lab-equipment-hint" />
          </Field>
          <div className="row">
            <button type="submit" className="btn" disabled={status.busy}>{status.busy ? 'Saving…' : editing ? 'Save changes' : 'Add lab'}</button>
            {editing && <button type="button" className="btn btn-secondary" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel editing</button>}
          </div>
        </form>
      </section>
      <section aria-labelledby="all-title">
        <h2 id="all-title">All labs</h2>
        <StateView resource={labs} loadingLabel="Loading labs…" isEmpty={(d) => d.labs.length === 0} empty={<p>No labs yet. Add the first one above.</p>}>
          {(data) => (
            <ul className="list">
              {data.labs.map((lab) => (
                <li key={lab.id} className="card list-item">
                  <div><strong>{lab.name}</strong><div className="muted small">{lab.building}, room {lab.room} · {lab.capacity} seats</div></div>
                  <div className="row">
                    <button type="button" className="btn btn-secondary" onClick={() => edit(lab)} aria-label={`Edit ${lab.name}`}>Edit</button>
                    {confirmDelete === lab.id
                      ? <button type="button" className="btn btn-danger" onClick={() => remove(lab)} disabled={status.busy}>Really delete {lab.name}?</button>
                      : <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(lab.id)} aria-label={`Delete ${lab.name}`}>Delete</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </StateView>
      </section>
    </div>
  );
}
