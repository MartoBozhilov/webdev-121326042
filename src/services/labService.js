// Lab rules: anyone signed in may read; only an admin may create, change or delete a lab.
import { conflict, forbidden, notFound, unauthenticated, validation } from '../errors.js';
import { id as checkId, integer, text } from '../lib/validate.js';

function assertAdmin(actor) {
  if (!actor) throw unauthenticated();
  if (actor.role !== 'admin') throw forbidden('Only a lab manager can change labs.');
}

function readLab(input) {
  const equipment = input.equipment ?? [];
  if (!Array.isArray(equipment)) throw validation('Equipment must be a list.');
  const names = new Set();
  const items = equipment.map((item) => {
    const name = text(item?.name, 'Equipment name', { max: 60 });
    if (names.has(name.toLowerCase())) throw validation(`"${name}" is listed twice.`);
    names.add(name.toLowerCase());
    return { name, quantity: integer(item.quantity ?? 1, `Quantity of ${name}`, { min: 1, max: 500 }) };
  });
  return {
    name: text(input.name, 'Name', { min: 2, max: 80 }),
    building: text(input.building, 'Building', { max: 80 }),
    room: text(input.room, 'Room', { max: 40 }),
    capacity: integer(input.capacity, 'Capacity', { min: 1, max: 500 }),
    description: text(input.description, 'Description', { max: 500, optional: true }),
    equipment: items,
  };
}

export function makeLabService({ labsRepo }) {
  const service = {
    async list(filters = {}) {
      const equipment = (Array.isArray(filters.equipment) ? filters.equipment : [filters.equipment])
        .filter((e) => typeof e === 'string' && e.trim()).map((e) => e.trim());
      const minCapacity = filters.minCapacity ? integer(filters.minCapacity, 'Minimum seats', { min: 1, max: 500 }) : 0;
      return labsRepo.list({ equipment, minCapacity });
    },

    async get(labId) {
      const lab = await labsRepo.findById(checkId(labId, 'Lab id'));
      if (!lab) throw notFound('This lab does not exist.');
      return lab;
    },

    listEquipment() {
      return labsRepo.listEquipmentNames();
    },

    async create(actor, input) {
      assertAdmin(actor);
      const lab = readLab(input);
      if (await labsRepo.findByName(lab.name)) throw conflict(`A lab called "${lab.name}" already exists.`);
      return labsRepo.create({ ...lab, createdBy: actor.id });
    },

    async update(actor, labId, input) {
      assertAdmin(actor);
      const current = await service.get(labId);
      const lab = readLab(input);
      const sameName = await labsRepo.findByName(lab.name);
      if (sameName && sameName.id !== current.id) throw conflict(`A lab called "${lab.name}" already exists.`);
      return labsRepo.update(current.id, lab);
    },

    async remove(actor, labId) {
      assertAdmin(actor);
      const current = await service.get(labId);
      await labsRepo.remove(current.id);
      return { id: current.id };
    },
  };
  return service;
}
