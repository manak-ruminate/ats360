'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('users');
    if (!cols.is_active) {
      await queryInterface.addColumn('users', 'is_active', {
        type: Sequelize.TINYINT(1),
        allowNull: false,
        defaultValue: 1,
        after: 'role_id',
      });
    }
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('users');
    if (cols.is_active) {
      await queryInterface.removeColumn('users', 'is_active');
    }
  },
};
