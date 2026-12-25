'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('devices');

    const additions = [
      ['device_id', { type: Sequelize.STRING(255), allowNull: true, after: 'user_id' }],
      ['brand', { type: Sequelize.STRING(120), allowNull: true, after: 'device_name' }],
      ['manufacturer', { type: Sequelize.STRING(120), allowNull: true, after: 'brand' }],
      ['model', { type: Sequelize.STRING(120), allowNull: true, after: 'manufacturer' }],
      ['platform', { type: Sequelize.STRING(50), allowNull: true, after: 'model' }],
      ['os_version', { type: Sequelize.STRING(60), allowNull: true, after: 'platform' }],
      ['build_number', { type: Sequelize.STRING(50), allowNull: true, after: 'app_version' }],
      ['bundle_id', { type: Sequelize.STRING(150), allowNull: true, after: 'build_number' }],
      ['is_emulator', { type: Sequelize.TINYINT(1), allowNull: false, defaultValue: 0, after: 'bundle_id' }],
    ];

    for (const [name, spec] of additions) {
      if (!cols[name]) {
        await queryInterface.addColumn('devices', name, spec);
      }
    }

    const indexes = await queryInterface.showIndex('devices');
    const hasDeviceIdIdx = indexes.some(idx => idx.name === 'idx_devices_user_device_id');
    if (!hasDeviceIdIdx) {
      await queryInterface.addIndex('devices', ['user_id', 'device_id'], {
        name: 'idx_devices_user_device_id',
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex('devices');
    if (indexes.some(idx => idx.name === 'idx_devices_user_device_id')) {
      await queryInterface.removeIndex('devices', 'idx_devices_user_device_id');
    }

    const cols = await queryInterface.describeTable('devices');
    for (const name of [
      'is_emulator',
      'bundle_id',
      'build_number',
      'os_version',
      'platform',
      'model',
      'manufacturer',
      'brand',
      'device_id',
    ]) {
      if (cols[name]) {
        await queryInterface.removeColumn('devices', name);
      }
    }
  },
};
