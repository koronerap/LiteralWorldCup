const rateLimit = require('express-rate-limit');
const { getClientIp, registerAbuse } = require('./ipProtection');

const ipKeyGenerator = typeof rateLimit.ipKeyGenerator === 'function'
    ? rateLimit.ipKeyGenerator
    : (ip) => ip;

function buildLimiter(windowMs, max, message, options = {}) {
    const {
        limiterName = 'api',
        strikeThreshold = 3,
        blockDurationMs = 15 * 60 * 1000,
        ...rateLimitOptions
    } = options;

    return rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: message },
        skipSuccessfulRequests: false,
        keyGenerator: (req) => ipKeyGenerator(req.ip),
        handler: (req, res, _next, rateLimitContext) => {
            const blockedResult = registerAbuse({
                ip: getClientIp(req),
                eventType: `rate-limit-${limiterName}`,
                userAgent: req.get('user-agent') || null,
                details: {
                    method: req.method,
                    path: req.originalUrl,
                    limiterName,
                    limit: rateLimitContext.limit,
                    windowMs,
                },
                strikeThreshold,
                blockDurationMs,
            });

            return res.status(rateLimitContext.statusCode).json({
                error: blockedResult.blocked
                    ? 'Too many abusive requests. Please try again later.'
                    : message,
                blockedUntil: blockedResult.blockedUntil
                    ? new Date(blockedResult.blockedUntil).toISOString()
                    : undefined,
            });
        },
        ...rateLimitOptions,
    });
}

const globalApiLimiter = buildLimiter(5 * 60 * 1000, 600, 'Too many API requests. Please try again later.', {
    limiterName: 'global-api',
    strikeThreshold: 3,
    blockDurationMs: 10 * 60 * 1000,
});
const loginLimiter = buildLimiter(15 * 60 * 1000, 10, 'Too many login attempts. Please try again later.', {
    limiterName: 'login',
});
const registerLimiter = buildLimiter(30 * 60 * 1000, 5, 'Too many registration attempts. Please try again later.', {
    limiterName: 'register',
});
const verificationLimiter = buildLimiter(30 * 60 * 1000, 6, 'Too many verification requests. Please try again later.', {
    limiterName: 'verification',
});
const passwordResetLimiter = buildLimiter(30 * 60 * 1000, 5, 'Too many password reset attempts. Please try again later.', {
    limiterName: 'password-reset',
});
const adminLimiter = buildLimiter(5 * 60 * 1000, 120, 'Too many admin requests. Please slow down.', {
    limiterName: 'admin',
    strikeThreshold: 2,
    blockDurationMs: 20 * 60 * 1000,
});

module.exports = {
    globalApiLimiter,
    loginLimiter,
    registerLimiter,
    verificationLimiter,
    passwordResetLimiter,
    adminLimiter,
};