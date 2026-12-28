module.exports = (sequelize, DataTypes) => {
  const InterviewSlot = sequelize.define(
    'InterviewSlot',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      interview_id: { type: DataTypes.INTEGER, allowNull: false },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      location: { type: DataTypes.STRING(120), allowNull: false, defaultValue: 'Not specified' },
      interview_date: { type: DataTypes.DATEONLY, allowNull: false },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'interview_slots',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { unique: true, name: 'uq_user_date', fields: ['user_id', 'interview_date'] },
        { name: 'idx_slots_interview_delete_date', fields: ['interview_id', 'deleted_at', 'interview_date'] },
        { name: 'idx_slots_user_location_delete', fields: ['user_id', 'location', 'deleted_at'] },
      ],
    },
  );

  InterviewSlot.associate = models => {
    InterviewSlot.belongsTo(models.Interview, {
      foreignKey: 'interview_id',
      as: 'interview',
      onDelete: 'CASCADE',
    });
    InterviewSlot.hasMany(models.CandidateInterviewAttempt, {
      foreignKey: 'slot_id',
      as: 'attempts',
      onDelete: 'SET NULL',
    });
  };

  return InterviewSlot;
};
