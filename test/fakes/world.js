// A small, fixed world for tests: a frozen clock, two labs, an admin and two members,
// and every service built over in-memory repositories.
import { makeAssistantService } from '../../src/services/assistantService.js';
import { makeAuthService } from '../../src/services/authService.js';
import { makeBookingService } from '../../src/services/bookingService.js';
import { makeLabService } from '../../src/services/labService.js';
import { fakeModelClient, noKey } from './fakeModelClient.js';
import { memoryRepos } from './memoryRepos.js';

// Monday 14 Dec 2026, 09:00 in Sofia (07:00 UTC).
export const NOW = new Date('2026-12-14T07:00:00Z');
export const HOURS = { timeZone: 'Europe/Sofia', openHour: 8, closeHour: 20 };
/** An instant given as Sofia wall-clock time in winter (UTC+2). */
export const sofia = (date, time) => new Date(`${date}T${time}:00+02:00`);

export const fakeHasher = {
  hash: async (password) => `hashed:${password}`,
  compare: async (password, hash) => hash === `hashed:${password}`,
};

export async function makeWorld({ model = noKey(), now = () => NOW } = {}) {
  const repos = memoryRepos();
  let tokens = 0;
  const bookingService = makeBookingService({ bookingsRepo: repos.bookingsRepo, labsRepo: repos.labsRepo, now, ...HOURS });
  const modelClient = fakeModelClient(model);
  const services = {
    authService: makeAuthService({ ...repos, hasher: fakeHasher, randomToken: () => `token-${++tokens}`, clock: now }),
    labService: makeLabService({ labsRepo: repos.labsRepo }),
    bookingService,
    assistantService: makeAssistantService({ modelClient, labsRepo: repos.labsRepo, bookingService, now, ...HOURS }),
  };
  const admin = await repos.usersRepo.create({ email: 'admin@example.com', passwordHash: 'hashed:admin-pass', displayName: 'Admin', role: 'admin' });
  const maria = await repos.usersRepo.create({ email: 'maria@example.com', passwordHash: 'hashed:maria-pass', displayName: 'Maria', role: 'member' });
  const georgi = await repos.usersRepo.create({ email: 'georgi@example.com', passwordHash: 'hashed:georgi-pass', displayName: 'Georgi', role: 'member' });
  const big = await repos.labsRepo.create({ name: 'Computer Lab 1', building: 'Block 1', room: '1210', capacity: 30, description: '',
    equipment: [{ name: 'PC', quantity: 30 }, { name: 'MATLAB', quantity: 30 }], createdBy: admin.id });
  const small = await repos.labsRepo.create({ name: 'Maker Space', building: 'Block 12', room: '12-03', capacity: 12, description: '',
    equipment: [{ name: '3D printer', quantity: 3 }], createdBy: admin.id });
  const publicOf = (u) => ({ id: u.id, email: u.email, displayName: u.displayName, role: u.role });
  return { ...repos, services, modelClient, admin: publicOf(admin), maria: publicOf(maria), georgi: publicOf(georgi), big, small };
}
