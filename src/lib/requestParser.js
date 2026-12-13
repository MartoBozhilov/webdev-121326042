// Reads the simple facts out of a free-text booking request, in English or Bulgarian.
// The rule-based fallback uses these, and so does the check on the model's suggestion.
import { addDays } from './time.js';

const WEEKDAYS = [
  ['sunday', 'неделя'], ['monday', 'понеделник'], ['tuesday', 'вторник'], ['wednesday', 'сряда'],
  ['thursday', 'четвъртък'], ['friday', 'петък'], ['saturday', 'събота'],
];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const END = '(?![\\p{L}])';

function seatsIn(text) {
  const counted = new RegExp(`(\\d{1,3})\\s*(?:students|people|persons|seats|places|студента|студенти|души|човека|места)${END}`, 'iu').exec(text);
  return counted ? Number(counted[1]) : null;
}

function dateIn(text, today, todayWeekday) {
  if (new RegExp(`(?:tomorrow|утре)${END}`, 'iu').test(text)) return addDays(today, 1);
  if (new RegExp(`(?:today|днес)${END}`, 'iu').test(text)) return today;
  const todayIndex = SHORT.indexOf(todayWeekday);
  for (let index = 0; index < WEEKDAYS.length; index += 1) {
    const [en, bg] = WEEKDAYS[index];
    if (new RegExp(`(?:${en}|${bg})`, 'iu').test(text)) return addDays(today, (index - todayIndex + 7) % 7);
  }
  return addDays(today, 1);
}

function hourIn(text) {
  const at = /(?:\bat|от|в)\s*(\d{1,2})(?::\d{2})?\s*(?:h|ч|часа)?/iu.exec(text);
  if (at && Number(at[1]) <= 23) return Number(at[1]);
  if (new RegExp(`(?:morning|сутрин)`, 'iu').test(text)) return 9;
  if (new RegExp(`(?:afternoon|следобед)`, 'iu').test(text)) return 13;
  if (new RegExp(`(?:evening|вечер)`, 'iu').test(text)) return 17;
  return null;
}

function hoursIn(text) {
  const match = new RegExp(`(\\d+)\\s*(?:h|hrs?|hours?|час|часа)${END}`, 'iu').exec(text);
  return match && Number(match[1]) >= 1 && Number(match[1]) <= 8 ? Number(match[1]) : 1;
}

/**
 * @param {string} text what the member typed
 * @param {{ equipmentNames: string[], today: string, todayWeekday: string }} context
 */
export function parseRequest(text, { equipmentNames, today, todayWeekday }) {
  const lower = text.toLowerCase();
  return {
    seats: seatsIn(text),
    equipment: equipmentNames.filter((name) => lower.includes(name.toLowerCase())),
    date: dateIn(text, today, todayWeekday),
    hour: hourIn(text),
    durationHours: hoursIn(text),
  };
}
