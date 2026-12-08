const { MasterOption } = require('../models');

const TYPE_TO_KEY = {
  COUNTRY: 'countries',
  TRADE: 'trades',
  LOCATION: 'locations',
};

exports.getOptions = async () => {
  const rows = await MasterOption.findAll({
    where: { is_active: 1 },
    attributes: ['type', 'name'],
    order: [['name', 'ASC']],
    raw: true,
  });

  const data = { countries: [], trades: [], locations: [] };
  rows.forEach(r => {
    const key = TYPE_TO_KEY[r.type];
    if (key) data[key].push(r.name);
  });
  return data;
};

exports.createOption = async ({ type, name }) => {
  await MasterOption.upsert({ type, name, is_active: 1, delete_at: null });
};
