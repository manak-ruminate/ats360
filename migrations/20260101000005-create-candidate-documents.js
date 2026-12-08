'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_documents', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      passport_number: { type: Sequelize.STRING(50), allowNull: true },
      passport_category: { type: Sequelize.ENUM('ECR', 'ECNR'), defaultValue: 'ECNR' },
      surname: { type: Sequelize.STRING(120), allowNull: true },
      given_names: { type: Sequelize.STRING(150), allowNull: true },
      nationality: { type: Sequelize.STRING(80), defaultValue: 'IND' },
      date_of_birth: { type: Sequelize.DATEONLY, allowNull: true },
      sex: { type: Sequelize.STRING(15), allowNull: true },
      place_of_birth: { type: Sequelize.STRING(150), allowNull: true },
      date_of_issue: { type: Sequelize.DATEONLY, allowNull: true },
      passport_expiry: { type: Sequelize.DATEONLY, allowNull: true },
      place_of_issue: { type: Sequelize.STRING(150), allowNull: true },
      file_number: { type: Sequelize.STRING(50), allowNull: true },
      father_name: { type: Sequelize.STRING(150), allowNull: true },
      mother_name: { type: Sequelize.STRING(150), allowNull: true },
      address: { type: Sequelize.TEXT, allowNull: true },
      aadhaar_number: { type: Sequelize.STRING(30), allowNull: true },
      driving_license_no: { type: Sequelize.STRING(50), allowNull: true },
      driving_license_type: {
        type: Sequelize.ENUM('LMV', 'HEAVY', 'MOTORCYCLE', 'OTHER'),
        defaultValue: 'LMV',
      },
      experience_years: { type: Sequelize.DECIMAL(4, 1), defaultValue: 0.0 },
      education_qualification: { type: Sequelize.STRING(150), allowNull: true },
      front_image_url: { type: Sequelize.STRING(255), allowNull: true },
      back_image_url: { type: Sequelize.STRING(255), allowNull: true },
      passport_pdf_url: { type: Sequelize.STRING(255), allowNull: true },
      aadhaar_image_url: { type: Sequelize.STRING(255), allowNull: true },
      license_image_url: { type: Sequelize.STRING(255), allowNull: true },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_documents');
  },
};
