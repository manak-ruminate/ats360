'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('candidate_hirings');

    const textCols = [
      'stamped_visa',
      'immigration_clearance',
      'siged_affidavit',
      'signed_undertaking',
      'signed_undertaking_eng_hindi',
    ];
    for (const col of textCols) {
      if (!table[col]) {
        await queryInterface.addColumn('candidate_hirings', col, {
          type: Sequelize.TEXT,
          allowNull: true,
          defaultValue: null,
        });
      }
    }

    if (!table.deployed) {
      await queryInterface.addColumn('candidate_hirings', 'deployed', {
        type: Sequelize.TINYINT(1),
        allowNull: false,
        defaultValue: 0,
      });
    }

    if (!table.pre_medical_statu) {
      await queryInterface.addColumn('candidate_hirings', 'pre_medical_statu', {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('candidate_hirings');
    const cols = [
      'stamped_visa',
      'immigration_clearance',
      'siged_affidavit',
      'signed_undertaking',
      'signed_undertaking_eng_hindi',
      'deployed',
      'pre_medical_statu',
    ];
    for (const col of cols) {
      if (table[col]) {
        await queryInterface.removeColumn('candidate_hirings', col);
      }
    }
  },
};
