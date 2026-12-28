module.exports = (sequelize, DataTypes) => {
  const CandidateExperience = sequelize.define(
    'CandidateExperience',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false },
      job_title: { type: DataTypes.STRING(150), allowNull: false },
      company_name: { type: DataTypes.STRING(200), allowNull: true },
      country: { type: DataTypes.STRING(100), allowNull: true },
      experience_years: { type: DataTypes.TINYINT, defaultValue: 0 },
      experience_months: { type: DataTypes.TINYINT, defaultValue: 0 },
      document_url: { type: DataTypes.STRING(255), allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_experiences',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_cand_exp_candidate_delete', fields: ['candidate_id', 'deleted_at'] },
        { name: 'idx_cand_exp_job_title', fields: ['job_title'] },
      ],
    },
  );

  CandidateExperience.associate = models => {
    CandidateExperience.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
  };

  return CandidateExperience;
};
