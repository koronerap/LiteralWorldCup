const authenticate = require('./authMiddleware');

const adminOnly = (req, res, next) => {
    if (!req.user?.isAdmin) {
        return res.status(403).json({ error: 'Admin access required.' });
    }
    next();
};

// Use as: [authenticate, adminOnly]
module.exports = adminOnly;
