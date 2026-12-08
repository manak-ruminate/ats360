/**
 * Parse page, limit, offset, and search from Express query params.
 */
const parsePagination = (query = {}, defaultLimit = 15) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.max(1, parseInt(query.limit, 10) || defaultLimit);
  const offset = (page - 1) * limit;
  const search = (query.search || '').trim();
  return { page, limit, offset, search };
};

/**
 * Build standard pagination metadata for list responses.
 */
const buildPaginationMeta = (page, limit, total, countOnPage) => ({
  page,
  limit,
  total,
  hasMore: (page - 1) * limit + countOnPage < total,
});

module.exports = { parsePagination, buildPaginationMeta };
