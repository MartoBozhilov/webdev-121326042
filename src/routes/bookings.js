import { Router } from 'express';
import { requireActor } from './http.js';

export function bookingRoutes({ bookingService }) {
  const router = Router();
  router.use(requireActor);

  router.get('/mine', async (req, res) => {
    res.json({ bookings: await bookingService.listMine(req.actor) });
  });
  router.post('/', async (req, res) => {
    res.status(201).json({ booking: await bookingService.create(req.actor, req.body ?? {}) });
  });
  router.delete('/:id', async (req, res) => {
    res.json({ booking: await bookingService.cancel(req.actor, req.params.id) });
  });
  return router;
}
