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
  async up(queryInterface) {
    const [users] = await queryInterface.sequelize.query(
      'SELECT id, role FROM `users` WHERE deleted_at IS NULL',
    );
    if (!users.length) return;

    const rows = users.map(u => {
      const isAdmin = String(u.role || '').toLowerCase() === 'admin';
      const row = { user_id: u.id };
      PERMISSION_COLUMNS.forEach(col => {
        row[col] = isAdmin ? ADMIN_DEFAULTS[col] : 0;
      });
      return row;
    });

    await queryInterface.bulkInsert('permissions', rows, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('permissions', null, {});
  },
};
