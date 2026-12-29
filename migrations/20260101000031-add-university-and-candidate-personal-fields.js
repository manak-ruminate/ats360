'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const eduTable = await queryInterface.describeTable('candidate_education');
    if (!eduTable.university) {
      await queryInterface.addColumn('candidate_education', 'university', {
        type: Sequelize.STRING(500),
        allowNull: true,
        after: 'board_university',
      });
    }
    if (!eduTable.year_of_passing) {
      await queryInterface.addColumn('candidate_education', 'year_of_passing', {
        type: Sequelize.INTEGER,
        allowNull: true,
        after: 'university',
      });
    }

    const candTable = await queryInterface.describeTable('candidates');
    if (!candTable.marital_status) {
      await queryInterface.addColumn('candidates', 'marital_status', {
        type: Sequelize.STRING(500),
        allowNull: true,
        after: 'gender',
      });
    }
    if (!candTable.religion) {
      await queryInterface.addColumn('candidates', 'religion', {
        type: Sequelize.STRING(500),
        allowNull: true,
        after: 'marital_status',
      });
    }
    if (!candTable.language) {
      await queryInterface.addColumn('candidates', 'language', {
        type: Sequelize.STRING(500),
        allowNull: true,
        after: 'religion',
      });
    }
  },

  async down(queryInterface) {
    const eduTable = await queryInterface.describeTable('candidate_education');
    if (eduTable.university) {
      await queryInterface.removeColumn('candidate_education', 'university');
    }

    const candTable = await queryInterface.describeTable('candidates');
    if (candTable.language) {
      await queryInterface.removeColumn('candidates', 'language');
    }
    if (candTable.religion) {
      await queryInterface.removeColumn('candidates', 'religion');
    }
    if (candTable.marital_status) {
      await queryInterface.removeColumn('candidates', 'marital_status');
    }
  },
};
