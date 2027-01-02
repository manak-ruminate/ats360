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
 * Check whether an item matches a partial case-insensitive search string across field keys or getter functions.
 */
const matchesSearchQuery = (item, search, extractors = []) => {
  const needle = String(search || '').trim().toLowerCase();
  if (!needle) return true;
  return extractors.some(ext => {
    const val = typeof ext === 'function' ? ext(item) : item?.[ext];
    if (val === null || val === undefined) return false;
    return String(val).toLowerCase().includes(needle);
  });
};

/**
 * Filter an array of decrypted records using partial case-insensitive search.
 */
const filterBySearch = (items, search, extractors = []) => {
  const needle = String(search || '').trim().toLowerCase();
  if (!needle) return items;
  return items.filter(item => matchesSearchQuery(item, needle, extractors));
};

/**
 * Filter and paginate an in-memory array using query.search, query.page, and query.limit.
 */
const paginateArray = (items, query = {}, matchFields = [], defaultLimit = 15) => {
  const { page, limit, offset, search } = parsePagination(query, defaultLimit);
  const filtered = filterBySearch(items, search, matchFields);

  const data = filtered.slice(offset, offset + limit);
  return {
    data,
    pagination: buildPaginationMeta(page, limit, filtered.length, data.length),
  };
};

module.exports = {
  parsePagination,
  buildPaginationMeta,
  paginateArray,
  matchesSearchQuery,
  filterBySearch,
};
