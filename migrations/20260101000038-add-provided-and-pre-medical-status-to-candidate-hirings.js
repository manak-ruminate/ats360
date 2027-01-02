'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('candidate_hirings');

    const boolCols = [
      'food_provided',
      'accommodation_provided',
      'transport_provided',
      'deployed',
    ];
    for (const col of boolCols) {
      if (!table[col]) {
        await queryInterface.addColumn('candidate_hirings', col, {
          type: Sequelize.TINYINT(1),
          allowNull: false,
          defaultValue: 0,
        });
      }
    }

    if (table.pre_medical_statu && !table.pre_medical_status) {
      await queryInterface.renameColumn(
        'candidate_hirings',
        'pre_medical_statu',
        'pre_medical_status',
      );
    } else if (!table.pre_medical_status) {
      await queryInterface.addColumn('candidate_hirings', 'pre_medical_status', {
        type: Sequelize.STRING(50),
        allowNull: true,
        defaultValue: null,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('candidate_hirings');

    for (const col of ['food_provided', 'accommodation_provided', 'transport_provided']) {
      if (table[col]) {
        await queryInterface.removeColumn('candidate_hirings', col);
      }
    }

    if (table.pre_medical_status && !table.pre_medical_statu) {
      await queryInterface.renameColumn(
        'candidate_hirings',
        'pre_medical_status',
        'pre_medical_statu',
      );
    }
  },
};
