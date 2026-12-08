'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_education', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      level: {
        type: Sequelize.ENUM('10TH', '12TH', 'ITI', 'DIPLOMA', 'UG', 'PG', 'OTHER'),
        allowNull: false,
      },
      course: { type: Sequelize.STRING(150), allowNull: true },
      institution: { type: Sequelize.STRING(200), allowNull: true },
      board_university: { type: Sequelize.STRING(200), allowNull: true },
      year_of_passing: { type: Sequelize.INTEGER, allowNull: true },
      grade: { type: Sequelize.STRING(30), allowNull: true },
      document_url: { type: Sequelize.STRING(255), allowNull: true },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_education');
  },
};
