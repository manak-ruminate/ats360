'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_hirings', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      interview_attempt_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidate_interview_attempts', key: 'id' },
        onDelete: 'CASCADE',
      },
      hiring_date: { type: Sequelize.DATEONLY, allowNull: false },
      currency: { type: Sequelize.STRING(10), defaultValue: 'AED' },
      monthly_salary: { type: Sequelize.DECIMAL(10, 2), defaultValue: 0.0 },
      food_allowance: { type: Sequelize.DECIMAL(10, 2), defaultValue: 0.0 },
      accommodation_allowance: { type: Sequelize.DECIMAL(10, 2), defaultValue: 0.0 },
      transport_allowance: { type: Sequelize.DECIMAL(10, 2), defaultValue: 0.0 },
      duty_hours: { type: Sequelize.STRING(50), defaultValue: '8 Hours' },
      gamca_status: {
        type: Sequelize.ENUM('PENDING', 'FIT', 'UNFIT'),
        defaultValue: 'PENDING',
      },
      gamca_url: { type: Sequelize.STRING(255), allowNull: true },
      interview_form_url: { type: Sequelize.STRING(255), allowNull: true },
      consent_video_url: { type: Sequelize.STRING(255), allowNull: true },
      offer_letter_url: { type: Sequelize.STRING(255), allowNull: true },
      pcc_url: { type: Sequelize.STRING(255), allowNull: true },
      visa_url: { type: Sequelize.STRING(255), allowNull: true },
      ticket_url: { type: Sequelize.STRING(255), allowNull: true },
      remarks: { type: Sequelize.TEXT, allowNull: true },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_hirings');
  },
};
