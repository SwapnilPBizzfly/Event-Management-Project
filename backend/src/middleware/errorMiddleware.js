const { redactSecrets } = require('../utils/log');

function errorHandler(error, _req, res, _next) {
  if (!error.status && error.name !== 'ZodError' && error.code !== 'P2002' && error.code !== 'P2025' && error.code !== 'P2034') console.error(redactSecrets(error));
  if (error.name === 'ZodError') return res.status(400).json({ success: false, message: error.issues[0]?.message || 'Invalid input', errors: error.issues });
  if (error.code === 'P2002') return res.status(409).json({ success: false, message: 'A record with that value already exists' });
  if (error.code === 'P2025') return res.status(404).json({ success: false, message: 'Record not found' });
  if (error.code === 'P2034') return res.status(409).json({ success: false, message: 'The data changed during this request. Please retry.' });
  res.status(error.status || 500).json({ success: false, message: error.status ? error.message : 'Internal server error' });
}
module.exports = { errorHandler };
