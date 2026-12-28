module.exports = (sequelize, DataTypes) => {
  const CandidateInterviewAttempt = sequelize.define(
    'CandidateInterviewAttempt',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      interview_id: { type: DataTypes.INTEGER, allowNull: false },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      slot_id: { type: DataTypes.INTEGER, allowNull: true },
      attempt_number: { type: DataTypes.INTEGER, defaultValue: 1 },
      status: {
        type: DataTypes.ENUM('PENDING', 'SELECTED', 'REJECTED', 'ABSENT'),
        defaultValue: 'PENDING',
      },
      offer_accepted: { type: DataTypes.TINYINT(1), defaultValue: 0 },
      remarks: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_interview_attempts',
      timestamps: true,
      createdAt: false,
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { unique: true, name: 'uq_candidate_once', fields: ['candidate_id'] },
        { name: 'idx_attempts_interview_status_delete', fields: ['interview_id', 'status', 'deleted_at'] },
        { name: 'idx_attempts_slot_delete', fields: ['slot_id', 'deleted_at'] },
        { name: 'idx_attempts_candidate_delete', fields: ['candidate_id', 'deleted_at'] },
      ],
    },
  );

  CandidateInterviewAttempt.associate = models => {
    CandidateInterviewAttempt.belongsTo(models.Interview, {
      foreignKey: 'interview_id',
      as: 'interview',
      onDelete: 'CASCADE',
    });
    CandidateInterviewAttempt.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
    CandidateInterviewAttempt.belongsTo(models.InterviewSlot, {
      foreignKey: 'slot_id',
      as: 'slot',
      onDelete: 'SET NULL',
    });
    CandidateInterviewAttempt.hasMany(models.CandidateHiring, {
      foreignKey: 'interview_attempt_id',
      as: 'hirings',
      onDelete: 'CASCADE',
    });
  };

  return CandidateInterviewAttempt;
};
