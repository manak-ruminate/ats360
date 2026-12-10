'use strict';

const DEFAULT_ROLES = [
  { id: 1, name: 'admin', is_active: 1 },
  { id: 2, name: 'company', is_active: 1 },
  { id: 3, name: 'agent', is_active: 1 },
  { id: 4, name: 'candidate', is_active: 1 },
];

module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert('roles', DEFAULT_ROLES, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('roles', { id: [1, 2, 3, 4] });
  },
};
