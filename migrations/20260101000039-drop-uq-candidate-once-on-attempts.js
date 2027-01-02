'use strict';

module.exports = {
  async up(queryInterface) {
    const [indexes] = await queryInterface.sequelize.query(
      "SHOW INDEX FROM candidate_interview_attempts WHERE Key_name = 'uq_candidate_once'",
    );
    if (indexes.length) {
      await queryInterface.removeIndex('candidate_interview_attempts', 'uq_candidate_once');
    }
  },

  async down(queryInterface) {
    const [indexes] = await queryInterface.sequelize.query(
      "SHOW INDEX FROM candidate_interview_attempts WHERE Key_name = 'uq_candidate_once'",
    );
    if (!indexes.length) {
      await queryInterface.addConstraint('candidate_interview_attempts', {
        fields: ['candidate_id'],
        type: 'unique',
        name: 'uq_candidate_once',
      });
    }
  },
};
