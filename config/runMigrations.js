const fs = require('fs');
const path = require('path');

/**
 * Run any pending Sequelize migrations in `migrations/` and record them in `SequelizeMeta`.
 */
const runPendingMigrations = async (sequelize, Sequelize) => {
  const queryInterface = sequelize.getQueryInterface();

  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS \`SequelizeMeta\` (
      \`name\` VARCHAR(255) NOT NULL PRIMARY KEY
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [appliedRows] = await sequelize.query('SELECT name FROM `SequelizeMeta`');
  const applied = new Set(appliedRows.map(r => r.name));

  const migrationsDir = path.join(__dirname, '../migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.js'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const migration = require(path.join(migrationsDir, file));
    console.log(`Running pending migration: ${file}`);
    await migration.up(queryInterface, Sequelize);
    await sequelize.query('INSERT INTO `SequelizeMeta` (name) VALUES (?)', {
      replacements: [file],
    });
  }
};

module.exports = { runPendingMigrations };
