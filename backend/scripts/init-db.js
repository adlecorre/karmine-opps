// Crée les tables à partir de db/schema.sql (sans psql, via le driver pg).
const fs = require('node:fs');
const path = require('node:path');
const pool = require('./db');

(async () => {
  const schema = fs.readFileSync(
    path.join(__dirname, '..', 'db', 'schema.sql'),
    'utf8',
  );
  try {
    await pool.query(schema);
    console.log('✅ Schéma appliqué');
  } catch (error) {
    console.error('❌ Échec de l’application du schéma :', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
