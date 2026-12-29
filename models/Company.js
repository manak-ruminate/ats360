module.exports = (sequelize, DataTypes) => {
  const Company = sequelize.define(
    'Company',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      name: { type: DataTypes.STRING(500), allowNull: false },
      code: { type: DataTypes.STRING(500), allowNull: true },
      country: { type: DataTypes.STRING(100), allowNull: true },
      is_active: { type: DataTypes.TINYINT(1), defaultValue: 1 },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'companies',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_companies_user_active_delete', fields: ['user_id', 'is_active', 'deleted_at'] },
        { name: 'idx_companies_name', fields: ['name'] },
        { name: 'idx_companies_code', fields: ['code'] },
      ],
    },
  );

  Company.associate = models => {
    Company.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
    Company.hasMany(models.Interview, { foreignKey: 'company_id', as: 'interviews', onDelete: 'CASCADE' });
  };

  return Company;
};
