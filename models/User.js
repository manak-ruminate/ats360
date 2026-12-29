module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define(
    'User',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      name: { type: DataTypes.STRING(500), allowNull: false },
      email: { type: DataTypes.STRING(500), allowNull: false, unique: true },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.STRING(50), defaultValue: 'admin' },
      role_id: { type: DataTypes.INTEGER, allowNull: true },
      is_active: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 1 },
      system_off: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 1 },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'users',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_users_email_delete', fields: ['email', 'deleted_at'] },
      ],
    },
  );

  User.associate = models => {
    User.belongsTo(models.Role, { foreignKey: 'role_id', as: 'roleInfo', onDelete: 'SET NULL' });
    User.hasOne(models.Permission, { foreignKey: 'user_id', as: 'permission', onDelete: 'CASCADE' });
    User.hasMany(models.Agent, { foreignKey: 'user_id', as: 'agents', onDelete: 'CASCADE' });
    User.hasMany(models.Company, { foreignKey: 'user_id', as: 'companies', onDelete: 'CASCADE' });
    User.hasMany(models.Candidate, { foreignKey: 'user_id', as: 'candidates', onDelete: 'CASCADE' });
    User.hasMany(models.Interview, { foreignKey: 'user_id', as: 'interviews', onDelete: 'CASCADE' });
  };

  return User;
};
