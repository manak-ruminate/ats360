'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('candidate_hirings');
    if (!cols.agency_charge) {
      await queryInterface.addColumn('candidate_hirings', 'agency_charge', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: 0.0,
        after: 'transport_allowance',
      });
    }
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('candidate_hirings');
    if (cols.agency_charge) {
      await queryInterface.removeColumn('candidate_hirings', 'agency_charge');
    }
  },
};
