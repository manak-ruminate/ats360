'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('master_options', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      type: {
        type: Sequelize.ENUM('COUNTRY', 'TRADE', 'LOCATION'),
        allowNull: false,
      },
      name: { type: Sequelize.STRING(120), allowNull: false },
      is_active: { type: Sequelize.TINYINT(1), defaultValue: 1 },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addConstraint('master_options', {
      fields: ['type', 'name'],
      type: 'unique',
      name: 'uq_type_name',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('master_options');
  },
};
