// Every call to the back end goes through here, so every failure becomes one readable sentence.
const FALLBACK = {
  400: 'Some of that input is not valid.',
  401: 'Please sign in first.',
  403: 'You are not allowed to do that.',
  404: 'That could not be found.',
  409: 'That clashes with something that already exists.',
  500: 'Something went wrong on our side. Please try again in a minute.',
};

export async function api(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || FALLBACK[response.status] || FALLBACK[500]);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const TIME_ZONE = 'Europe/Sofia';
export const formatTime = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export const formatDate = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
export const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
