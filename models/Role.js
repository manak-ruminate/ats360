module.exports = (sequelize, DataTypes) => {
  const Role = sequelize.define(
    'Role',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      is_active: { type: DataTypes.TINYINT(1), defaultValue: 1 },
    },
    {
      tableName: 'roles',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { unique: true, name: 'uq_roles_name', fields: ['name'] },
        { name: 'idx_roles_active_delete', fields: ['is_active', 'deleted_at'] },
      ],
    },
  );

  Role.associate = models => {
    Role.hasMany(models.User, { foreignKey: 'role_id', as: 'users', onDelete: 'SET NULL' });
  };

  return Role;
};
