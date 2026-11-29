'use strict';

function allowRoles(...roles) {
  const accepted = new Set(roles);
  return (req, res, next) => (
    accepted.has(req.user?.role)
      ? next()
      : res.status(403).json({ success: false, message: 'You do not have permission to do that' })
  );
}

module.exports = { allowRoles };
