const jwt = require('jsonwebtoken');
const prisma = require('../db');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required.');
}

const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'Access denied. No token provided.' });

    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Access denied. Invalid token format.' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded; // { userId, clubId }
        // Non-blocking: update last active time on every authenticated request
        prisma.$executeRawUnsafe('UPDATE `User` SET lastLoginAt = NOW() WHERE id = ?', decoded.userId).catch(() => { });
        next();
    } catch (error) {
        res.status(401).json({ error: 'Invalid or expired token.' });
    }
};

module.exports = authenticate;
