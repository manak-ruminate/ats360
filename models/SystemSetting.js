module.exports = (sequelize, DataTypes) => {
  const SystemSetting = sequelize.define(
    'SystemSetting',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      system_off: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 1 },
      updated_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'system_settings',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: false,
    },
  );

  /**
   * Read the global `system_off` flag (defaults to 1 if uninitialized).
   */
  SystemSetting.getSystemOff = async (transaction = null) => {
    const row = await SystemSetting.findOne({
      attributes: ['system_off'],
      order: [['id', 'ASC']],
      transaction,
      raw: true,
    });
    return row ? Number(row.system_off ?? 1) : 1;
  };

  /**
   * Set the global `system_off` flag cleanly on the singleton settings row.
   */
  SystemSetting.setSystemOff = async (value, updatedBy = null, transaction = null) => {
    const val = Number(value) === 0 ? 0 : 1;
    const row = await SystemSetting.findOne({ order: [['id', 'ASC']], transaction });
    if (row) {
      await row.update({ system_off: val, updated_by: updatedBy }, { transaction });
    } else {
      await SystemSetting.create({ id: 1, system_off: val, updated_by: updatedBy }, { transaction });
    }
    return val;
  };

  return SystemSetting;
};
