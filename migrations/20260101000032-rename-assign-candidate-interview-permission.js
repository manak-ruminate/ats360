'use strict';

module.exports = {
  async up(queryInterface) {
    const table = await queryInterface.describeTable('permissions');
    if (table.assign_cannndidate_interview && !table.assign_candidate_interview) {
      await queryInterface.renameColumn(
        'permissions',
        'assign_cannndidate_interview',
        'assign_candidate_interview',
      );
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('permissions');
    if (table.assign_candidate_interview && !table.assign_cannndidate_interview) {
      await queryInterface.renameColumn(
        'permissions',
        'assign_candidate_interview',
        'assign_cannndidate_interview',
      );
    }
  },
};
