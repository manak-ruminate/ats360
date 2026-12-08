'use strict';

const SEED = {
  COUNTRY: ['UAE', 'Saudi Arabia', 'Qatar', 'Oman', 'Kuwait', 'Bahrain', 'Malaysia', 'Singapore'],
  TRADE: [
    'Electrician', 'Plumber', 'Welder', 'Pipe Fitter', 'Mason', 'Carpenter', 'HVAC Technician',
    'Mechanical Technician', 'Heavy Driver', 'Light Vehicle Driver', 'Rigger', 'Scaffolder',
    'Civil Inspector', 'General Helper', 'Painter',
  ],
  LOCATION: ['Delhi', 'Mumbai', 'Chennai', 'Kolkata', 'Hyderabad', 'Lucknow', 'Patna', 'Jaipur'],
};

module.exports = {
  async up(queryInterface) {
    const rows = [];
    for (const [type, names] of Object.entries(SEED)) {
      for (const name of names) {
        rows.push({ type, name, is_active: 1 });
      }
    }
    await queryInterface.bulkInsert('master_options', rows, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('master_options', null, {});
  },
};
