// Sign-in routes. The rules (hashing, linking) are in authService; this file only does HTTP.
import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { requireActor } from './http.js';

function startSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = user.id;
      return req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

export function authRoutes({ authService, google }) {
  const router = Router();

  router.get('/me', (req, res) => res.json({ user: req.actor, googleEnabled: google.enabled }));

  router.post('/register', async (req, res) => {
    const user = await authService.register(req.body ?? {});
    await startSession(req, user);
    res.status(201).json({ user });
  });

  router.post('/login', async (req, res) => {
    const user = await authService.login(req.body ?? {});
    await startSession(req, user);
    res.json({ user });
  });

  router.post('/logout', (req, res) => {
    req.session.destroy(() => {
      res.clearCookie('sid');
      res.status(204).end();
    });
  });

  router.post('/mcp-token', requireActor, async (req, res) => {
    res.status(201).json(await authService.createMcpToken(req.actor));
  });

  router.get('/google', (req, res) => {
    if (!google.enabled) return res.redirect('/signin?error=google_unavailable');
    req.session.oauthState = randomBytes(24).toString('hex');
    return req.session.save(() => res.redirect(google.authUrl(req.session.oauthState)));
  });

  router.get('/google/callback', async (req, res) => {
    const expected = req.session.oauthState;
    delete req.session.oauthState;
    if (!google.enabled || !expected || req.query.state !== expected || !req.query.code) {
      return res.redirect('/signin?error=google_failed');
    }
    try {
      const identity = await google.exchange(String(req.query.code));
      const user = await authService.signInWithGoogle(identity);
      await startSession(req, user);
      return res.redirect('/');
    } catch (error) {
      return res.redirect(`/signin?error=${error.code === 'FORBIDDEN' ? 'google_unverified' : 'google_failed'}`);
    }
  });

  return router;
}
