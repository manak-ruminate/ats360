module.exports = (sequelize, DataTypes) => {
  const CandidateIdDocument = sequelize.define(
    'CandidateIdDocument',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false },
      doc_type: {
        type: DataTypes.ENUM('AADHAAR', 'PAN', 'DRIVING_LICENSE', 'VOTER_ID', 'OTHER'),
        allowNull: false,
      },
      doc_number: { type: DataTypes.STRING(60), allowNull: true },
      license_category: {
        type: DataTypes.ENUM('LMV', 'HEAVY', 'MOTORCYCLE', 'OTHER'),
        allowNull: true,
      },
      issue_date: { type: DataTypes.DATEONLY, allowNull: true },
      expiry_date: { type: DataTypes.DATEONLY, allowNull: true },
      issuing_authority: { type: DataTypes.STRING(150), allowNull: true },
      document_url: { type: DataTypes.STRING(255), allowNull: true },
      document_back_url: { type: DataTypes.STRING(255), allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_id_documents',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_cand_id_docs_candidate_delete', fields: ['candidate_id', 'deleted_at'] },
        { name: 'idx_cand_id_docs_doc_number', fields: ['doc_number'] },
      ],
    },
  );

  CandidateIdDocument.associate = models => {
    CandidateIdDocument.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
  };

  return CandidateIdDocument;
};
