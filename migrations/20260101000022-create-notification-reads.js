'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const exists = tables.some(t => String(t).toLowerCase() === 'notification_reads');
    if (exists) return;

    await queryInterface.createTable('notification_reads', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      notification_id: { type: Sequelize.STRING(120), allowNull: false },
      read_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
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
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: null,
      },
    });

    await queryInterface.addIndex('notification_reads', ['user_id', 'notification_id'], {
      unique: true,
      name: 'uq_notification_reads_user_notif',
    });
    await queryInterface.addIndex('notification_reads', ['user_id', 'deleted_at'], {
      name: 'idx_notification_reads_user_delete',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('notification_reads');
  },
};
