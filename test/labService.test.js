import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeWorld } from './fakes/world.js';

const LAB = { name: 'Physics Lab', building: 'Block 3', room: '301', capacity: '20', equipment: [{ name: 'Laser' }] };

test('AC-8 a member who tries to create a lab is refused, and no lab is added', async () => {
  const w = await makeWorld();
  const before = w.db.labs.length;
  await assert.rejects(w.services.labService.create(w.maria, LAB), { code: 'FORBIDDEN', message: 'Only a lab manager can change labs.' });
  await assert.rejects(w.services.labService.create(null, LAB), { code: 'UNAUTHENTICATED' });
  assert.equal(w.db.labs.length, before);
});

test('an admin creates a lab; the quantity defaults to 1 and text is trimmed', async () => {
  const w = await makeWorld();
  const lab = await w.services.labService.create(w.admin, { ...LAB, name: '  Physics Lab ' });
  assert.equal(lab.name, 'Physics Lab');
  assert.equal(lab.capacity, 20);
  assert.equal(lab.description, '');
  assert.deepEqual(lab.equipment, [{ name: 'Laser', quantity: 1 }]);
  assert.equal(lab.createdBy, w.admin.id);
});

test('creating a lab refuses a duplicate name and bad equipment', async () => {
  const w = await makeWorld();
  const labs = w.services.labService;
  await assert.rejects(labs.create(w.admin, { ...LAB, name: 'computer lab 1' }), { code: 'CONFLICT' });
  await assert.rejects(labs.create(w.admin, { ...LAB, equipment: 'PC' }), { message: 'Equipment must be a list.' });
  await assert.rejects(labs.create(w.admin, { ...LAB, equipment: [{ name: 'PC' }, { name: 'pc' }] }), { message: '"pc" is listed twice.' });
  await assert.rejects(labs.create(w.admin, { ...LAB, capacity: 0 }), { message: 'Capacity must be between 1 and 500.' });
  await assert.rejects(labs.create(w.admin, { ...LAB, capacity: 'many' }), { message: 'Capacity must be a whole number.' });
  await assert.rejects(labs.create(w.admin, { ...LAB, name: 42 }), { message: 'Name must be text.' });
  await assert.rejects(labs.create(w.admin, { ...LAB, room: 'x'.repeat(41) }), { message: 'Room must be at most 40 characters long.' });
  const noEquipment = await labs.create(w.admin, { name: 'Empty', building: 'B', room: '1', capacity: 5 });
  assert.deepEqual(noEquipment.equipment, []);
});

test('list filters by equipment and seats', async () => {
  const w = await makeWorld();
  const labs = w.services.labService;
  assert.equal((await labs.list()).length, 2);
  assert.deepEqual((await labs.list({ equipment: 'MATLAB' })).map((l) => l.name), ['Computer Lab 1']);
  assert.deepEqual((await labs.list({ equipment: ['3d printer', ' '] })).map((l) => l.name), ['Maker Space']);
  assert.deepEqual((await labs.list({ minCapacity: '20' })).map((l) => l.name), ['Computer Lab 1']);
  await assert.rejects(labs.list({ minCapacity: '-3' }), { code: 'VALIDATION' });
  assert.deepEqual(await labs.listEquipment(), ['3D printer', 'MATLAB', 'PC']);
});

test('get returns a lab, or a readable not-found', async () => {
  const w = await makeWorld();
  assert.equal((await w.services.labService.get(String(w.big.id))).name, 'Computer Lab 1');
  await assert.rejects(w.services.labService.get(999), { code: 'NOT_FOUND', message: 'This lab does not exist.' });
  await assert.rejects(w.services.labService.get('abc'), { code: 'VALIDATION' });
});

test('only an admin changes or deletes a lab, and a rename cannot take another lab\'s name', async () => {
  const w = await makeWorld();
  const labs = w.services.labService;
  await assert.rejects(labs.update(w.maria, w.big.id, LAB), { code: 'FORBIDDEN' });
  await assert.rejects(labs.remove(w.maria, w.big.id), { code: 'FORBIDDEN' });
  await assert.rejects(labs.update(w.admin, w.big.id, { ...LAB, name: 'Maker Space' }), { code: 'CONFLICT' });
  const same = await labs.update(w.admin, w.big.id, { ...LAB, name: 'Computer Lab 1', capacity: 32 });
  assert.equal(same.capacity, 32);
  const renamed = await labs.update(w.admin, w.big.id, LAB);
  assert.equal(renamed.name, 'Physics Lab');
  assert.deepEqual(await labs.remove(w.admin, w.small.id), { id: w.small.id });
  await assert.rejects(labs.remove(w.admin, w.small.id), { code: 'NOT_FOUND' });
});
