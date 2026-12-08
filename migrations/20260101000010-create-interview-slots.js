'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('interview_slots', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      interview_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'interviews', key: 'id' },
        onDelete: 'CASCADE',
      },
      user_id: { type: Sequelize.INTEGER, allowNull: false },
      location: { type: Sequelize.STRING(120), allowNull: false, defaultValue: 'Not specified' },
      interview_date: { type: Sequelize.DATEONLY, allowNull: false },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addConstraint('interview_slots', {
      fields: ['user_id', 'interview_date'],
      type: 'unique',
      name: 'uq_user_date',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('interview_slots');
  },
};
