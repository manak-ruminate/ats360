module.exports = (sequelize, DataTypes) => {
  const Candidate = sequelize.define(
    'Candidate',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      candidate_code: { type: DataTypes.STRING(500), unique: true, allowNull: true },
      full_name: { type: DataTypes.STRING(500), allowNull: false },
      phone: { type: DataTypes.STRING(500), allowNull: false },
      email: { type: DataTypes.STRING(500), allowNull: true },
      gender: {
        type: DataTypes.ENUM('Male', 'Female', 'Other'),
        defaultValue: 'Male',
      },
      marital_status: { type: DataTypes.STRING(500), allowNull: true },
      spouse_name: { type: DataTypes.STRING(500), allowNull: true },
      religion: { type: DataTypes.STRING(500), allowNull: true },
      language: { type: DataTypes.STRING(500), allowNull: true },
      date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
      target_country: { type: DataTypes.STRING(100), allowNull: true },
      profession_applied: { type: DataTypes.STRING(120), allowNull: true },
      source_type: {
        type: DataTypes.ENUM('AGENT', 'SOCIAL_MEDIA', 'DIRECT'),
        defaultValue: 'DIRECT',
      },
      agent_id: { type: DataTypes.INTEGER, allowNull: true },
      candidate_photo_url: { type: DataTypes.TEXT, allowNull: true },
      consent_video_url: { type: DataTypes.TEXT, allowNull: true },
      cv_url: { type: DataTypes.TEXT, allowNull: true },
      emergency_contacts: { type: DataTypes.TEXT('long'), allowNull: true, defaultValue: null },
      current_status: {
        type: DataTypes.ENUM('NEW', 'INTERVIEWING', 'SELECTED', 'REJECTED', 'DEPLOYED'),
        defaultValue: 'NEW',
      },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidates',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_candidates_user_delete', fields: ['user_id', 'deleted_at'] },
        { name: 'idx_candidates_user_status_delete', fields: ['user_id', 'current_status', 'deleted_at'] },
        { name: 'idx_candidates_agent_delete', fields: ['agent_id', 'deleted_at'] },
        { name: 'idx_candidates_user_country_created', fields: ['user_id', 'target_country', 'created_at'] },
        { name: 'idx_candidates_phone', fields: ['phone'] },
        { name: 'idx_candidates_full_name', fields: ['full_name'] },
      ],
    },
  );

  Candidate.associate = models => {
    Candidate.belongsTo(models.User, { foreignKey: 'user_id', as: 'user', onDelete: 'CASCADE' });
    Candidate.belongsTo(models.Agent, { foreignKey: 'agent_id', as: 'agent', onDelete: 'SET NULL' });
    Candidate.hasOne(models.CandidateDocument, {
      foreignKey: 'candidate_id',
      as: 'documents',
      onDelete: 'CASCADE',
    });
    Candidate.hasMany(models.CandidateEducation, {
      foreignKey: 'candidate_id',
      as: 'education',
      onDelete: 'CASCADE',
    });
    Candidate.hasMany(models.CandidateExperience, {
      foreignKey: 'candidate_id',
      as: 'experience',
      onDelete: 'CASCADE',
    });
    Candidate.hasMany(models.CandidateIdDocument, {
      foreignKey: 'candidate_id',
      as: 'id_documents',
      onDelete: 'CASCADE',
    });
    Candidate.hasMany(models.CandidateInterviewAttempt, {
      foreignKey: 'candidate_id',
      as: 'interview_attempts',
      onDelete: 'CASCADE',
    });
    Candidate.hasMany(models.CandidateHiring, {
      foreignKey: 'candidate_id',
      as: 'hirings',
      onDelete: 'CASCADE',
    });
  };

  return Candidate;
};
