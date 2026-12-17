'use strict';

const PERMISSION_COLUMNS = [
  'candidate_add',
  'candidate_view',
  'candidate_edit',
  'candidate_master_deploy_checkbox',
  'interview_view',
  'interview_edit',
  'interview_add',
  'interview_delete',
  'assign_cannndidate_interview',
  'interview_update_status',
  'company_view',
  'company_edit',
  'company_add',
  'company_delete',
  'agents_view',
  'agents_edit',
  'agents_add',
  'agents_delete',
];

const ADMIN_DEFAULTS = Object.fromEntries(PERMISSION_COLUMNS.map(col => [col, 1]));
ADMIN_DEFAULTS.interview_update_status = 0;

module.exports = {
  async up(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('permissions');
    if (cols.user_id && !cols.role_id) return;

    const [fks] = await queryInterface.sequelize.query(
      `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'permissions' AND COLUMN_NAME = 'role_id'
         AND REFERENCED_TABLE_NAME IS NOT NULL`,
    );
    for (const fk of fks) {
      await queryInterface.sequelize.query(
        `ALTER TABLE \`permissions\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``,
      );
    }

    const indexes = await queryInterface.showIndex('permissions');
    for (const idx of indexes) {
      if (idx.name !== 'PRIMARY' && idx.fields.some(f => f.attribute === 'role_id')) {
        await queryInterface.removeIndex('permissions', idx.name);
      }
    }

    await queryInterface.sequelize.query('DELETE FROM `permissions`');

    if (cols.role_id) {
      await queryInterface.removeColumn('permissions', 'role_id');
    }

    const updatedCols = await queryInterface.describeTable('permissions');
    if (!updatedCols.user_id) {
      await queryInterface.addColumn('permissions', 'user_id', {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        after: 'id',
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      });
      await queryInterface.addIndex('permissions', ['user_id', 'deleted_at'], {
        name: 'idx_permissions_user_delete',
      });
    }

    const [users] = await queryInterface.sequelize.query(
      'SELECT id, role FROM `users` WHERE deleted_at IS NULL',
    );
    if (users.length) {
      const rows = users.map(u => {
        const isAdmin = String(u.role || '').toLowerCase() === 'admin';
        const row = { user_id: u.id };
        PERMISSION_COLUMNS.forEach(col => {
          row[col] = isAdmin ? ADMIN_DEFAULTS[col] : 0;
        });
        return row;
      });
      await queryInterface.bulkInsert('permissions', rows, { ignoreDuplicates: true });
    }
  },

  async down(queryInterface, Sequelize) {
    const cols = await queryInterface.describeTable('permissions');
    if (cols.user_id) {
      const [fks] = await queryInterface.sequelize.query(
        `SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'permissions' AND COLUMN_NAME = 'user_id'
           AND REFERENCED_TABLE_NAME IS NOT NULL`,
      );
      for (const fk of fks) {
        await queryInterface.sequelize.query(
          `ALTER TABLE \`permissions\` DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``,
        );
      }
      await queryInterface.removeColumn('permissions', 'user_id');
    }

    if (!cols.role_id) {
      await queryInterface.addColumn('permissions', 'role_id', {
        type: Sequelize.INTEGER,
        allowNull: false,
        unique: true,
        after: 'id',
        references: { model: 'roles', key: 'id' },
        onDelete: 'CASCADE',
      });
    }
  },
};
