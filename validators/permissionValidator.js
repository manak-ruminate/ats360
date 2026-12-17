const resolveUserId = req => req.params?.userId ?? req.body?.user_id ?? req.query?.user_id;

exports.validateUpsertPermission = req => {
  const userId = resolveUserId(req);
  if (!Number.isInteger(Number(userId)) || Number(userId) <= 0) {
    return 'Valid user_id is required';
  }
  return null;
};
