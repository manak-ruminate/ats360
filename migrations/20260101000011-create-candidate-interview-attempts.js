'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_interview_attempts', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      interview_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'interviews', key: 'id' },
        onDelete: 'CASCADE',
      },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      slot_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'interview_slots', key: 'id' },
        onDelete: 'SET NULL',
      },
      attempt_number: { type: Sequelize.INTEGER, defaultValue: 1 },
      status: {
        type: Sequelize.ENUM('PENDING', 'SELECTED', 'REJECTED', 'ABSENT'),
        defaultValue: 'PENDING',
      },
      offer_accepted: { type: Sequelize.TINYINT(1), defaultValue: 0 },
      remarks: { type: Sequelize.TEXT, allowNull: true },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addConstraint('candidate_interview_attempts', {
      fields: ['candidate_id'],
      type: 'unique',
      name: 'uq_candidate_once',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_interview_attempts');
  },
};
