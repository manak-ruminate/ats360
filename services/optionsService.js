const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { OPTION_TYPES } = require('../utils/constants');
const { MasterOption, Op } = require('../models');

const TYPE_TO_KEY = {
  COUNTRY: 'countries',
  TRADE: 'trades',
  LOCATION: 'locations',
};

exports.getOptions = async (query = {}) => {
  const { page, limit, offset, search } = parsePagination(query, 50);
  const type = String(query.type || '').trim().toUpperCase();

  const where = { is_active: 1 };
  if (OPTION_TYPES.includes(type)) {
    where.type = type;
  }
  if (search) {
    where.name = { [Op.like]: `%${search}%` };
  }

  const { count: total, rows } = await MasterOption.findAndCountAll({
    where,
    attributes: ['type', 'name'],
    order: [['name', 'ASC']],
    limit,
    offset,
    raw: true,
  });

  const data = { countries: [], trades: [], locations: [] };
  rows.forEach(r => {
    const key = TYPE_TO_KEY[r.type];
    if (key) data[key].push(r.name);
  });

  return {
    data,
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createOption = async ({ type, name }) => {
  await MasterOption.upsert({ type, name, is_active: 1, deleted_at: null });
};
