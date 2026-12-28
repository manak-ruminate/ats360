'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('candidates');
    if (!cols.emergency_contacts) {
      await queryInterface.addColumn('candidates', 'emergency_contacts', {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: null,
        after: 'cv_url',
      });
    }
  },

  async down(queryInterface) {
    const cols = await queryInterface.describeTable('candidates');
    if (cols.emergency_contacts) {
      await queryInterface.removeColumn('candidates', 'emergency_contacts');
    }
  },
};
