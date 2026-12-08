const companyService = require('../services/companyService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');

exports.getCompanies = asyncHandler(async (req, res) => {
  const result = await companyService.listCompanies(req.user.id, req.query);
  return sendSuccess(res, result);
});

exports.createCompany = asyncHandler(async (req, res) => {
  const data = await companyService.createCompany(req.user.id, req.body);
  return sendSuccess(res, { message: 'Company created successfully', data }, 201);
});

exports.updateCompany = asyncHandler(async (req, res) => {
  const data = await companyService.updateCompany(req.params.id, req.user.id, req.body);
  return sendSuccess(res, { message: 'Company updated successfully', data });
});

exports.deleteCompany = asyncHandler(async (req, res) => {
  const id = await companyService.deleteCompany(req.params.id, req.user.id);
  return sendSuccess(res, { message: 'Company deleted successfully', id });
});
