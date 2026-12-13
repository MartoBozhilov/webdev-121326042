// The booking assistant. The model only suggests; this service decides whether the
// suggestion is real (the lab exists, fits and is free) before anyone sees it, and falls
// back to simple rules when the model is missing, slow, rate-limited or wrong.
// What leaves the app: the member's request text and the lab catalogue. Never who they are.
import { unauthenticated } from '../errors.js';
import { parseRequest } from '../lib/requestParser.js';
import { addDays, isIsoDate, localParts, zonedInstant } from '../lib/time.js';
import { text } from '../lib/validate.js';

const NOTICE = {
  not_configured: 'The AI assistant is not set up here, so this suggestion comes from simple rules.',
  unavailable: 'The AI assistant did not answer, so this suggestion comes from simple rules.',
  invalid: 'The AI suggestion did not match a real free slot, so this one comes from simple rules.',
};

const hasEquipment = (lab, name) => lab.equipment.some((e) => e.name.toLowerCase() === name.toLowerCase());
const fits = (lab, wanted) => lab.capacity >= (wanted.seats ?? 1) && wanted.equipment.every((name) => hasEquipment(lab, name));
const summary = (lab) => ({ id: lab.id, name: lab.name, capacity: lab.capacity });

export function makeAssistantService({ modelClient, labsRepo, bookingService, now, timeZone, openHour, closeHour }) {
  async function checkSuggestion(raw, labs, wanted) {
    if (!raw || typeof raw !== 'object') return null;
    const lab = labs.find((l) => l.id === raw.labId);
    const time = /^(\d{2}):(\d{2})$/.exec(raw.startTime);
    const minutes = raw.durationMinutes;
    if (!lab || !isIsoDate(raw.date) || !time || !Number.isInteger(minutes) || minutes < 30 || minutes > 480) return null;
    if (!fits(lab, wanted)) return null;
    const startsAt = zonedInstant(raw.date, Number(time[1]), Number(time[2]), timeZone);
    const endsAt = new Date(startsAt.getTime() + minutes * 60000);
    if (!(await bookingService.isFree(lab.id, startsAt, endsAt))) return null;
    const reason = typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 300) : '';
    return { lab: summary(lab), startsAt, endsAt, reason: reason || 'Matches your request.' };
  }

  async function ruleBased(labs, wanted) {
    const candidates = labs.filter((lab) => fits(lab, wanted)).sort((a, b) => a.capacity - b.capacity);
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDays(wanted.date, offset);
      const firstHour = offset === 0 ? Math.max(wanted.hour ?? openHour, openHour) : openHour;
      for (const lab of candidates) {
        for (let hour = firstHour; hour + wanted.durationHours <= closeHour; hour += 1) {
          const startsAt = zonedInstant(date, hour, 0, timeZone);
          const endsAt = new Date(startsAt.getTime() + wanted.durationHours * 3600 * 1000);
          if (await bookingService.isFree(lab.id, startsAt, endsAt)) {
            const extras = wanted.equipment.length ? ` and has ${wanted.equipment.join(', ')}` : '';
            return { lab: summary(lab), startsAt, endsAt, reason: `${lab.name} seats ${lab.capacity}${extras}.` };
          }
        }
      }
    }
    return null;
  }

  return {
    async suggest(actor, input) {
      if (!actor) throw unauthenticated();
      const request = text(input?.text, 'Your request', { min: 3, max: 500 });
      const labs = await labsRepo.list({});
      if (labs.length === 0) return { source: 'none', message: 'There are no labs to suggest yet.' };
      const today = localParts(now(), timeZone);
      const equipmentNames = [...new Set(labs.flatMap((lab) => lab.equipment.map((e) => e.name)))];
      const wanted = parseRequest(request, { equipmentNames, today: today.date, todayWeekday: today.weekday });

      let failure;
      try {
        const raw = await modelClient.suggestBooking({
          text: request,
          labs: labs.map((lab) => ({ ...summary(lab), equipment: lab.equipment.map((e) => e.name) })),
          today: today.date, timeZone, openHour, closeHour,
        });
        const checked = await checkSuggestion(raw, labs, wanted);
        if (checked) return { source: 'model', ...checked };
        failure = 'invalid';
      } catch (error) {
        failure = error.code === 'NO_KEY' ? 'not_configured' : 'unavailable';
      }

      const fallback = await ruleBased(labs, wanted);
      if (!fallback) {
        return { source: 'none', notice: NOTICE[failure], message: 'No lab matches all of that in the next 7 days. Try fewer requirements.' };
      }
      return { source: 'rules', notice: NOTICE[failure], ...fallback };
    },
  };
}
