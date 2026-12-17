'use strict';

const TABLES = ['agents', 'companies'];

module.exports = {
  async up(queryInterface) {
    for (const table of TABLES) {
      const cols = await queryInterface.describeTable(table);
      if (!cols.account_user_id) continue;

      await queryInterface.sequelize.query(
        `UPDATE \`${table}\` SET user_id = account_user_id WHERE account_user_id IS NOT NULL`,
      );

      const [fks] = await queryInterface.sequelize.query(
        `SELECT CONSTRAINT_NAME AS name
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table
           AND COLUMN_NAME = 'account_user_id'
           AND REFERENCED_TABLE_NAME IS NOT NULL`,
        { replacements: { table } },
      );

      for (const fk of fks) {
        await queryInterface.removeConstraint(table, fk.name);
      }

      const indexes = await queryInterface.showIndex(table);
      for (const idx of indexes) {
        if (idx.fields.some(f => f.attribute === 'account_user_id')) {
          await queryInterface.removeIndex(table, idx.name);
        }
      }

      await queryInterface.removeColumn(table, 'account_user_id');
    }
  },

  async down(queryInterface, Sequelize) {
    for (const table of TABLES) {
      const cols = await queryInterface.describeTable(table);
      if (!cols.account_user_id) {
        await queryInterface.addColumn(table, 'account_user_id', {
          type: Sequelize.INTEGER,
          allowNull: true,
          after: 'user_id',
          references: { model: 'users', key: 'id' },
          onDelete: 'SET NULL',
        });
      }
    }
  },
};
