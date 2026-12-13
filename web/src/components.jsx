import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data and tracks the four states: loading, error, empty (decided by the caller) and success. */
export function useResource(load, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const counter = useRef(0);
  const reload = useCallback(() => {
    const call = ++counter.current;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    load().then(
      (data) => call === counter.current && setState({ status: 'success', data, error: null }),
      (error) => call === counter.current && setState({ status: 'error', data: null, error: error.message }),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

export function Loading({ label = 'Loading…' }) {
  return <div className="state state-loading" role="status"><span className="spinner" aria-hidden="true" />{label}</div>;
}

export function ErrorMessage({ message, onRetry }) {
  return (
    <div className="state state-error" role="alert">
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ children }) {
  return <div className="state state-empty">{children}</div>;
}

export function Success({ children }) {
  return <div className="state state-success" role="status">{children}</div>;
}

/** Shows exactly one of the four states for a resource. */
export function StateView({ resource, isEmpty, empty, loadingLabel, children }) {
  if (resource.status === 'loading' && !resource.data) return <Loading label={loadingLabel} />;
  if (resource.status === 'error') return <ErrorMessage message={resource.error} onRetry={resource.reload} />;
  if (isEmpty(resource.data)) return <Empty>{empty}</Empty>;
  return children(resource.data);
}

export function Field({ id, label, hint, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="hint" id={`${id}-hint`}>{hint}</span>}
    </div>
  );
}
