'use strict';

const DEFAULT_ROLES = [
  { id: 1, name: 'admin', is_active: 1 },
  { id: 2, name: 'company', is_active: 1 },
  { id: 3, name: 'agent', is_active: 1 },
  { id: 4, name: 'candidate', is_active: 1 },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasRoles = tables.some(t => String(t).toLowerCase() === 'roles');

    if (!hasRoles) {
      await queryInterface.createTable('roles', {
        id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
        name: { type: Sequelize.STRING(50), allowNull: false, unique: true },
        is_active: { type: Sequelize.TINYINT(1), defaultValue: 1 },
        created_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
        },
        deleted_at: {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: null,
        },
      });

      await queryInterface.addIndex('roles', ['is_active', 'deleted_at'], {
        name: 'idx_roles_active_delete',
      });
    }

    await queryInterface.bulkInsert('roles', DEFAULT_ROLES, { ignoreDuplicates: true });

    const userCols = await queryInterface.describeTable('users');
    if (!userCols.role_id) {
      await queryInterface.addColumn('users', 'role_id', {
        type: Sequelize.INTEGER,
        allowNull: true,
        after: 'role',
        references: { model: 'roles', key: 'id' },
        onDelete: 'SET NULL',
      });
    }

    await queryInterface.sequelize.query(
      'UPDATE users u INNER JOIN roles r ON LOWER(u.role) = LOWER(r.name) SET u.role_id = r.id WHERE u.role_id IS NULL',
    );
  },

  async down(queryInterface) {
    const userCols = await queryInterface.describeTable('users');
    if (userCols.role_id) {
      await queryInterface.removeColumn('users', 'role_id');
    }
    await queryInterface.dropTable('roles');
  },
};
