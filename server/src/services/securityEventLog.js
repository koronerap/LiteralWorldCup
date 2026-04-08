const crypto = require('crypto');
const prisma = require('../db');

function safeStringify(value) {
    if (value == null) return null;
    try {
        return JSON.stringify(value);
    } catch {
        return JSON.stringify({ error: 'Failed to serialize security event details.' });
    }
}

function normalizeIdentifier(identifier) {
    if (!identifier || typeof identifier !== 'string') return null;

    const trimmed = identifier.trim();
    if (!trimmed) return null;
    if (trimmed.includes('@')) return trimmed.toLowerCase();

    return crypto.createHash('sha256').update(trimmed).digest('hex');
}

async function logSecurityEvent({ eventType, identifier = null, ip = null, userAgent = null, details = null }) {
    if (!eventType) return;

    try {
        await prisma.securityEventLog.create({
            data: {
                eventType,
                identifier: normalizeIdentifier(identifier),
                ip,
                userAgent,
                detailsJson: safeStringify(details)
            }
        });
    } catch (error) {
        console.error('Security event log error:', error);
    }
}

module.exports = { logSecurityEvent, normalizeIdentifier };