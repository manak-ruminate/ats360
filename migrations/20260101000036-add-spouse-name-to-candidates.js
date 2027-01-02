'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('candidates');
    if (!table.spouse_name) {
      await queryInterface.addColumn('candidates', 'spouse_name', {
        type: Sequelize.STRING(500),
        allowNull: true,
        after: 'marital_status',
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('candidates');
    if (table.spouse_name) {
      await queryInterface.removeColumn('candidates', 'spouse_name');
    }
  },
};
