'use strict';

const ALL_TABLES = [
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
];

const TABLES_WITH_UPDATED_AT = new Set([
  'candidates',
  'candidate_documents',
  'candidate_interview_attempts',
]);

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of ALL_TABLES) {
      const cols = await queryInterface.describeTable(table);

      if (!cols.update_at) {
        if (cols.updated_at) {
          await queryInterface.sequelize.query(
            `ALTER TABLE \`${table}\` CHANGE COLUMN \`updated_at\` \`update_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
          );
        } else {
          await queryInterface.addColumn(table, 'update_at', {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
          });
        }
      }

      if (!cols.delete_at) {
        await queryInterface.addColumn(table, 'delete_at', {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: null,
        });
      }
    }
  },

  async down(queryInterface) {
    for (const table of [...ALL_TABLES].reverse()) {
      const cols = await queryInterface.describeTable(table);

      if (cols.delete_at) {
        await queryInterface.removeColumn(table, 'delete_at');
      }

      if (cols.update_at) {
        if (TABLES_WITH_UPDATED_AT.has(table) && !cols.updated_at) {
          await queryInterface.sequelize.query(
            `ALTER TABLE \`${table}\` CHANGE COLUMN \`update_at\` \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
          );
        } else if (!TABLES_WITH_UPDATED_AT.has(table)) {
          await queryInterface.removeColumn(table, 'update_at');
        }
      }
    }
  },
};
