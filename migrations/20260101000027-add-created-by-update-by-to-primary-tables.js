'use strict';

const PRIMARY_TABLES = [
  'users',
  'agents',
  'companies',
  'candidates',
  'candidate_documents',
  'candidate_education',
  'candidate_experiences',
  'candidate_id_documents',
  'interviews',
  'interview_slots',
  'candidate_interview_attempts',
  'candidate_hirings',
  'master_options',
  'permissions',
  'devices',
  'log_info',
];

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of PRIMARY_TABLES) {
      const cols = await queryInterface.describeTable(table);

      if (!cols.created_by) {
        await queryInterface.addColumn(table, 'created_by', {
          type: Sequelize.INTEGER,
          allowNull: true,
          defaultValue: null,
        });
      }

      if (!cols.update_by) {
        await queryInterface.addColumn(table, 'update_by', {
          type: Sequelize.INTEGER,
          allowNull: true,
          defaultValue: null,
        });
      }
    }
  },

  async down(queryInterface) {
    for (const table of [...PRIMARY_TABLES].reverse()) {
      const cols = await queryInterface.describeTable(table);

      if (cols.update_by) {
        await queryInterface.removeColumn(table, 'update_by');
      }
      if (cols.created_by) {
        await queryInterface.removeColumn(table, 'created_by');
      }
    }
  },
};
