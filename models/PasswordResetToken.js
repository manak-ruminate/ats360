module.exports = (sequelize, DataTypes) => {
  const PasswordResetToken = sequelize.define(
    'PasswordResetToken',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      otp_hash: { type: DataTypes.STRING(128), allowNull: false },
      token_hash: { type: DataTypes.STRING(128), allowNull: false },
      expires_at: { type: DataTypes.DATE, allowNull: false },
      used_at: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'password_reset_tokens',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: false,
      indexes: [
        { name: 'idx_pwd_reset_user_active', fields: ['user_id', 'used_at', 'expires_at'] },
        { name: 'idx_pwd_reset_token_hash', fields: ['token_hash'] },
      ],
    },
  );

  PasswordResetToken.associate = models => {
    PasswordResetToken.belongsTo(models.User, {
      foreignKey: 'user_id',
      as: 'user',
      onDelete: 'CASCADE',
    });
  };

  return PasswordResetToken;
};
