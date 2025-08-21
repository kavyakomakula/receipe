const express = require('express');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

const DB_PATH = path.join(__dirname, 'recipes.db');

const app = express();
app.use(cors());
app.use(express.json());

let db;

async function init() {
  db = await open({ filename: DB_PATH, driver: sqlite3.Database });
  await db.exec('PRAGMA foreign_keys = ON;');
  const schemaSql = `
    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cuisine TEXT,
      title TEXT,
      rating REAL,
      prep_time INTEGER,
      cook_time INTEGER,
      total_time INTEGER,
      description TEXT,
      nutrients TEXT,
      serves TEXT,
      numeric_calories REAL
    );
  `;
  await db.exec(schemaSql);
}

function parsePageInt(v, def) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : def;
}

// helper: numeric filter parser ("<=400", ">=4.5", "=30", "400")
function buildNumericFilter(qVal, col, outParams) {
  if (!qVal) return null;
  const m = String(qVal).trim().match(/^(<=|>=|=|<|>)?\s*([0-9]+(?:\.[0-9]+)?)$/);
  if (!m) return null;
  const op = m[1] || '=';
  const num = Number(m[2]);
  if (!Number.isFinite(num)) return null;
  outParams.push(num);
  return `${col} ${op} ?`;
}

// GET /api/recipes — paginated and sorted by rating desc (NULLs last)
app.get('/api/recipes', async (req, res) => {
  try {
    const page = parsePageInt(req.query.page, 1);
    const limit = parsePageInt(req.query.limit, 10);
    const offset = (page - 1) * limit;

    const data = await db.all(
      `SELECT id, title, cuisine, rating, prep_time, cook_time, total_time,
              description, nutrients, serves
         FROM recipes
        ORDER BY (rating IS NULL) ASC, rating DESC
        LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const totalRow = await db.get(`SELECT COUNT(*) as cnt FROM recipes`);
    const total = totalRow?.cnt || 0;

    const mapped = data.map(r => ({
      id: r.id,
      title: r.title,
      cuisine: r.cuisine,
      rating: r.rating,
      prep_time: r.prep_time,
      cook_time: r.cook_time,
      total_time: r.total_time,
      description: r.description,
      nutrients: r.nutrients ? JSON.parse(r.nutrients) : null,
      serves: r.serves,
    }));

    res.json({ page, limit, total, data: mapped });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// GET /api/recipes/search
app.get('/api/recipes/search', async (req, res) => {
  try {
    const { calories, title, cuisine, total_time, rating, page, limit } = req.query;

    const where = [];
    const params = [];

    const nf = [];
    const cals = buildNumericFilter(calories, 'numeric_calories', params);
    if (cals) nf.push(cals);
    const tt = buildNumericFilter(total_time, 'total_time', params);
    if (tt) nf.push(tt);
    const rt = buildNumericFilter(rating, 'rating', params);
    if (rt) nf.push(rt);

    if (nf.length) where.push(nf.join(' AND '));

    if (title) {
      where.push('LOWER(title) LIKE ?');
      params.push(`%${String(title).toLowerCase()}%`);
    }
    if (cuisine) {
      where.push('LOWER(cuisine) = ?');
      params.push(String(cuisine).toLowerCase());
    }

    const pageNum = parsePageInt(page, 1);
    const limitNum = parsePageInt(limit, 50);
    const offset = (pageNum - 1) * limitNum;

    const base = `FROM recipes ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;

    const totalRow = await db.get(`SELECT COUNT(*) as cnt ${base}`, params);
    const total = totalRow?.cnt || 0;

    const rows = await db.all(
      `SELECT id, title, cuisine, rating, prep_time, cook_time, total_time,
              description, nutrients, serves
         ${base}
        ORDER BY (rating IS NULL) ASC, rating DESC
        LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    const data = rows.map(r => ({
      id: r.id,
      title: r.title,
      cuisine: r.cuisine,
      rating: r.rating,
      prep_time: r.prep_time,
      cook_time: r.cook_time,
      total_time: r.total_time,
      description: r.description,
      nutrients: r.nutrients ? JSON.parse(r.nutrients) : null,
      serves: r.serves,
    }));

    res.json({ page: pageNum, limit: limitNum, total, data });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const PORT = process.env.PORT || 3001;
init().then(() => {
  app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
});

module.exports = app;
