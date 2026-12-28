module.exports = (sequelize, DataTypes) => {
  const LogInfo = sequelize.define(
    'LogInfo',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.STRING(255), allowNull: false },
      empCode: { type: DataTypes.STRING(255), allowNull: true },
      ip: { type: DataTypes.STRING(255), allowNull: true },
      type: { type: DataTypes.STRING(255), allowNull: true },
      login_by: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'direct' },
      created_at: { type: DataTypes.DATEONLY, allowNull: false },
      updated_at: { type: DataTypes.DATE, allowNull: false },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'log_info',
      timestamps: false,
      indexes: [
        { name: 'idx_log_date', fields: ['created_at'] },
        { name: 'idx_log_info_user_created', fields: ['user_id', 'created_at'] },
        { name: 'idx_log_info_updated', fields: ['updated_at'] },
      ],
    },
  );

  return LogInfo;
};
