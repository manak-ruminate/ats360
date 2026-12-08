'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('candidate_id_documents', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      candidate_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'candidates', key: 'id' },
        onDelete: 'CASCADE',
      },
      doc_type: {
        type: Sequelize.ENUM('AADHAAR', 'PAN', 'DRIVING_LICENSE', 'VOTER_ID', 'OTHER'),
        allowNull: false,
      },
      doc_number: { type: Sequelize.STRING(60), allowNull: true },
      license_category: {
        type: Sequelize.ENUM('LMV', 'HEAVY', 'MOTORCYCLE', 'OTHER'),
        allowNull: true,
      },
      issue_date: { type: Sequelize.DATEONLY, allowNull: true },
      expiry_date: { type: Sequelize.DATEONLY, allowNull: true },
      issuing_authority: { type: Sequelize.STRING(150), allowNull: true },
      document_url: { type: Sequelize.STRING(255), allowNull: true },
      document_back_url: { type: Sequelize.STRING(255), allowNull: true },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('candidate_id_documents');
  },
};
