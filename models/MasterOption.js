module.exports = (sequelize, DataTypes) => {
  const MasterOption = sequelize.define(
    'MasterOption',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      type: {
        type: DataTypes.ENUM('COUNTRY', 'TRADE', 'LOCATION'),
        allowNull: false,
      },
      name: { type: DataTypes.STRING(120), allowNull: false },
      is_active: { type: DataTypes.TINYINT(1), defaultValue: 1 },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'master_options',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { unique: true, name: 'uq_type_name', fields: ['type', 'name'] },
        { name: 'idx_master_options_active_delete', fields: ['is_active', 'deleted_at', 'type', 'name'] },
      ],
    },
  );

  return MasterOption;
};
