module.exports = (sequelize, DataTypes) => {
  const Device = sequelize.define(
    'Device',
    {
      id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.STRING(255), allowNull: false },
      device_id: { type: DataTypes.STRING(255), allowNull: true },
      imel_code: { type: DataTypes.STRING(255), allowNull: false },
      mobile_version: { type: DataTypes.STRING(255), allowNull: false },
      device_name: { type: DataTypes.STRING(255), allowNull: false },
      brand: { type: DataTypes.STRING(120), allowNull: true },
      manufacturer: { type: DataTypes.STRING(120), allowNull: true },
      model: { type: DataTypes.STRING(120), allowNull: true },
      platform: { type: DataTypes.STRING(50), allowNull: true },
      os_version: { type: DataTypes.STRING(60), allowNull: true },
      device_active: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      app_version: { type: DataTypes.STRING(255), allowNull: true },
      build_number: { type: DataTypes.STRING(50), allowNull: true },
      bundle_id: { type: DataTypes.STRING(150), allowNull: true },
      is_emulator: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 },
      fcm_token: { type: DataTypes.STRING(255), allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'devices',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: false,
      indexes: [
        { name: 'idx_devices_user_device_id', fields: ['user_id', 'device_id'] },
        { name: 'idx_devices_user_imel', fields: ['user_id', 'imel_code'] },
        { name: 'idx_devices_user_active', fields: ['user_id', 'device_active'] },
      ],
    },
  );

  return Device;
};
