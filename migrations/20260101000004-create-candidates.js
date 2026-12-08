'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidates', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      candidate_code: { type: Sequelize.STRING(30), unique: true, allowNull: true },
      full_name: { type: Sequelize.STRING(150), allowNull: false },
      phone: { type: Sequelize.STRING(30), allowNull: false },
      email: { type: Sequelize.STRING(150), allowNull: true },
      gender: {
        type: Sequelize.ENUM('Male', 'Female', 'Other'),
        defaultValue: 'Male',
      },
      date_of_birth: { type: Sequelize.DATEONLY, allowNull: true },
      target_country: { type: Sequelize.STRING(100), allowNull: true },
      profession_applied: { type: Sequelize.STRING(120), allowNull: true },
      source_type: {
        type: Sequelize.ENUM('AGENT', 'SOCIAL_MEDIA', 'DIRECT'),
        defaultValue: 'DIRECT',
      },
      agent_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'agents', key: 'id' },
        onDelete: 'SET NULL',
      },
      candidate_photo_url: { type: Sequelize.STRING(255), allowNull: true },
      consent_video_url: { type: Sequelize.STRING(255), allowNull: true },
      cv_url: { type: Sequelize.STRING(255), allowNull: true },
      current_status: {
        type: Sequelize.ENUM('NEW', 'INTERVIEWING', 'SELECTED', 'REJECTED', 'DEPLOYED'),
        defaultValue: 'NEW',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidates');
  },
};
