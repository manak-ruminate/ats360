'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const exists = tables.some(t => String(t).toLowerCase() === 'devices');
    if (exists) return;

    await queryInterface.createTable('devices', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
      },
      user_id: { type: Sequelize.STRING(255), allowNull: false },
      imel_code: { type: Sequelize.STRING(255), allowNull: false },
      mobile_version: { type: Sequelize.STRING(255), allowNull: false },
      device_name: { type: Sequelize.STRING(255), allowNull: false },
      device_active: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      app_version: { type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      fcm_token: { type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      created_at: { type: 'TIMESTAMP', allowNull: true, defaultValue: null },
      updated_at: { type: 'TIMESTAMP', allowNull: true, defaultValue: null },
    });

    await queryInterface.addIndex('devices', ['user_id', 'imel_code'], {
      name: 'idx_devices_user_imel',
    });
    await queryInterface.addIndex('devices', ['user_id', 'device_active'], {
      name: 'idx_devices_user_active',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('devices');
  },
};
