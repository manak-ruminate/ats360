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

const buildDefaultRow = (roleId, overrides = {}) => {
  const row = { role_id: roleId };
  PERMISSION_COLUMNS.forEach(col => {
    row[col] = overrides[col] ?? 0;
  });
  return row;
};

const ADMIN_DEFAULTS = Object.fromEntries(PERMISSION_COLUMNS.map(col => [col, 1]));
ADMIN_DEFAULTS.interview_update_status = 0;

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasPermissions = tables.some(t => String(t).toLowerCase() === 'permissions');

    if (!hasPermissions) {
      const schema = {
        id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
        role_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          unique: true,
          references: { model: 'roles', key: 'id' },
          onDelete: 'CASCADE',
        },
      };

      PERMISSION_COLUMNS.forEach(col => {
        schema[col] = {
          type: Sequelize.TINYINT(1),
          allowNull: false,
          defaultValue: 0,
        };
      });

      schema.created_at = {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      };
      schema.updated_at = {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
      };
      schema.deleted_at = {
        type: Sequelize.DATE,
        allowNull: true,
        defaultValue: null,
      };

      await queryInterface.createTable('permissions', schema);
      await queryInterface.addIndex('permissions', ['role_id', 'deleted_at'], {
        name: 'idx_permissions_role_delete',
      });
    }

    const defaultRows = [
      buildDefaultRow(1, ADMIN_DEFAULTS),
      buildDefaultRow(2, { candidate_view: 1, interview_view: 1, company_view: 1 }),
      buildDefaultRow(3, { candidate_add: 1, candidate_view: 1, candidate_edit: 1, interview_view: 1 }),
      buildDefaultRow(4, { candidate_view: 1, interview_view: 1 }),
    ];

    await queryInterface.bulkInsert('permissions', defaultRows, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('permissions');
  },
};
