const AppError = require('../errors/AppError');
const { fileUrl } = require('../config/uploads');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { Agent, Candidate, Op, sequelize } = require('../models');

exports.listAgents = async (userId, query) => {
  const { page, limit, offset, search } = parsePagination(query);

  const where = { user_id: userId };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { phone: { [Op.like]: like } },
      { channel_type: { [Op.like]: like } },
    ];
  }

  const { count: total, rows } = await Agent.findAndCountAll({
    where,
    attributes: {
      include: [
        [
          sequelize.literal('(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL)'),
          'candidate_count',
        ],
        [
          sequelize.literal(
            "(SELECT COUNT(*) FROM candidates c WHERE c.agent_id = Agent.id AND c.deleted_at IS NULL AND c.current_status IN ('SELECTED', 'DEPLOYED'))",
          ),
          'selected_count',
        ],
      ],
    },
    order: [['id', 'DESC']],
    limit,
    offset,
  });

  return {
    data: rows.map(r => r.get({ plain: true })),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createAgent = async (userId, body, file) => {
  const agent = await Agent.create({
    user_id: userId,
    name: body.name.trim(),
    phone: body.phone.trim(),
    channel_type: body.channel_type || 'AGENT',
    photo_url: fileUrl(file),
  });
  return agent.get({ plain: true });
};

exports.updateAgent = async (id, userId, body, file) => {
  const existing = await Agent.findOne({ where: { id, user_id: userId } });
  if (!existing) {
    throw new AppError('Agent not found', 404);
  }
  if (!body.name || !body.phone) {
    throw new AppError('Agent name and phone are required', 400);
  }

  await existing.update({
    name: body.name.trim(),
    phone: body.phone.trim(),
    channel_type: body.channel_type || existing.channel_type,
    photo_url: file ? fileUrl(file) : existing.photo_url,
  });

  return existing.get({ plain: true });
};

exports.deleteAgent = async (id, userId) => {
  await sequelize.transaction(async transaction => {
    const deleted = await Agent.destroy({ where: { id, user_id: userId }, transaction });
    if (!deleted) {
      throw new AppError('Agent not found', 404);
    }
    await Candidate.update(
      { agent_id: null },
      { where: { agent_id: id, user_id: userId }, transaction },
    );
  });
  return Number(id);
};
