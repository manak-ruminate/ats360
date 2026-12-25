module.exports = (sequelize, DataTypes) => {
  const NotificationRead = sequelize.define(
    'NotificationRead',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      notification_id: { type: DataTypes.STRING(120), allowNull: false },
      read_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    {
      tableName: 'notification_reads',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        {
          unique: true,
          name: 'uq_notification_reads_user_notif',
          fields: ['user_id', 'notification_id'],
        },
        { name: 'idx_notification_reads_user_delete', fields: ['user_id', 'deleted_at'] },
      ],
    },
  );

  NotificationRead.associate = models => {
    NotificationRead.belongsTo(models.User, {
      foreignKey: 'user_id',
      as: 'user',
      onDelete: 'CASCADE',
    });
  };

  return NotificationRead;
};
