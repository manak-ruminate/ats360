module.exports = (sequelize, DataTypes) => {
  const CandidateDocument = sequelize.define(
    'CandidateDocument',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
      passport_number: { type: DataTypes.STRING(50), allowNull: true },
      passport_category: { type: DataTypes.ENUM('ECR', 'ECNR'), defaultValue: 'ECNR' },
      surname: { type: DataTypes.STRING(120), allowNull: true },
      given_names: { type: DataTypes.STRING(150), allowNull: true },
      nationality: { type: DataTypes.STRING(80), defaultValue: 'IND' },
      date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
      sex: { type: DataTypes.STRING(15), allowNull: true },
      place_of_birth: { type: DataTypes.STRING(150), allowNull: true },
      date_of_issue: { type: DataTypes.DATEONLY, allowNull: true },
      passport_expiry: { type: DataTypes.DATEONLY, allowNull: true },
      place_of_issue: { type: DataTypes.STRING(150), allowNull: true },
      file_number: { type: DataTypes.STRING(50), allowNull: true },
      father_name: { type: DataTypes.STRING(150), allowNull: true },
      mother_name: { type: DataTypes.STRING(150), allowNull: true },
      address: { type: DataTypes.TEXT, allowNull: true },
      aadhaar_number: { type: DataTypes.STRING(30), allowNull: true },
      driving_license_no: { type: DataTypes.STRING(50), allowNull: true },
      driving_license_type: {
        type: DataTypes.ENUM('LMV', 'HEAVY', 'MOTORCYCLE', 'OTHER'),
        defaultValue: 'LMV',
      },
      experience_years: { type: DataTypes.DECIMAL(4, 1), defaultValue: 0.0 },
      education_qualification: { type: DataTypes.STRING(150), allowNull: true },
      front_image_url: { type: DataTypes.STRING(255), allowNull: true },
      back_image_url: { type: DataTypes.STRING(255), allowNull: true },
      passport_pdf_url: { type: DataTypes.STRING(255), allowNull: true },
      aadhaar_image_url: { type: DataTypes.STRING(255), allowNull: true },
      license_image_url: { type: DataTypes.STRING(255), allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_documents',
      timestamps: true,
      createdAt: false,
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_cand_docs_passport_number', fields: ['passport_number'] },
        { name: 'idx_cand_docs_passport_expiry', fields: ['passport_expiry'] },
        { name: 'idx_cand_docs_delete_at', fields: ['deleted_at'] },
      ],
    },
  );

  CandidateDocument.associate = models => {
    CandidateDocument.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
  };

  return CandidateDocument;
};
