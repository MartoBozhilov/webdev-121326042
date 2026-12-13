// Builds the services once, with real repositories. The HTTP app and the MCP server
// both get their services from here, so both go through exactly the same rules.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { makeBookingsRepo } from './data/bookingsRepo.js';
import { makeLabsRepo } from './data/labsRepo.js';
import { makeOauthRepo, makeSessionsRepo, makeUsersRepo } from './data/usersRepo.js';
import { makeGeminiClient } from './model/geminiClient.js';
import { makeAssistantService } from './services/assistantService.js';
import { makeAuthService } from './services/authService.js';
import { makeBookingService } from './services/bookingService.js';
import { makeLabService } from './services/labService.js';

export const bcryptHasher = { hash: (password) => bcrypt.hash(password, 12), compare: (password, hash) => bcrypt.compare(password, hash) };

export function buildServices({ pool, config, modelClient }) {
  const usersRepo = makeUsersRepo(pool);
  const labsRepo = makeLabsRepo(pool);
  const bookingsRepo = makeBookingsRepo(pool);
  const now = () => new Date();
  const hours = { now, timeZone: config.timeZone, openHour: config.openHour, closeHour: config.closeHour };
  const bookingService = makeBookingService({ bookingsRepo, labsRepo, ...hours });
  return {
    authService: makeAuthService({
      usersRepo, oauthRepo: makeOauthRepo(pool), sessionsRepo: makeSessionsRepo(pool),
      hasher: bcryptHasher, randomToken: () => randomBytes(32).toString('hex'), clock: now,
    }),
    labService: makeLabService({ labsRepo }),
    bookingService,
    assistantService: makeAssistantService({
      labsRepo, bookingService, ...hours,
      modelClient: modelClient ?? makeGeminiClient({ apiKey: config.modelApiKey, model: config.modelName, timeoutMs: config.modelTimeoutMs }),
    }),
  };
}
