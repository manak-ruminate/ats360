'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasTable = tables
      .map(t => (typeof t === 'string' ? t : Object.values(t)[0]))
      .includes('system_settings');

    if (!hasTable) {
      await queryInterface.createTable('system_settings', {
        id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
        system_off: { type: Sequelize.TINYINT(1), allowNull: false, defaultValue: 1 },
        updated_by: { type: Sequelize.INTEGER, allowNull: true, defaultValue: null },
        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
        },
      });
    }

    const [existingRows] = await queryInterface.sequelize.query(
      'SELECT id FROM `system_settings` LIMIT 1',
    );
    if (!existingRows.length) {
      await queryInterface.bulkInsert('system_settings', [
        { id: 1, system_off: 1 },
      ]);
    }

    const userTable = await queryInterface.describeTable('users');
    if (userTable.system_off) {
      await queryInterface.removeColumn('users', 'system_off');
    }
  },

  async down(queryInterface, Sequelize) {
    const userTable = await queryInterface.describeTable('users');
    if (!userTable.system_off) {
      await queryInterface.addColumn('users', 'system_off', {
        type: Sequelize.TINYINT(1),
        allowNull: false,
        defaultValue: 1,
        after: 'is_active',
      });
    }
    await queryInterface.dropTable('system_settings');
  },
};
