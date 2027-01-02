module.exports = (sequelize, DataTypes) => {
  const CandidateHiring = sequelize.define(
    'CandidateHiring',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false },
      interview_attempt_id: { type: DataTypes.INTEGER, allowNull: false },
      hiring_date: { type: DataTypes.DATEONLY, allowNull: false },
      currency: { type: DataTypes.STRING(10), defaultValue: 'AED' },
      monthly_salary: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0.0 },
      food_provided: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 },
      food_allowance: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0.0 },
      accommodation_provided: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 },
      accommodation_allowance: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0.0 },
      transport_provided: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 },
      transport_allowance: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0.0 },
      agency_charge: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0.0 },
      duty_hours: { type: DataTypes.STRING(50), defaultValue: '8 Hours' },
      gamca_status: {
        type: DataTypes.ENUM('PENDING', 'FIT', 'UNFIT'),
        defaultValue: 'PENDING',
      },
      gamca_url: { type: DataTypes.TEXT, allowNull: true },
      interview_form_url: { type: DataTypes.TEXT, allowNull: true },
      consent_video_url: { type: DataTypes.TEXT, allowNull: true },
      offer_letter_url: { type: DataTypes.TEXT, allowNull: true },
      pcc_url: { type: DataTypes.TEXT, allowNull: true },
      visa_url: { type: DataTypes.TEXT, allowNull: true },
      ticket_url: { type: DataTypes.TEXT, allowNull: true },
      stamped_visa: { type: DataTypes.TEXT, allowNull: true },
      immigration_clearance: { type: DataTypes.TEXT, allowNull: true },
      siged_affidavit: { type: DataTypes.TEXT, allowNull: true },
      signed_undertaking: { type: DataTypes.TEXT, allowNull: true },
      signed_undertaking_eng_hindi: { type: DataTypes.TEXT, allowNull: true },
      deployed: { type: DataTypes.TINYINT(1), allowNull: false, defaultValue: 0 },
      pre_medical_status: { type: DataTypes.STRING(50), allowNull: true },
      remarks: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_hirings',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_hirings_candidate_delete_date', fields: ['candidate_id', 'deleted_at', 'hiring_date'] },
        { name: 'idx_hirings_attempt_delete', fields: ['interview_attempt_id', 'deleted_at'] },
        { name: 'idx_hirings_gamca_delete', fields: ['gamca_status', 'deleted_at'] },
      ],
    },
  );

  CandidateHiring.associate = models => {
    CandidateHiring.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
    CandidateHiring.belongsTo(models.CandidateInterviewAttempt, {
      foreignKey: 'interview_attempt_id',
      as: 'attempt',
      onDelete: 'CASCADE',
    });
  };

  return CandidateHiring;
};
