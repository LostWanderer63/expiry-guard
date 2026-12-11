const { ValidationError, UniqueConstraintError } = require('sequelize');
const multer = require('multer');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof UniqueConstraintError) {
    return res.status(409).json({ message: 'That already exists.' });
  }
  if (err instanceof ValidationError) {
    const message = err.errors.map((e) => e.message).join(' ');
    return res.status(400).json({ message });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'That file is too big.' : err.message;
    return res.status(400).json({ message });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'The request body is not valid JSON.' });
  }

  const status = err.status || 500;
  if (!err.status) console.error(err);
  res.status(status).json({
    message: status >= 500 && !err.status ? 'Something went wrong on the server.' : err.message,
  });
}

module.exports = errorHandler;
