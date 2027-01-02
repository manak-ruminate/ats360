const AppError = require('../errors/AppError');
const { nz } = require('../utils/sanitize');
const { exactMatchCandidates } = require('../utils/encryption');
const { parsePagination, buildPaginationMeta, filterBySearch } = require('../utils/pagination');
const { createLinkedUser, updateLinkedUser, deleteLinkedUser, resolveUserContext } = require('./accountUserService');
const { Company, Interview, InterviewSlot, CandidateInterviewAttempt, User, Op, Sequelize, sequelize } = require('../models');

const COMPANY_DEFAULT_PERMS = {
  candidate_view: 1,
  interview_view: 1,
  company_view: 1,
};

exports.listCompanies = async (userOrId, query = {}) => {
  const { userId, isAdmin } = await resolveUserContext(userOrId);
  const { page, limit, offset, search } = parsePagination(query);
  const country = nz(query.country);

  const where = isAdmin ? { is_active: 1 } : {is_active: 1 };
  if (country && country.toUpperCase() !== 'ALL') {
    where.country = country;
  }
  if (search) {
    const allRows = await Company.findAll({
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
          [
            sequelize.literal(
              '(SELECT COUNT(*) FROM candidate_interview_attempts cia JOIN interviews i ON i.id = cia.interview_id WHERE i.company_id = Company.id AND i.deleted_at IS NULL AND cia.deleted_at IS NULL)',
            ),
            'assigned_count',
          ],
        ],
      },
      include: [{ model: User, as: 'user', attributes: [], required: false, paranoid: false }],
      paranoid: false,
      subQuery: false,
      order: [['id', 'DESC']],
    });
    const formatted = allRows.map(r => {
      const { _user_role, assigned_count, ...rest } = r.get({ plain: true });
      return {
        ...rest,
        _assigned_count: Number(assigned_count) || 0,
        deleted_at: rest.deleted_at ?? null,
        is_deleted: Boolean(rest.deleted_at),
        email: _user_role === 'company' ? rest.email : null,
      };
    });
    const matched = filterBySearch(formatted, search, ['name', 'code', 'country', 'email']);
    const pageData = matched.slice(offset, offset + limit).map(({ _assigned_count, ...rest }) => rest);
    return {
      data: pageData,
      kpis: {
        total: matched.length,
        drives: matched.reduce((sum, c) => sum + (Number(c.drive_count) || 0), 0),
        candidates: matched.reduce((sum, c) => sum + (c._assigned_count || 0), 0),
        selected: matched.reduce((sum, c) => sum + (Number(c.selected_count) || 0), 0),
      },
      pagination: buildPaginationMeta(page, limit, matched.length, pageData.length),
    };
  }

  const [{ count: total, rows }, kpiRow] = await Promise.all([
    Company.findAndCountAll({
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
      include: [{ model: User, as: 'user', attributes: [], required: false, paranoid: false }],
      paranoid: false,
      subQuery: false,
      distinct: true,
      order: [['id', 'DESC']],
      limit,
      offset,
    }),
    Company.findOne({
      where,
      attributes: [
        [Sequelize.fn('COUNT', Sequelize.fn('DISTINCT', Sequelize.col('interviews.id'))), 'drives'],
        [Sequelize.fn('COUNT', Sequelize.col('interviews.attempts.id')), 'candidates'],
        [
          Sequelize.literal("COALESCE(SUM(`interviews->attempts`.status = 'SELECTED'), 0)"),
          'selected',
        ],
      ],
      include: [
        {
          model: Interview,
          as: 'interviews',
          attributes: [],
          required: false,
          include: [{ model: CandidateInterviewAttempt, as: 'attempts', attributes: [], required: false }],
        },
      ],
      paranoid: false,
      subQuery: false,
      raw: true,
    }),
  ]);

  return {
    data: rows.map(r => {
      const { _user_role, ...rest } = r.get({ plain: true });
      return {
        ...rest,
        deleted_at: rest.deleted_at ?? null,
        is_deleted: Boolean(rest.deleted_at),
        email: _user_role === 'company' ? rest.email : null,
      };
    }),
    kpis: {
      total,
      drives: Number(kpiRow?.drives) || 0,
      candidates: Number(kpiRow?.candidates) || 0,
      selected: Number(kpiRow?.selected) || 0,
    },
    pagination: buildPaginationMeta(page, limit, total, rows.length),
  };
};

exports.createCompany = async (userOrId, { name, code, country, email, password } = {}) => {
  if (!name || !String(name).trim()) {
    throw new AppError('Company name is required', 400);
  }
  const { userId } = await resolveUserContext(userOrId);
  const hasEmail = email !== undefined && email !== null && String(email).trim() !== '';

  return sequelize.transaction(async transaction => {
    const accountUser = hasEmail
      ? await createLinkedUser(transaction, {
          name,
          email,
          password,
          role: 'company',
          roleId: 2,
          defaultPermissions: COMPANY_DEFAULT_PERMS,
        })
      : null;

    const company = await Company.create(
      {
        user_id: accountUser ? accountUser.id : userId,
        name: name.trim(),
        code: code && String(code).trim() ? code.trim().toUpperCase() : null,
        country: country || null,
      },
      { transaction },
    );

    return {
      ...company.get({ plain: true }),
      email: accountUser ? accountUser.email : null,
      role: accountUser ? accountUser.role : null,
      role_id: accountUser ? accountUser.role_id : null,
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
