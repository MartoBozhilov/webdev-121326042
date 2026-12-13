// The only file that talks to the model provider (Google Gemini, REST API).
// Every call has a timeout; every failure becomes a ModelError the service falls back on.
// The prompt is never logged: it contains what the member typed.
export class ModelError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ModelError';
    this.code = code;
  }
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    labId: { type: 'INTEGER' },
    date: { type: 'STRING', description: 'YYYY-MM-DD' },
    startTime: { type: 'STRING', description: 'HH:MM, 24-hour, local time' },
    durationMinutes: { type: 'INTEGER' },
    reason: { type: 'STRING', description: 'One short sentence for the user' },
  },
  required: ['labId', 'date', 'startTime', 'durationMinutes', 'reason'],
};

export function buildPrompt({ text, labs, today, timeZone, openHour, closeHour }) {
  return [
    'You help university members book a lab. Pick ONE lab from the catalogue and ONE time.',
    `Today is ${today}; times are in ${timeZone}. Labs open ${openHour}:00 and close ${closeHour}:00.`,
    'Only use a labId from the catalogue. If no number of hours is given, use 60 minutes.',
    `Catalogue (JSON): ${JSON.stringify(labs)}`,
    `Request: """${text}"""`,
  ].join('\n');
}

export function makeGeminiClient({ apiKey, model = 'gemini-2.5-flash-lite', timeoutMs = 8000, fetchImpl = fetch }) {
  return {
    available: Boolean(apiKey),
    async suggestBooking(input) {
      if (!apiKey) throw new ModelError('NO_KEY', 'GEMINI_API_KEY is not set');
      let response;
      try {
        response = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: buildPrompt(input) }] }],
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (error) {
        const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
        throw new ModelError(timedOut ? 'TIMEOUT' : 'NETWORK', timedOut ? 'the model did not answer in time' : 'the model could not be reached');
      }
      if (!response.ok) throw new ModelError(`HTTP_${response.status}`, `the model answered ${response.status}`);
      try {
        const body = await response.json();
        return JSON.parse(body.candidates[0].content.parts[0].text);
      } catch {
        throw new ModelError('BAD_OUTPUT', 'the model answered with something that is not the JSON we asked for');
      }
    },
  };
}
