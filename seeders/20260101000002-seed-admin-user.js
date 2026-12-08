'use strict';

const bcrypt = require('bcryptjs');

module.exports = {
  async up(queryInterface) {
    const [existing] = await queryInterface.sequelize.query(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      { replacements: ['admin@candidate360.com'] },
    );
    if (existing.length > 0) return;

    const hash = await bcrypt.hash('123456', 10);
    await queryInterface.bulkInsert('users', [
      {
        name: 'Ruminate',
        email: 'admin@candidate360.com',
        password_hash: hash,
        role: 'admin',
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('users', { email: 'admin@candidate360.com' });
  },
};
