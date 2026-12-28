const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

/**
 * Run a downstream Express middleware/handler chain with the authenticated user's ID in async context.
 */
const runWithUser = (userId, fn) => {
  const numericId = Number(userId);
  const store = Number.isInteger(numericId) && numericId > 0 ? { userId: numericId } : null;
  return storage.run(store, fn);
};

/**
 * Get the authenticated user's ID from the current async request context, or null if outside a protected request.
 */
const getCurrentUserId = () => storage.getStore()?.userId ?? null;

module.exports = { runWithUser, getCurrentUserId };
