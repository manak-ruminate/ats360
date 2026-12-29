module.exports = (sequelize, DataTypes) => {
  const CandidateEducation = sequelize.define(
    'CandidateEducation',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: { type: DataTypes.INTEGER, allowNull: false },
      level: {
        type: DataTypes.ENUM('10TH', '12TH', 'ITI', 'DIPLOMA', 'UG', 'PG', 'OTHER'),
        allowNull: false,
      },
      course: { type: DataTypes.STRING(150), allowNull: true },
      institution: { type: DataTypes.STRING(200), allowNull: true },
      board_university: { type: DataTypes.STRING(200), allowNull: true },
      university: { type: DataTypes.STRING(500), allowNull: true },
      year_of_passing: { type: DataTypes.INTEGER, allowNull: true },
      grade: { type: DataTypes.STRING(30), allowNull: true },
      document_url: { type: DataTypes.TEXT, allowNull: true },
      created_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
      update_by: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    },
    {
      tableName: 'candidate_education',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      indexes: [
        { name: 'idx_cand_edu_candidate_delete', fields: ['candidate_id', 'deleted_at'] },
        { name: 'idx_cand_edu_course', fields: ['course'] },
      ],
    },
  );

  CandidateEducation.associate = models => {
    CandidateEducation.belongsTo(models.Candidate, {
      foreignKey: 'candidate_id',
      as: 'candidate',
      onDelete: 'CASCADE',
    });
  };

  return CandidateEducation;
};
