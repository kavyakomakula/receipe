// loader.js — run once to populate DB from JSON
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

const DB_PATH = path.join(__dirname, 'recipes.db');
const JSON_PATH = path.join(__dirname, 'recipes.sample.json');

function toNumberOrNull(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') {
    if (Number.isFinite(v)) return v;
    return null;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (!trimmed || trimmed.toLowerCase() === 'nan') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseCalories(nutrients) {
  try {
    if (!nutrients) return null;
    const c = nutrients.calories || nutrients.Calories;
    if (!c) return null;
    const match = String(c).match(/([0-9]+(?:\.[0-9]+)?)/);
    return match ? Number(match[1]) : null;
  } catch (_) {
    return null;
  }
}

(async () => {
  const db = await open({ filename: DB_PATH, driver: sqlite3.Database });

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await db.exec(schemaSql);

  const raw = fs.readFileSync(JSON_PATH, 'utf8');
  const json = JSON.parse(raw);

  const items = Array.isArray(json) ? json : (json.recipes || json.data || []);

  const insert = await db.prepare(`
    INSERT INTO recipes (
      cuisine, title, rating, prep_time, cook_time, total_time,
      description, nutrients, serves, numeric_calories
    ) VALUES (?,?,?,?,?,?,?,?,?,?)
  `);

  await db.exec('BEGIN');
  try {
    for (const r of items) {
      const cuisine = r.cuisine ?? null;
      const title = r.title ?? null;
      const rating = toNumberOrNull(r.rating);
      const prep_time = toNumberOrNull(r.prep_time);
      const cook_time = toNumberOrNull(r.cook_time);
      const total_time = toNumberOrNull(r.total_time);
      const description = r.description ?? null;
      const nutrients = r.nutrients ? JSON.stringify(r.nutrients) : null;
      const serves = r.serves ?? null;
      const numeric_calories = parseCalories(r.nutrients || {});

      await insert.run(
        cuisine, title, rating, prep_time, cook_time, total_time,
        description, nutrients, serves, numeric_calories
      );
    }
    await db.exec('COMMIT');
    console.log(`Inserted ${items.length} recipes.`);
  } catch (e) {
    await db.exec('ROLLBACK');
    console.error('Failed to load data:', e);
  } finally {
    await insert.finalize();
    await db.close();
  }
})();
