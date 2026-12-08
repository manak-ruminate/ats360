const AppError = require('../errors/AppError');
const validate = validatorFn => async (req, res, next) => {
  try {
    const result = await validatorFn(req);
    if (typeof result === 'string' && result.length > 0) {
      return next(new AppError(result, 400));
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { validate };
