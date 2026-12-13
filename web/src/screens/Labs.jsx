import { useState } from 'react';
import { api } from '../api.js';
import { Field, StateView, useResource } from '../components.jsx';
import { Link } from '../router.jsx';
import { Assistant } from './Assistant.jsx';

export function Labs() {
  const [filters, setFilters] = useState({ minCapacity: '', equipment: '' });
  const equipment = useResource(() => api('GET', '/labs/equipment'), []);
  const labs = useResource(() => {
    const query = new URLSearchParams();
    if (filters.minCapacity) query.set('minCapacity', filters.minCapacity);
    if (filters.equipment) query.set('equipment', filters.equipment);
    return api('GET', `/labs?${query}`);
  }, [filters.minCapacity, filters.equipment]);

  return (
    <div className="stack">
      <h1>Labs</h1>
      <Assistant />
      <section aria-labelledby="browse-title">
        <h2 id="browse-title">Browse labs</h2>
        <form className="row" onSubmit={(e) => e.preventDefault()} aria-label="Filter labs">
          <Field id="min-seats" label="Minimum seats">
            <input id="min-seats" type="number" min="1" max="500" inputMode="numeric" value={filters.minCapacity}
              onChange={(e) => setFilters({ ...filters, minCapacity: e.target.value })} />
          </Field>
          <Field id="equipment" label="Equipment">
            <select id="equipment" value={filters.equipment} onChange={(e) => setFilters({ ...filters, equipment: e.target.value })}>
              <option value="">Any equipment</option>
              {(equipment.data?.equipment ?? []).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
        </form>
        <div aria-live="polite" aria-busy={labs.status === 'loading'}>
          <StateView
            resource={labs}
            loadingLabel="Loading labs…"
            isEmpty={(data) => data.labs.length === 0}
            empty={<p>No lab matches these filters. Try fewer seats or another piece of equipment.</p>}>
            {(data) => (
              <ul className="grid" style={{ listStyle: 'none', padding: 0, marginTop: 'var(--space-4)' }}>
                {data.labs.map((lab) => (
                  <li key={lab.id} className="card">
                    <h3 style={{ margin: 0 }}><Link to={`/labs/${lab.id}`}>{lab.name}</Link></h3>
                    <p className="muted small">{lab.building}, room {lab.room} · {lab.capacity} seats</p>
                    <ul className="chips" aria-label="Equipment">
                      {lab.equipment.map((e) => <li key={e.name} className="chip">{e.name} × {e.quantity}</li>)}
                    </ul>
                    <Link className="btn btn-secondary" to={`/labs/${lab.id}`}>See free slots</Link>
                  </li>
                ))}
              </ul>
            )}
          </StateView>
        </div>
      </section>
    </div>
  );
}
