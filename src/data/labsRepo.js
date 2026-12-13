// labs, equipment and the lab_equipment link table.
const LAB_SELECT = `
  SELECT l.*, COALESCE(
    json_agg(json_build_object('name', e.name, 'quantity', le.quantity) ORDER BY e.name)
      FILTER (WHERE e.id IS NOT NULL), '[]') AS equipment
  FROM labs l
  LEFT JOIN lab_equipment le ON le.lab_id = l.id
  LEFT JOIN equipment e ON e.id = le.equipment_id`;

const toLab = (row) => row && ({
  id: row.id, name: row.name, building: row.building, room: row.room, capacity: row.capacity,
  description: row.description, equipment: row.equipment, createdBy: row.created_by,
});

async function setEquipment(client, labId, equipment) {
  await client.query('DELETE FROM lab_equipment WHERE lab_id = $1', [labId]);
  for (const item of equipment) {
    const { rows } = await client.query(
      'INSERT INTO equipment (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id', [item.name]);
    await client.query('INSERT INTO lab_equipment (lab_id, equipment_id, quantity) VALUES ($1, $2, $3)', [labId, rows[0].id, item.quantity]);
  }
}

async function inTransaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export function makeLabsRepo(pool) {
  const repo = {
    async list({ equipment = [], minCapacity = 0 } = {}) {
      const { rows } = await pool.query(
        `${LAB_SELECT}
         WHERE l.capacity >= $1
           AND NOT EXISTS (
             SELECT 1 FROM unnest($2::text[]) AS wanted(name)
             WHERE NOT EXISTS (
               SELECT 1 FROM lab_equipment le2 JOIN equipment e2 ON e2.id = le2.equipment_id
               WHERE le2.lab_id = l.id AND lower(e2.name) = lower(wanted.name)))
         GROUP BY l.id ORDER BY l.name`,
        [minCapacity, equipment]);
      return rows.map(toLab);
    },
    async findById(id) {
      const { rows } = await pool.query(`${LAB_SELECT} WHERE l.id = $1 GROUP BY l.id`, [id]);
      return toLab(rows[0]) ?? null;
    },
    async findByName(name) {
      const { rows } = await pool.query('SELECT id FROM labs WHERE lower(name) = lower($1)', [name]);
      return rows[0] ? { id: rows[0].id } : null;
    },
    async listEquipmentNames() {
      const { rows } = await pool.query('SELECT name FROM equipment ORDER BY name');
      return rows.map((r) => r.name);
    },
    async create({ name, building, room, capacity, description, equipment, createdBy }) {
      const id = await inTransaction(pool, async (client) => {
        const { rows } = await client.query(
          'INSERT INTO labs (name, building, room, capacity, description, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
          [name, building, room, capacity, description, createdBy]);
        await setEquipment(client, rows[0].id, equipment);
        return rows[0].id;
      });
      return repo.findById(id);
    },
    async update(id, { name, building, room, capacity, description, equipment }) {
      await inTransaction(pool, async (client) => {
        await client.query(
          'UPDATE labs SET name = $2, building = $3, room = $4, capacity = $5, description = $6 WHERE id = $1',
          [id, name, building, room, capacity, description]);
        await setEquipment(client, id, equipment);
      });
      return repo.findById(id);
    },
    async remove(id) {
      await pool.query('DELETE FROM labs WHERE id = $1', [id]);
    },
  };
  return repo;
}
