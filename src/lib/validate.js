// Small input checks shared by the services. Each throws a readable VALIDATION error.
import { validation } from '../errors.js';

export function text(value, label, { min = 1, max = 200, optional = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (optional) return '';
    throw validation(`${label} is required.`);
  }
  if (typeof value !== 'string') throw validation(`${label} must be text.`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw validation(`${label} must be at least ${min} characters long.`);
  if (trimmed.length > max) throw validation(`${label} must be at most ${max} characters long.`);
  return trimmed;
}

export function integer(value, label, { min = 1, max = 1_000_000 } = {}) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(number)) throw validation(`${label} must be a whole number.`);
  if (number < min || number > max) throw validation(`${label} must be between ${min} and ${max}.`);
  return number;
}

export function id(value, label = 'Id') {
  return integer(value, label, { min: 1, max: 2_147_483_647 });
}

export function email(value) {
  const trimmed = text(value, 'E-mail', { min: 3, max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) throw validation('Enter a valid e-mail address, like name@tu-sofia.bg.');
  return trimmed;
}
