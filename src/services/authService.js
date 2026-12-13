// Sign-in rules: local passwords, Google sign-in with account linking, and MCP tokens.
// Knows nothing about HTTP or MCP: callers pass plain values in and get plain values out.
import { conflict, forbidden, unauthenticated } from '../errors.js';
import { email as checkEmail, text } from '../lib/validate.js';

const WRONG = 'E-mail or password is incorrect.';
const MCP_TOKEN_DAYS = 90;

export const publicUser = (user) => ({ id: user.id, email: user.email, displayName: user.displayName, role: user.role });

export function makeAuthService({ usersRepo, oauthRepo, sessionsRepo, hasher, randomToken, clock }) {
  return {
    async register(input) {
      const email = checkEmail(input.email);
      const password = text(input.password, 'Password', { min: 8, max: 200 });
      const displayName = text(input.displayName, 'Name', { min: 1, max: 80, optional: true }) || email.split('@')[0];
      if (await usersRepo.findByEmail(email)) throw conflict('An account with this e-mail already exists. Sign in instead.');
      const passwordHash = await hasher.hash(password);
      return publicUser(await usersRepo.create({ email, passwordHash, displayName, role: 'member' }));
    },

    async login(input) {
      const email = typeof input.email === 'string' ? input.email.trim() : '';
      const password = typeof input.password === 'string' ? input.password : '';
      const user = email ? await usersRepo.findByEmail(email) : null;
      // A Google-only account has no password; it gets the same answer as an unknown e-mail.
      if (!user || !user.passwordHash) throw unauthenticated(WRONG);
      if (!(await hasher.compare(password, user.passwordHash))) throw unauthenticated(WRONG);
      return publicUser(user);
    },

    /**
     * One person, one account. Rules, in order:
     * 1. this Google identity is already linked: sign in as its user;
     * 2. Google says the e-mail is verified and a user has it: link the identity to that user;
     * 3. the e-mail exists but Google has not verified it: refuse, because anyone could claim it;
     * 4. otherwise: a new user with no password.
     */
    async signInWithGoogle({ sub, email, emailVerified, name }) {
      const linked = await oauthRepo.find('google', sub);
      if (linked) return publicUser(await usersRepo.findById(linked.userId));
      const address = checkEmail(email);
      const existing = await usersRepo.findByEmail(address);
      if (existing && emailVerified !== true) {
        throw forbidden('Google has not verified this e-mail address. Sign in with your password first.');
      }
      if (existing) {
        await oauthRepo.create({ userId: existing.id, provider: 'google', providerUserId: sub, email: address });
        return publicUser(existing);
      }
      const user = await usersRepo.create({
        email: address, passwordHash: null, displayName: name || address.split('@')[0], role: 'member' });
      await oauthRepo.create({ userId: user.id, provider: 'google', providerUserId: sub, email: address });
      return publicUser(user);
    },

    async getUser(id) {
      const user = await usersRepo.findById(id);
      return user ? publicUser(user) : null;
    },

    /** The MCP server acts as one ordinary user: never an admin. */
    async createMcpToken(actor) {
      if (!actor) throw unauthenticated();
      if (actor.role === 'admin') throw forbidden('MCP tokens are for member accounts. Admins manage labs in the web app.');
      const token = randomToken();
      const expiresAt = new Date(clock().getTime() + MCP_TOKEN_DAYS * 24 * 3600 * 1000);
      await sessionsRepo.create(token, actor.id, expiresAt);
      return { token, expiresAt };
    },

    async userFromSessionToken(token) {
      if (!token) throw unauthenticated('MCP_TOKEN is not set. Create one on the Profile page of the web app.');
      const userId = await sessionsRepo.findUserId(token);
      const user = userId ? await usersRepo.findById(userId) : null;
      if (!user) throw unauthenticated('This MCP token is unknown or has expired. Create a new one on the Profile page.');
      if (user.role === 'admin') throw forbidden('The MCP server never acts as an admin. Use a member account token.');
      return publicUser(user);
    },
  };
}
