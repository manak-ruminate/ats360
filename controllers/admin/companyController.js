const companyService = require('../../services/companyService');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveRequestId } = require('../../utils/sanitize');
const { sendSuccess } = require('../../utils/response');

exports.getCompanies = asyncHandler(async (req, res) => {
  const result = await companyService.listCompanies(req.user, req.query);
  return sendSuccess(res, result);
});

exports.createCompany = asyncHandler(async (req, res) => {
  const data = await companyService.createCompany(req.user, req.body);
  return sendSuccess(res, { message: 'Company created successfully', data }, 201);
});

exports.updateCompany = asyncHandler(async (req, res) => {
  const id = resolveRequestId(req, ['id', 'company_id'], 'company id');
  const data = await companyService.updateCompany(id, req.user, req.body);
  return sendSuccess(res, { message: 'Company updated successfully', data });
});

exports.deleteCompany = asyncHandler(async (req, res) => {
  const id = await companyService.deleteCompany(req.params.id, req.user);
  return sendSuccess(res, { message: 'Company deleted successfully', id });
});
