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

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of ALL_TABLES) {
      const cols = await queryInterface.describeTable(table);

      if (!cols.updated_at) {
        if (cols.update_at) {
          await queryInterface.sequelize.query(
            `ALTER TABLE \`${table}\` CHANGE COLUMN \`update_at\` \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
          );
        } else {
          await queryInterface.addColumn(table, 'updated_at', {
            type: Sequelize.DATE,
            allowNull: false,
            defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
          });
        }
      }

      if (!cols.deleted_at) {
        if (cols.delete_at) {
          await queryInterface.sequelize.query(
            `ALTER TABLE \`${table}\` CHANGE COLUMN \`delete_at\` \`deleted_at\` DATETIME NULL DEFAULT NULL`,
          );
        } else {
          await queryInterface.addColumn(table, 'deleted_at', {
            type: Sequelize.DATE,
            allowNull: true,
            defaultValue: null,
          });
        }
      }
    }
  },

  async down(queryInterface) {
    for (const table of [...ALL_TABLES].reverse()) {
      const cols = await queryInterface.describeTable(table);

      if (cols.deleted_at && !cols.delete_at) {
        await queryInterface.sequelize.query(
          `ALTER TABLE \`${table}\` CHANGE COLUMN \`deleted_at\` \`delete_at\` DATETIME NULL DEFAULT NULL`,
        );
      }

      if (cols.updated_at && !cols.update_at) {
        await queryInterface.sequelize.query(
          `ALTER TABLE \`${table}\` CHANGE COLUMN \`updated_at\` \`update_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`,
        );
      }
    }
  },
};
