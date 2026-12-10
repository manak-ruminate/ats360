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
const buildPaginationMeta = (page, limit, total, countOnPage) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasMore = (page - 1) * limit + countOnPage < total;
  return {
    page,
    limit,
    total,
    totalPages,
    hasMore,
    nextPage: hasMore ? page + 1 : null,
    prevPage: page > 1 ? page - 1 : null,
  };
};

/**
 * Filter and paginate an in-memory array using query.search, query.page, and query.limit.
 */
const paginateArray = (items, query = {}, matchFields = [], defaultLimit = 15) => {
  const { page, limit, offset, search } = parsePagination(query, defaultLimit);
  const needle = search.toLowerCase();

  const filtered = needle
    ? items.filter(item => matchFields.some(field => String(item[field] || '').toLowerCase().includes(needle)))
    : items;

  const data = filtered.slice(offset, offset + limit);
  return {
    data,
    pagination: buildPaginationMeta(page, limit, filtered.length, data.length),
  };
};

module.exports = { parsePagination, buildPaginationMeta, paginateArray };
