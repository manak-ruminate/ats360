'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_experiences', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      job_title: { type: Sequelize.STRING(150), allowNull: false },
      company_name: { type: Sequelize.STRING(200), allowNull: true },
      country: { type: Sequelize.STRING(100), allowNull: true },
      experience_years: { type: Sequelize.TINYINT, defaultValue: 0 },
      experience_months: { type: Sequelize.TINYINT, defaultValue: 0 },
      document_url: { type: Sequelize.STRING(255), allowNull: true },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_experiences');
  },
};
