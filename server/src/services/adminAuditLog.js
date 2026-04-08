const prisma = require('../db');

function safeStringify(value) {
    if (value == null) return null;
    try {
        return JSON.stringify(value);
    } catch {
        return JSON.stringify({ error: 'Failed to serialize audit details.' });
    }
}

async function logAdminAction({ adminUserId, action, targetType = null, targetId = null, details = null }) {
    if (!adminUserId || !action) return;

    try {
        await prisma.adminAuditLog.create({
            data: {
                adminUserId,
                action,
                targetType,
                targetId,
                detailsJson: safeStringify(details)
            }
        });
    } catch (error) {
        console.error('Admin audit log error:', error);
    }
}

module.exports = { logAdminAction };