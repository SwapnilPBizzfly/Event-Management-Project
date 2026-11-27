function allowRoles(...roles) { return (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ success: false, message: 'You do not have permission to do that' }); }
module.exports = { allowRoles };
