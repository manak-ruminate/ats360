const AppError = require('../errors/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createLinkedUser, updateLinkedUser, deleteLinkedUser, resolveUserContext } = require('./accountUserService');
const { Company, Interview, InterviewSlot, CandidateInterviewAttempt, User, Op, sequelize } = require('../models');

const COMPANY_DEFAULT_PERMS = {
  candidate_view: 1,
  interview_view: 1,
  company_view: 1,
};

exports.listCompanies = async (userOrId, query) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const { page, limit, offset, search } = parsePagination(query);

  const where = isAdmin ? { is_active: 1 } : { user_id: userId, is_active: 1 };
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
        [sequelize.col('user.email'), 'email'],
        [sequelize.col('user.role'), '_user_role'],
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
    include: [{ model: User, as: 'user', attributes: [], required: false }],
    subQuery: false,
    distinct: true,
    order: [['id', 'DESC']],
    limit,
    offset,
  });

  return {
    data: rows.map(r => {
      const { _user_role, ...rest } = r.get({ plain: true });
      return {
        ...rest,
        email: _user_role === 'company' ? rest.email : null,
      };
    }),
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createCompany = async (_userOrId, { name, code, country, email, password }) => {
  return sequelize.transaction(async transaction => {
    const accountUser = await createLinkedUser(transaction, {
      name,
      email,
      password,
      role: 'company',
      roleId: 2,
      defaultPermissions: COMPANY_DEFAULT_PERMS,
    });

    const company = await Company.create(
      {
        user_id: accountUser.id,
        name: name.trim(),
        code: code ? code.trim().toUpperCase() : null,
        country: country || null,
      },
      { transaction },
    );

    return {
      ...company.get({ plain: true }),
      email: accountUser.email,
      role: accountUser.role,
      role_id: accountUser.role_id,
    };
  });
};

exports.updateCompany = async (id, userOrId, { name, code, country, email, password }) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const existing = await Company.findOne({
    where: isAdmin ? { id, is_active: 1 } : { id, user_id: userId, is_active: 1 },
  });
  if (!existing) {
    throw new AppError('Company not found', 404);
  }
  if (!name) {
    throw new AppError('Company name is required', 400);
  }

  return sequelize.transaction(async transaction => {
    const accountUser = await updateLinkedUser(transaction, existing.user_id, {
      name,
      email,
      password,
      role: 'company',
      roleId: 2,
      defaultPermissions: COMPANY_DEFAULT_PERMS,
    });

    await existing.update(
      {
        user_id: accountUser ? accountUser.id : existing.user_id,
        name: name.trim(),
        code: code !== undefined ? (code.trim() ? code.trim().toUpperCase() : null) : existing.code,
        country: country !== undefined ? country : existing.country,
      },
      { transaction },
    );

    return {
      ...existing.get({ plain: true }),
      email: accountUser?.email || null,
    };
  });
};

exports.deleteCompany = async (id, userOrId) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  await sequelize.transaction(async transaction => {
    const company = await Company.findOne({
      where: isAdmin ? { id } : { id, user_id: userId },
      transaction,
    });
    if (!company) {
      throw new AppError('Company not found', 404);
    }

    const linkedUserId = company.user_id;
    const drives = await Interview.findAll({
      where: isAdmin ? { company_id: id } : { company_id: id, user_id: userId },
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
    await deleteLinkedUser(transaction, linkedUserId, 'company');
  });
  return Number(id);
};
