module.exports = (sequelize, DataTypes) => {
  const Agent = sequelize.define(
    'Agent',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      name: { type: DataTypes.STRING(150), allowNull: false },
      phone: { type: DataTypes.STRING(30), allowNull: false },
      channel_type: {
        type: DataTypes.ENUM('AGENT', 'SOCIAL_MEDIA', 'DIRECT'),
        defaultValue: 'AGENT',
      },
      photo_url: { type: DataTypes.STRING(255), allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'agents',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_agents_user_delete', fields: ['user_id', 'deleted_at'] },
        { name: 'idx_agents_user_name', fields: ['user_id', 'name'] },
        { name: 'idx_agents_phone', fields: ['phone'] },
      ],
    },
  );

  Agent.associate = models => {
    Agent.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
    Agent.hasMany(models.Candidate, { foreignKey: 'agent_id', as: 'candidates', onDelete: 'SET NULL' });
  };

  return Agent;
};
