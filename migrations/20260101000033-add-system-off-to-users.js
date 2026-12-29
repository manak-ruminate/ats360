'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('users');
    if (!table.system_off) {
      await queryInterface.addColumn('users', 'system_off', {
        type: Sequelize.TINYINT(1),
        allowNull: false,
        defaultValue: 1,
        after: 'is_active',
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('users');
    if (table.system_off) {
      await queryInterface.removeColumn('users', 'system_off');
    }
  },
};
