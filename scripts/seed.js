// Demo data: an admin, two members, three labs. Safe to run twice.
// Passwords come from SEED_PASSWORD so none is committed; the default is for local use only.
import { pathToFileURL } from 'node:url';
import { bcryptHasher } from '../src/container.js';
import { closePool, getPool } from '../src/data/db.js';
import { makeLabsRepo } from '../src/data/labsRepo.js';
import { makeUsersRepo } from '../src/data/usersRepo.js';

const LABS = [
  { name: 'Computer Lab 1', building: 'Block 1', room: '1210', capacity: 30, description: 'General-purpose PCs with a projector.',
    equipment: [{ name: 'PC', quantity: 30 }, { name: 'Projector', quantity: 1 }, { name: 'MATLAB', quantity: 30 }] },
  { name: 'Electronics Lab', building: 'Block 2', room: '2104', capacity: 16, description: 'Benches for circuits and measurements.',
    equipment: [{ name: 'Oscilloscope', quantity: 8 }, { name: 'Soldering station', quantity: 8 }, { name: 'PC', quantity: 8 }] },
  { name: 'Maker Space', building: 'Block 12', room: '12-03', capacity: 12, description: 'Prototyping room.',
    equipment: [{ name: '3D printer', quantity: 3 }, { name: 'Laser cutter', quantity: 1 }] },
];

export async function seed(pool = getPool(), password = process.env.SEED_PASSWORD || 'change-me-locally') {
  const users = makeUsersRepo(pool);
  const labs = makeLabsRepo(pool);
  const hash = await bcryptHasher.hash(password);
  const people = [
    { email: 'admin@example.com', displayName: 'Lab manager', role: 'admin' },
    { email: 'maria@example.com', displayName: 'Maria', role: 'member' },
    { email: 'georgi@example.com', displayName: 'Georgi', role: 'member' },
  ];
  let admin;
  for (const person of people) {
    const user = (await users.findByEmail(person.email)) ?? (await users.create({ ...person, passwordHash: hash }));
    if (person.role === 'admin') admin = user;
  }
  for (const lab of LABS) {
    if (!(await labs.findByName(lab.name))) await labs.create({ ...lab, createdBy: admin.id });
  }
  console.log(`Seeded ${people.length} users and ${LABS.length} labs.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed().then(closePool).catch((error) => { console.error(error.message); process.exit(1); });
}
