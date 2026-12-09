const AppError = require('../errors/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { Company, Interview, InterviewSlot, CandidateInterviewAttempt, Op, sequelize } = require('../models');

exports.listCompanies = async (userId, query) => {
  const { page, limit, offset, search } = parsePagination(query);

  const where = { user_id: userId, is_active: 1 };
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { code: { [Op.like]: like } },
      { country: { [Op.like]: like } },
    ];
  }

  const { count: total, rows } = await Company.findAndCountAll({
    where,
    attributes: {
      include: [
        [
          sequelize.literal('(SELECT COUNT(*) FROM interviews i WHERE i.company_id = Company.id AND i.deleted_at IS NULL)'),
          'drive_count',
        ],
        [
          sequelize.literal(
            "(SELECT COUNT(*) FROM candidate_interview_attempts cia JOIN interviews i ON i.id = cia.interview_id WHERE i.company_id = Company.id AND i.deleted_at IS NULL AND cia.deleted_at IS NULL AND cia.status = 'SELECTED')",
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

exports.createCompany = async (userId, { name, code, country }) => {
  const company = await Company.create({
    user_id: userId,
    name: name.trim(),
    code: code ? code.trim().toUpperCase() : null,
    country: country || null,
  });
  return company.get({ plain: true });
};

exports.updateCompany = async (id, userId, { name, code, country }) => {
  const existing = await Company.findOne({ where: { id, user_id: userId, is_active: 1 } });
  if (!existing) {
    throw new AppError('Company not found', 404);
  }
  if (!name) {
    throw new AppError('Company name is required', 400);
  }

  await existing.update({
    name: name.trim(),
    code: code !== undefined ? (code.trim() ? code.trim().toUpperCase() : null) : existing.code,
    country: country !== undefined ? country : existing.country,
  });

  return existing.get({ plain: true });
};

exports.deleteCompany = async (id, userId) => {
  await sequelize.transaction(async transaction => {
    const company = await Company.findOne({ where: { id, user_id: userId }, transaction });
    if (!company) {
      throw new AppError('Company not found', 404);
    }

    const drives = await Interview.findAll({
      where: { company_id: id, user_id: userId },
      attributes: ['id'],
      transaction,
      raw: true,
    });
    const driveIds = drives.map(d => d.id);
    if (driveIds.length) {
      await CandidateInterviewAttempt.destroy({ where: { interview_id: { [Op.in]: driveIds } }, transaction });
      await InterviewSlot.destroy({ where: { interview_id: { [Op.in]: driveIds } }, transaction });
      await Interview.destroy({ where: { id: { [Op.in]: driveIds } }, transaction });
    }

    await company.destroy({ transaction });
  });
  return Number(id);
};
