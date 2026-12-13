// The booking assistant's route: no model code here, only the service call.
import { Router } from 'express';
import { requireActor } from './http.js';

export function assistantRoutes({ assistantService }) {
  const router = Router();
  router.post('/suggest', requireActor, async (req, res) => {
    res.json({ suggestion: await assistantService.suggest(req.actor, req.body ?? {}) });
  });
  return router;
}
