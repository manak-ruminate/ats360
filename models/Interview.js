module.exports = (sequelize, DataTypes) => {
  const Interview = sequelize.define(
    'Interview',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      company_id: { type: DataTypes.INTEGER, allowNull: false },
      country: { type: DataTypes.STRING(100), allowNull: false },
      interview_date: { type: DataTypes.DATEONLY, allowNull: false },
      title: { type: DataTypes.STRING(150), defaultValue: 'Client Interview Round' },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'interviews',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_interviews_user_delete_date', fields: ['user_id', 'deleted_at', 'interview_date'] },
        { name: 'idx_interviews_company_user_delete', fields: ['company_id', 'user_id', 'deleted_at'] },
        { name: 'idx_interviews_country', fields: ['country'] },
      ],
    },
  );

  Interview.associate = models => {
    Interview.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
    Interview.belongsTo(models.Company, { foreignKey: 'company_id', as: 'company', onDelete: 'CASCADE' });
    Interview.hasMany(models.InterviewSlot, {
      foreignKey: 'interview_id',
      as: 'slots',
      onDelete: 'CASCADE',
    });
    Interview.hasMany(models.CandidateInterviewAttempt, {
      foreignKey: 'interview_id',
      as: 'attempts',
      onDelete: 'CASCADE',
    });
  };

  return Interview;
};
