const { z } = require('zod');
function uuidParam(name) {
  return (req, res, next) => {
    if (!z.string().uuid().safeParse(req.params[name]).success) return res.status(400).json({ success: false, message: `Invalid ${name}` });
    next();
  };
}
module.exports = { uuidParam };
