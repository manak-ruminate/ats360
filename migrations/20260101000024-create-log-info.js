'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const exists = tables.some(t => String(t).toLowerCase() === 'log_info');
    if (exists) return;

    await queryInterface.createTable('log_info', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true, allowNull: false },
      user_id: { type: Sequelize.STRING(255), allowNull: false },
      empCode: { type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      ip: { type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      type: { type: Sequelize.STRING(255), allowNull: true, defaultValue: null },
      login_by: { type: Sequelize.STRING(32), allowNull: false, defaultValue: 'direct' },
      created_at: { type: Sequelize.DATEONLY, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('log_info', ['created_at'], { name: 'idx_log_date' });
    await queryInterface.addIndex('log_info', ['user_id', 'created_at'], {
      name: 'idx_log_info_user_created',
    });
    await queryInterface.addIndex('log_info', ['updated_at'], { name: 'idx_log_info_updated' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('log_info');
  },
};
