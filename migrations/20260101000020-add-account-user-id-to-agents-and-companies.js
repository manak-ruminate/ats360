'use strict';

const TABLES = ['agents', 'companies'];

module.exports = {
  async up(queryInterface, Sequelize) {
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

  async down(queryInterface) {
    for (const table of TABLES) {
      const cols = await queryInterface.describeTable(table);
      if (cols.account_user_id) {
        await queryInterface.removeColumn(table, 'account_user_id');
      }
    }
  },
};
