import { Router } from 'express';
import { requireActor } from './http.js';

export function labRoutes({ labService, bookingService }) {
  const router = Router();
  router.use(requireActor);

  router.get('/', async (req, res) => {
    res.json({ labs: await labService.list({ equipment: req.query.equipment, minCapacity: req.query.minCapacity }) });
  });
  router.get('/equipment', async (req, res) => {
    res.json({ equipment: await labService.listEquipment() });
  });
  router.get('/:id', async (req, res) => {
    res.json({ lab: await labService.get(req.params.id) });
  });
  router.get('/:id/slots', async (req, res) => {
    res.json(await bookingService.freeSlots(req.params.id, req.query.date));
  });
  router.post('/', async (req, res) => {
    res.status(201).json({ lab: await labService.create(req.actor, req.body ?? {}) });
  });
  router.put('/:id', async (req, res) => {
    res.json({ lab: await labService.update(req.actor, req.params.id, req.body ?? {}) });
  });
  router.delete('/:id', async (req, res) => {
    await labService.remove(req.actor, req.params.id);
    res.status(204).end();
  });
  return router;
}
