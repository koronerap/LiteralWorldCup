const prisma = require('../db');
const { logSecurityEvent } = require('../services/securityEventLog');

const DEFAULT_STRIKE_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_BLOCK_DURATION_MS = 15 * 60 * 1000;
const blockedIpStore = new Map();
const abuseStrikeStore = new Map();

function safeStringify(value) {
    if (value == null) return null;
    try {
        return JSON.stringify(value);
    } catch {
        return JSON.stringify({ error: 'Failed to serialize IP block details.' });
    }
}

function getClientIp(req) {
    if (!req) return 'unknown';

    const forwardedFor = req.headers?.['x-forwarded-for'];
    if (typeof forwardedFor === 'string' && forwardedFor.trim()) {
        return forwardedFor.split(',')[0].trim();
    }

    return req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress || 'unknown';
}

function clearExpiredIpState(ip, now = Date.now()) {
    const blockedEntry = blockedIpStore.get(ip);
    if (blockedEntry && blockedEntry.blockedUntil <= now) {
        blockedIpStore.delete(ip);
    }

    const abuseEntry = abuseStrikeStore.get(ip);
    if (abuseEntry && abuseEntry.windowEndsAt <= now) {
        abuseStrikeStore.delete(ip);
    }
}

function getMemoryBlockedUntil(ip) {
    if (!ip) return null;
    clearExpiredIpState(ip);
    return blockedIpStore.get(ip)?.blockedUntil || null;
}

async function persistIpBlock(ip, blockedUntil, reason = null, details = null) {
    if (!ip || !blockedUntil) return;

    try {
        await prisma.ipBlock.upsert({
            where: { ip },
            update: {
                blockedUntil: new Date(blockedUntil),
                reason,
                detailsJson: safeStringify(details),
            },
            create: {
                ip,
                blockedUntil: new Date(blockedUntil),
                reason,
                detailsJson: safeStringify(details),
            },
        });
    } catch (error) {
        console.error('IP block persistence error:', error);
    }
}

async function getBlockedUntil(ip) {
    if (!ip) return null;

    const memoryBlockedUntil = getMemoryBlockedUntil(ip);
    if (memoryBlockedUntil) return memoryBlockedUntil;

    try {
        const record = await prisma.ipBlock.findUnique({ where: { ip } });
        if (!record) return null;

        const blockedUntil = new Date(record.blockedUntil).getTime();
        if (blockedUntil <= Date.now()) {
            await prisma.ipBlock.delete({ where: { ip } }).catch(() => { });
            return null;
        }

        blockedIpStore.set(ip, { blockedUntil });
        return blockedUntil;
    } catch (error) {
        console.error('IP block lookup error:', error);
        return null;
    }
}

async function isIpBlocked(ip) {
    return Boolean(await getBlockedUntil(ip));
}

async function listActiveIpBlocks() {
    const now = new Date();

    try {
        await prisma.ipBlock.deleteMany({ where: { blockedUntil: { lte: now } } });
        const records = await prisma.ipBlock.findMany({
            where: { blockedUntil: { gt: now } },
            orderBy: { blockedUntil: 'desc' },
            take: 200,
        });

        return records.map((record) => {
            const blockedUntil = new Date(record.blockedUntil).getTime();
            blockedIpStore.set(record.ip, { blockedUntil });

            return {
                ip: record.ip,
                reason: record.reason,
                blockedUntil,
                remainingMs: blockedUntil - Date.now(),
            };
        });
    } catch (error) {
        console.error('Active IP block list error:', error);
        return [];
    }
}

async function unblockIp(ip) {
    if (!ip) return false;

    const hadBlock = blockedIpStore.delete(ip);
    abuseStrikeStore.delete(ip);

    try {
        await prisma.ipBlock.delete({ where: { ip } });
        return true;
    } catch (error) {
        if (error?.code === 'P2025') {
            return hadBlock;
        }

        console.error('IP unblock error:', error);
        return hadBlock;
    }
}

function blockIp(ip, { eventType = 'ip-temporarily-blocked', durationMs = DEFAULT_BLOCK_DURATION_MS, userAgent = null, details = null } = {}) {
    if (!ip) return null;

    const now = Date.now();
    clearExpiredIpState(ip, now);
    const existingBlockedUntil = blockedIpStore.get(ip)?.blockedUntil || 0;
    const blockedUntil = Math.max(existingBlockedUntil, now + durationMs);
    blockedIpStore.set(ip, { blockedUntil });
    void persistIpBlock(ip, blockedUntil, eventType, details);

    void logSecurityEvent({
        eventType,
        ip,
        userAgent,
        details: {
            ...details,
            blockedUntil: new Date(blockedUntil).toISOString(),
        },
    });

    return blockedUntil;
}

function registerAbuse({
    ip,
    eventType,
    userAgent = null,
    details = null,
    strikeThreshold = 3,
    strikeWindowMs = DEFAULT_STRIKE_WINDOW_MS,
    blockDurationMs = DEFAULT_BLOCK_DURATION_MS,
}) {
    if (!ip) {
        return { blocked: false, blockedNow: false, blockedUntil: null, strikeCount: 0 };
    }

    const now = Date.now();
    clearExpiredIpState(ip, now);

    const existingStrikeEntry = abuseStrikeStore.get(ip);
    let strikeEntry;
    if (!existingStrikeEntry) {
        strikeEntry = { count: 1, windowEndsAt: now + strikeWindowMs };
    } else {
        strikeEntry = {
            count: existingStrikeEntry.count + 1,
            windowEndsAt: existingStrikeEntry.windowEndsAt,
        };
    }
    abuseStrikeStore.set(ip, strikeEntry);

    void logSecurityEvent({
        eventType,
        ip,
        userAgent,
        details: {
            ...details,
            strikeCount: strikeEntry.count,
            strikeWindowEndsAt: new Date(strikeEntry.windowEndsAt).toISOString(),
        },
    });

    if (strikeEntry.count < strikeThreshold) {
        return {
            blocked: false,
            blockedNow: false,
            blockedUntil: null,
            strikeCount: strikeEntry.count,
        };
    }

    const blockedUntil = blockIp(ip, {
        eventType: `${eventType}-ip-blocked`,
        durationMs: blockDurationMs,
        userAgent,
        details,
    });

    abuseStrikeStore.delete(ip);

    return {
        blocked: true,
        blockedNow: true,
        blockedUntil,
        strikeCount: strikeEntry.count,
    };
}

async function enforceIpBlock(req, res, next) {
    const ip = getClientIp(req);
    const blockedUntil = await getBlockedUntil(ip);
    if (!blockedUntil) return next();

    return res.status(429).json({
        error: 'Too many abusive requests. Please try again later.',
        blockedUntil: new Date(blockedUntil).toISOString(),
    });
}

module.exports = {
    getClientIp,
    getBlockedUntil,
    isIpBlocked,
    listActiveIpBlocks,
    blockIp,
    unblockIp,
    registerAbuse,
    enforceIpBlock,
};