// A stand-in for the Gemini client. Tests decide what it answers; it never calls the network.
import { ModelError } from '../../src/model/geminiClient.js';

export function fakeModelClient(behaviour) {
  const calls = [];
  return {
    calls,
    available: true,
    async suggestBooking(input) {
      calls.push(input);
      if (behaviour instanceof Error) throw behaviour;
      return typeof behaviour === 'function' ? behaviour(input) : behaviour;
    },
  };
}

export const noKey = () => new ModelError('NO_KEY', 'GEMINI_API_KEY is not set');
export const timedOut = () => new ModelError('TIMEOUT', 'the model did not answer in time');
export const rateLimited = () => new ModelError('HTTP_429', 'the model answered 429');
