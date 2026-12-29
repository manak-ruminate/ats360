'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Expand indexed columns to VARCHAR(500) (safe under InnoDB 3072-byte utf8mb4 key limit)
    // and non-indexed PII/document/JSON columns to TEXT/LONGTEXT for AES-256-GCM ciphertext.
    await queryInterface.changeColumn('users', 'name', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('users', 'email', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });

    await queryInterface.changeColumn('agents', 'name', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('agents', 'phone', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('agents', 'photo_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    await queryInterface.changeColumn('companies', 'name', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('companies', 'code', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });

    await queryInterface.changeColumn('candidates', 'candidate_code', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    await queryInterface.changeColumn('candidates', 'full_name', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('candidates', 'phone', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('candidates', 'email', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    await queryInterface.changeColumn('candidates', 'candidate_photo_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.changeColumn('candidates', 'consent_video_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.changeColumn('candidates', 'cv_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    // Drop MariaDB json_valid CHECK constraint by converting to plain LONGTEXT
    await queryInterface.sequelize.query(
      'ALTER TABLE `candidates` MODIFY COLUMN `emergency_contacts` LONGTEXT NULL DEFAULT NULL',
    );

    await queryInterface.changeColumn('candidate_documents', 'passport_number', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    for (const col of [
      'surname',
      'given_names',
      'place_of_birth',
      'place_of_issue',
      'file_number',
      'father_name',
      'mother_name',
      'aadhaar_number',
      'driving_license_no',
      'front_image_url',
      'back_image_url',
      'passport_pdf_url',
      'aadhaar_image_url',
      'license_image_url',
    ]) {
      await queryInterface.changeColumn('candidate_documents', col, {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    await queryInterface.changeColumn('candidate_education', 'document_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.changeColumn('candidate_experiences', 'document_url', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    await queryInterface.changeColumn('candidate_id_documents', 'doc_number', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    for (const col of ['issuing_authority', 'document_url', 'document_back_url']) {
      await queryInterface.changeColumn('candidate_id_documents', col, {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    for (const col of [
      'gamca_url',
      'interview_form_url',
      'consent_video_url',
      'offer_letter_url',
      'pcc_url',
      'visa_url',
      'ticket_url',
    ]) {
      await queryInterface.changeColumn('candidate_hirings', col, {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    await queryInterface.changeColumn('devices', 'device_id', {
      type: Sequelize.STRING(500),
      allowNull: true,
    });
    await queryInterface.changeColumn('devices', 'imel_code', {
      type: Sequelize.STRING(500),
      allowNull: false,
    });
    await queryInterface.changeColumn('devices', 'device_name', {
      type: Sequelize.TEXT,
      allowNull: false,
    });
    await queryInterface.changeColumn('devices', 'fcm_token', {
      type: Sequelize.TEXT,
      allowNull: true,
    });

    await queryInterface.changeColumn('log_info', 'empCode', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
    await queryInterface.changeColumn('log_info', 'ip', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
  },

  async down() {
    // Non-destructive no-op to prevent truncating existing encrypted values on rollback.
  },
};
