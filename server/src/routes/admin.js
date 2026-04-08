const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const adminOnly = require('../middleware/adminMiddleware');
const { adminLimiter } = require('../middleware/rateLimit');
const { generateFixtures, startMatchDay, runDailyMatches, finishMatches, preCalculateMatch } = require('../services/matchEngine');
const { generatePlayerForRarity, calculatePlayerValue } = require('../services/playerGenerator');
const { startNewSeason, endSeason, postMatchProcessing, processSeasonDay, generateSwissRound, recalculateAllLeagueStandings, getSeasonDay, repairCupBots } = require('../services/seasonScheduler');
const { logAdminAction } = require('../services/adminAuditLog');
const { listActiveIpBlocks, unblockIp } = require('../middleware/ipProtection');

// All routes require auth + admin
router.use(authenticate, adminOnly, adminLimiter);

function requireAdminConfirmation(req, res, expectedAction) {
    const providedAction = req.body?.confirmAction || req.headers['x-admin-confirm'];
    if (providedAction !== expectedAction) {
        res.status(400).json({ error: 'Confirmation required for this admin action.' });
        return false;
    }
    return true;
}

function buildAuditMeta(req, details) {
    return {
        ...details,
        ip: req.ip,
        userAgent: req.get('user-agent') || null,
    };
}

// GET /api/admin/stats - Dashboard stats
router.get('/stats', async (req, res) => {
    try {
        const [users, clubs, bots, matches, scheduled, live] = await Promise.all([
            prisma.user.count(),
            prisma.club.count({ where: { isBot: false } }),
            prisma.club.count({ where: { isBot: true } }),
            prisma.match.count({ where: { status: 'PLAYED' } }),
            prisma.match.count({ where: { status: 'SCHEDULED' } }),
            prisma.match.count({ where: { status: 'LIVE' } })
        ]);
        // Get when matches went live (for countdown)
        let liveAt = null;
        if (live > 0) {
            const liveMatch = await prisma.match.findFirst({
                where: { status: 'LIVE' },
                select: { liveAt: true },
                orderBy: { liveAt: 'asc' }
            });
            liveAt = liveMatch?.liveAt || null;
        }
        res.json({ users, clubs, bots, matches, scheduled, live, liveAt });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch stats.' });
    }
});

router.get('/audit-logs', async (req, res) => {
    try {
        const logs = await prisma.adminAuditLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: 100
        });

        res.json(logs.map((log) => ({
            ...log,
            details: log.detailsJson ? JSON.parse(log.detailsJson) : null
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch audit logs.' });
    }
});

router.get('/security-events', async (req, res) => {
    try {
        const events = await prisma.securityEventLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: 100
        });

        res.json(events.map((event) => ({
            ...event,
            details: event.detailsJson ? JSON.parse(event.detailsJson) : null
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch security events.' });
    }
});

router.get('/blocked-ips', async (req, res) => {
    try {
        const entries = await listActiveIpBlocks();
        res.json(entries.map((entry) => ({
            ip: entry.ip,
            reason: entry.reason || null,
            blockedUntil: new Date(entry.blockedUntil).toISOString(),
            remainingMs: entry.remainingMs,
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch blocked IPs.' });
    }
});

router.delete('/blocked-ips/:ip', async (req, res) => {
    try {
        const ip = decodeURIComponent(req.params.ip || '');
        if (!ip) {
            return res.status(400).json({ error: 'IP is required.' });
        }

        const removed = await unblockIp(ip);
        if (!removed) {
            return res.status(404).json({ error: 'Blocked IP not found.' });
        }

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'unblock-ip',
            targetType: 'ip-address',
            targetId: ip,
            details: buildAuditMeta(req, { ipAddress: ip })
        });

        res.json({ message: 'IP block removed.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to unblock IP.' });
    }
});

// POST /api/admin/generate-fixtures - Generate fixtures with random scheduling
router.post('/generate-fixtures', async (req, res) => {
    try {
        const fixtures = await generateFixtures();
        const scheduledAt = fixtures.length > 0 ? fixtures[0].scheduledAt : null;
        // Re-trigger dynamic cycle so the server knows about the new schedule
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'generate-fixtures',
            targetType: 'match-fixtures',
            details: buildAuditMeta(req, { count: fixtures.length, scheduledAt })
        });
        res.json({ message: `${fixtures.length} fixtures generated.${scheduledAt ? ` Scheduled for ${new Date(scheduledAt).toISOString()}` : ''}`, count: fixtures.length });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to generate fixtures.' });
    }
});

// POST /api/admin/start-matches - Mark all scheduled matches as LIVE
router.post('/start-matches', async (req, res) => {
    try {
        const result = await startMatchDay();
        // Start Socket.io live broadcast for all LIVE matches
        if (result.started > 0) {
            const broadcast = req.app.get('startLiveBroadcast');
            if (broadcast) broadcast();
        }
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'start-matches',
            targetType: 'live-matches',
            details: buildAuditMeta(req, { started: result.started })
        });
        res.json({ message: `${result.started} matches are now LIVE.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to start matches.' });
    }
});

// POST /api/admin/matches/:id/start - Start a single SCHEDULED match immediately
router.post('/matches/:id/start', authenticate, adminOnly, async (req, res) => {
    try {
        const match = await prisma.match.findUnique({ where: { id: req.params.id } });
        if (!match) return res.status(404).json({ error: 'Match not found.' });
        if (match.status !== 'SCHEDULED') return res.status(400).json({ error: 'Only SCHEDULED matches can be started.' });

        const now = new Date();
        await prisma.match.update({ where: { id: match.id }, data: { status: 'LIVE', liveAt: now } });
        await preCalculateMatch(match.id);

        const broadcast = req.app.get('startLiveBroadcast');
        if (broadcast) broadcast();

        const io = req.app.get('io');
        if (io) io.emit('match-status-change', { type: 'started' });

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'start-single-match',
            targetType: 'match',
            details: buildAuditMeta(req, { matchId: match.id })
        });
        res.json({ message: 'Match is now LIVE.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to start match.' });
    }
});

// POST /api/admin/finish-matches - Simulate all LIVE matches + update standings
router.post('/finish-matches', async (req, res) => {
    try {
        const result = await finishMatches();
        await postMatchProcessing();  // always update standings & advance tournament rounds
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'finish-matches',
            targetType: 'live-matches',
            details: buildAuditMeta(req, { finished: result.finished })
        });
        res.json({ message: `${result.finished} matches finished. Standings updated.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to finish matches.' });
    }
});

// POST /api/admin/run-daily - Generate fixtures + simulate matches
router.post('/run-daily', async (req, res) => {
    try {
        const matches = await runDailyMatches();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'run-daily',
            targetType: 'match-day',
            details: buildAuditMeta(req, { count: matches.length })
        });
        res.json({ message: `${matches.length} matches simulated.`, count: matches.length });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to run daily matches.' });
    }
});

// GET /api/admin/users - List all users
router.get('/users', async (req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true, email: true, isAdmin: true, createdAt: true,
                referredById: true, emailVerified: true,
                club: { select: { id: true, name: true, points: true, isBot: false } }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Fetch lastLoginAt via raw SQL (may not be in Prisma client yet)
        let loginMap = {};
        try {
            const rows = await prisma.$queryRawUnsafe('SELECT id, lastLoginAt, createdAt FROM `User`');
            rows.forEach(r => { loginMap[r.id] = r.lastLoginAt ?? r.createdAt ?? null; });
        } catch (_) { }

        const referrerIds = [...new Set(users.map(u => u.referredById).filter(Boolean))];
        const referrers = referrerIds.length > 0
            ? await prisma.user.findMany({ where: { id: { in: referrerIds } }, select: { id: true, email: true } })
            : [];
        const referrerMap = Object.fromEntries(referrers.map(r => [r.id, r.email]));

        res.json(users.map(u => ({
            ...u,
            lastLoginAt: loginMap[u.id] ?? null,
            referredByEmail: u.referredById ? (referrerMap[u.referredById] ?? null) : null,
        })).sort((a, b) => {
            // Sort by lastLoginAt desc, nulls last
            if (!a.lastLoginAt && !b.lastLoginAt) return 0;
            if (!a.lastLoginAt) return 1;
            if (!b.lastLoginAt) return -1;
            return new Date(b.lastLoginAt) - new Date(a.lastLoginAt);
        }));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch users.' });
    }
});

// DELETE /api/admin/users/:id - Delete a user and all associated data
router.delete('/users/:id', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'delete-user')) return;
        const { id } = req.params;

        if (id === req.user.userId) {
            return res.status(400).json({ error: 'You cannot delete your own account.' });
        }

        const user = await prisma.user.findUnique({
            where: { id },
            include: { club: { select: { id: true } } }
        });
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (user.isAdmin) return res.status(400).json({ error: 'Cannot delete admin accounts.' });

        const clubId = user.club?.id ?? null;

        if (clubId) {
            const players = await prisma.player.findMany({ where: { clubId }, select: { id: true } });
            const playerIds = players.map(p => p.id);

            const matches = await prisma.match.findMany({
                where: { OR: [{ homeClubId: clubId }, { awayClubId: clubId }] },
                select: { id: true }
            });
            const matchIds = matches.map(m => m.id);

            await prisma.$transaction([
                // Clean up match-related data first
                prisma.matchPrediction.deleteMany({ where: { matchId: { in: matchIds } } }),
                prisma.betSelection.deleteMany({ where: { matchId: { in: matchIds } } }),
                prisma.match.deleteMany({ where: { id: { in: matchIds } } }),
                // Clean up player-related data
                prisma.transferListing.deleteMany({ where: { playerId: { in: playerIds } } }),
                prisma.player.deleteMany({ where: { clubId } }),
                // Clean up club-related data (these have FK to Club without cascade)
                prisma.leagueClub.deleteMany({ where: { clubId } }),
                prisma.tournamentParticipant.deleteMany({ where: { clubId } }),
                prisma.tacticalSupport.deleteMany({ where: { clubId } }),
                prisma.favoriteClub.deleteMany({ where: { OR: [{ userId: id }, { clubId }] } }),
                // Delete club
                prisma.club.delete({ where: { id: clubId } }),
                // Clean up user-level data
                prisma.newsRead.deleteMany({ where: { userId: id } }),
                prisma.matchPrediction.deleteMany({ where: { userId: id } }),
                // Delete user (cascades Bet + BetSelection)
                prisma.user.delete({ where: { id } }),
            ]);
        } else {
            await prisma.$transaction([
                prisma.favoriteClub.deleteMany({ where: { userId: id } }),
                prisma.newsRead.deleteMany({ where: { userId: id } }),
                prisma.matchPrediction.deleteMany({ where: { userId: id } }),
                prisma.user.delete({ where: { id } }),
            ]);
        }

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'delete-user',
            targetType: 'user',
            targetId: id,
            details: buildAuditMeta(req, { clubId })
        });

        res.json({ message: 'User deleted successfully.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to delete user.' });
    }
});

// DELETE /api/admin/reset-matches - Delete all matches and reset club stats
router.delete('/reset-matches', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'reset-matches')) return;
        await prisma.match.deleteMany();
        await prisma.matchPrediction.deleteMany();
        await prisma.club.updateMany({
            data: { points: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAg: 0 }
        });
        await prisma.player.updateMany({ data: { morale: 50, form: 50 } });
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'reset-matches',
            targetType: 'match-system',
            details: buildAuditMeta(req, null)
        });
        res.json({ message: 'All matches deleted and club stats reset.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to reset matches.' });
    }
});

// DELETE /api/admin/reset-bots - Delete all bot clubs and their players
router.delete('/reset-bots', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'reset-bots')) return;
        const botClubs = await prisma.club.findMany({ where: { isBot: true }, select: { id: true } });
        const botIds = botClubs.map(c => c.id);

        // Delete matches involving bots
        await prisma.match.deleteMany({
            where: { OR: [{ homeClubId: { in: botIds } }, { awayClubId: { in: botIds } }] }
        });
        // Delete bot players
        await prisma.player.deleteMany({ where: { clubId: { in: botIds } } });
        // Delete bot clubs
        await prisma.club.deleteMany({ where: { isBot: true } });

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'reset-bots',
            targetType: 'bot-clubs',
            details: buildAuditMeta(req, { count: botIds.length })
        });

        res.json({ message: `${botIds.length} bot clubs deleted.`, count: botIds.length });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to reset bots.' });
    }
});

// POST /api/admin/scout-demo - Generate a player of forced rarity (no cost)
const RARITY_RANGES = {
    Common: { min: 0, max: 44 },
    Uncommon: { min: 45, max: 54 },
    Rare: { min: 55, max: 64 },
    Epic: { min: 65, max: 74 },
    Legendary: { min: 75, max: 100 },
};
router.post('/scout-demo', async (req, res) => {
    try {
        const { rarity, position } = req.body;
        // Accept both 'legendary' and 'Legendary' formats
        const normalizedRarity = rarity ? rarity.charAt(0).toUpperCase() + rarity.slice(1).toLowerCase() : '';
        const range = RARITY_RANGES[normalizedRarity];
        if (!range) return res.status(400).json({ error: 'Invalid rarity. Use: Common, Uncommon, Rare, Epic, Legendary' });
        const validPositions = ['GK', 'DEF', 'MID', 'ATT'];
        if (position && !validPositions.includes(position)) return res.status(400).json({ error: 'Invalid position.' });
        const player = generatePlayerForRarity(position || null, range.min, range.max);
        player.value = calculatePlayerValue(player);
        res.json({ player });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Scout demo failed.' });
    }
});

// POST /api/admin/start-season - Force start a new season
router.post('/start-season', async (req, res) => {
    try {
        const { seasonNumber } = req.body;
        const overrideNumber = seasonNumber ? parseInt(seasonNumber, 10) : null;
        const season = await startNewSeason(overrideNumber);
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'start-season',
            targetType: 'season',
            targetId: season.id,
            details: buildAuditMeta(req, { seasonNumber: season.number, overrideNumber })
        });
        res.json({ message: `Season ${season.number} started!`, season });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: error.message || 'Failed to start season.' });
    }
});

// POST /api/admin/end-season - Force end current season
router.post('/end-season', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'end-season')) return;
        const current = await prisma.season.findFirst({ where: { active: true } });
        if (!current) return res.status(400).json({ error: 'No active season.' });
        await endSeason(current.id);
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'end-season',
            targetType: 'season',
            targetId: current.id,
            details: buildAuditMeta(req, { seasonNumber: current.number })
        });
        res.json({ message: `Season ${current.number} ended.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to end season.' });
    }
});

// POST /api/admin/finish-matches-v2 - Finish live matches + post-processing
router.post('/finish-matches-v2', async (req, res) => {
    try {
        const result = await finishMatches();
        await postMatchProcessing();
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'finish-matches-v2',
            targetType: 'live-matches',
            details: buildAuditMeta(req, { finished: result.finished })
        });
        res.json({ message: `${result.finished} matches finished with tournament processing.` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to finish matches.' });
    }
});

// Helper: delete matches (and their bet/prediction children) matching a where clause
async function deleteMatchesCascade(where) {
    const ids = (await prisma.match.findMany({ where, select: { id: true } })).map(m => m.id);
    if (ids.length === 0) return 0;
    await prisma.tacticalSupport.deleteMany({ where: { matchId: { in: ids } } });
    await prisma.betSelection.deleteMany({ where: { matchId: { in: ids } } });
    await prisma.matchPrediction.deleteMany({ where: { matchId: { in: ids } } });
    const result = await prisma.match.deleteMany({ where: { id: { in: ids } } });
    return result.count;
}

async function refundAndDeleteBetsForMatches(matchIds) {
    const selections = await prisma.betSelection.findMany({
        where: { matchId: { in: matchIds } },
        select: { betId: true }
    });
    const betIds = [...new Set(selections.map((selection) => selection.betId))];
    if (betIds.length === 0) return 0;

    const bets = await prisma.bet.findMany({
        where: { id: { in: betIds }, status: 'PENDING' },
        select: { id: true, userId: true, stake: true }
    });

    await prisma.$transaction(async (tx) => {
        for (const bet of bets) {
            await tx.club.updateMany({
                where: { userId: bet.userId },
                data: { balance: { increment: bet.stake } }
            });
        }

        await tx.bet.deleteMany({ where: { id: { in: betIds } } });
    });

    return betIds.length;
}

function parseScheduledMatchDate(value) {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'INVALID_DATE';
    return parsed;
}

async function hasClubTimeConflict({ matchId, scheduledAt, clubIds }) {
    if (!scheduledAt || !Array.isArray(clubIds) || clubIds.length === 0) return false;

    const conflictCount = await prisma.match.count({
        where: {
            id: { not: matchId },
            status: { in: ['SCHEDULED', 'LIVE'] },
            scheduledAt,
            OR: [
                { homeClubId: { in: clubIds } },
                { awayClubId: { in: clubIds } }
            ]
        }
    });

    return conflictCount > 0;
}

// DELETE /api/admin/scheduled-matches - Delete ALL SCHEDULED matches (cascade FK)
router.delete('/scheduled-matches', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'delete-scheduled')) return;
        const count = await deleteMatchesCascade({ status: 'SCHEDULED' });
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'delete-scheduled',
            targetType: 'matches',
            details: buildAuditMeta(req, { count })
        });
        res.json({ message: `${count} scheduled matches deleted.`, count });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to delete scheduled matches.' });
    }
});

// DELETE /api/admin/scheduled-matches-legacy - Delete only old-style SCHEDULED matches (no leagueId, no tournamentId)
router.delete('/scheduled-matches-legacy', async (req, res) => {
    try {
        if (!requireAdminConfirmation(req, res, 'delete-legacy-scheduled')) return;
        const count = await deleteMatchesCascade({ status: 'SCHEDULED', leagueId: null, tournamentId: null });
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'delete-legacy-scheduled',
            targetType: 'matches',
            details: buildAuditMeta(req, { count })
        });
        res.json({ message: `${count} legacy scheduled matches deleted.`, count });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to delete legacy scheduled matches.' });
    }
});

// POST /api/admin/generate-league-round - Generate next unplayed Swiss league round
router.post('/generate-league-round', async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.status(400).json({ error: 'No active season.' });

        // Find the first day (from today onward) that has no league fixtures at all
        const league = await prisma.league.findFirst({ where: { seasonId: season.id } });
        let targetDay = getSeasonDay(season);
        if (league) {
            while (targetDay <= 28) {
                const existing = await prisma.match.count({
                    where: { leagueId: league.id, matchDay: targetDay, status: { in: ['SCHEDULED', 'LIVE', 'PLAYED'] } }
                });
                if (existing === 0) break;
                targetDay++;
            }
        }
        if (targetDay > 28) return res.json({ message: 'Season complete — no more league rounds to generate.', count: 0, day: targetDay });

        const matches = await generateSwissRound(season, targetDay);
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'generate-league-round',
            targetType: 'season',
            targetId: season.id,
            details: buildAuditMeta(req, { day: targetDay, count: matches.length })
        });
        res.json({
            message: matches.length > 0
                ? `${matches.length} league matches created for Day ${targetDay}.`
                : `Day ${targetDay} already has league fixtures — skipped.`,
            count: matches.length, day: targetDay
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to generate league round.' });
    }
});

// POST /api/admin/recalculate-standings - Recalculate league standings from scratch
router.post('/recalculate-standings', async (req, res) => {
    try {
        const result = await recalculateAllLeagueStandings();
        if (result.error) return res.status(400).json({ error: result.error });
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'recalculate-standings',
            targetType: 'league-standings',
            details: buildAuditMeta(req, result)
        });
        res.json({ message: `Standings recalculated from ${result.recalculated} played league matches.`, ...result });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to recalculate standings.' });
    }
});

// POST /api/admin/post-match-processing - Manually run post-match processing (extended 24h window)
router.post('/post-match-processing', async (req, res) => {
    try {
        await postMatchProcessing();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'post-match-processing',
            targetType: 'match-system',
            details: buildAuditMeta(req, null)
        });
        res.json({ message: 'Post-match processing complete. Standings and tournament rounds updated.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Post-match processing failed.' });
    }
});

// POST /api/admin/repair-weekend-cup - Re-run season-day processing to recover a missed cup start
router.post('/repair-weekend-cup', async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.status(400).json({ error: 'No active season.' });

        const result = await processSeasonDay(season);
        const cups = await prisma.tournament.findMany({
            where: { seasonId: season.id, type: 'CUP' },
            select: { id: true, name: true, week: true, status: true, winnerName: true },
            orderBy: { week: 'asc' }
        });

        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'repair-weekend-cup',
            targetType: 'season',
            targetId: season.id,
            details: buildAuditMeta(req, { result, cups: cups.map((cup) => ({ week: cup.week, status: cup.status, name: cup.name })) })
        });

        const startedCup = cups.find((cup) => cup.status === 'ACTIVE');
        res.json({
            message: startedCup
                ? `Weekend cup repair complete. ${startedCup.name} is now ACTIVE.`
                : `Weekend cup repair checked the season day. Result: ${result}.`,
            result,
            cups,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Weekend cup repair failed.' });
    }
});

// POST /api/admin/repair-cup-bots - Replace bots with real clubs in active cups
router.post('/repair-cup-bots', async (req, res) => {
    try {
        const result = await repairCupBots();
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();
        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'repair-cup-bots',
            targetType: 'tournament',
            details: buildAuditMeta(req, result)
        });
        res.json({ message: `Replaced ${result.repaired} bot(s) with real clubs in active cups.`, ...result });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Cup bot repair failed.' });
    }
});

router.get('/clubs', async (req, res) => {
    try {
        const clubs = await prisma.club.findMany({
            select: { id: true, name: true, isBot: true },
            orderBy: { name: 'asc' }
        });
        res.json(clubs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch clubs.' });
    }
});

router.get('/matches', async (req, res) => {
    try {
        const status = typeof req.query.status === 'string' && req.query.status.trim() ? req.query.status.trim().toUpperCase() : 'SCHEDULED';
        const matches = await prisma.match.findMany({
            where: { status },
            include: {
                homeClub: { select: { id: true, name: true, isBot: true } },
                awayClub: { select: { id: true, name: true, isBot: true } },
                tournament: { select: { id: true, name: true, type: true } },
                league: { select: { id: true, name: true } }
            },
            orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
            take: 150
        });
        res.json(matches);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch matches.' });
    }
});

router.put('/matches/:id/teams', async (req, res) => {
    try {
        const matchId = req.params.id;
        const { homeClubId, awayClubId, scheduledAt } = req.body;

        const match = await prisma.match.findUnique({ where: { id: matchId } });
        if (!match) return res.status(404).json({ error: 'Match not found.' });
        if (match.status !== 'SCHEDULED') return res.status(400).json({ error: 'Only scheduled matches can be edited.' });

        const nextHomeClubId = homeClubId || match.homeClubId;
        const nextAwayClubId = awayClubId || match.awayClubId;
        if (!nextHomeClubId || !nextAwayClubId || nextHomeClubId === nextAwayClubId) {
            return res.status(400).json({ error: 'Provide two different clubs.' });
        }

        const parsedScheduledAt = parseScheduledMatchDate(scheduledAt);
        if (parsedScheduledAt === 'INVALID_DATE') {
            return res.status(400).json({ error: 'Provide a valid kickoff date.' });
        }
        const nextScheduledAt = parsedScheduledAt === undefined ? match.scheduledAt : parsedScheduledAt;

        const clubs = await prisma.club.findMany({ where: { id: { in: [nextHomeClubId, nextAwayClubId] } }, select: { id: true, name: true } });
        if (clubs.length !== 2) return res.status(400).json({ error: 'One or more clubs were not found.' });

        const teamsChanged = nextHomeClubId !== match.homeClubId || nextAwayClubId !== match.awayClubId;
        const kickoffChanged = (() => {
            const currentTime = match.scheduledAt ? new Date(match.scheduledAt).getTime() : null;
            const nextTime = nextScheduledAt ? new Date(nextScheduledAt).getTime() : null;
            return currentTime !== nextTime;
        })();

        if (!teamsChanged && !kickoffChanged) {
            return res.json({ message: 'No match changes were submitted.' });
        }

        const hasConflict = await hasClubTimeConflict({
            matchId,
            scheduledAt: nextScheduledAt,
            clubIds: [nextHomeClubId, nextAwayClubId]
        });
        if (hasConflict) {
            return res.status(400).json({ error: 'One of the selected clubs already has a match in that time slot.' });
        }

        let refundedBets = 0;
        const operations = [];

        if (teamsChanged) {
            refundedBets = await refundAndDeleteBetsForMatches([matchId]);
            operations.push(prisma.tacticalSupport.deleteMany({ where: { matchId } }));
            operations.push(prisma.matchPrediction.deleteMany({ where: { matchId } }));
        }

        operations.push(prisma.match.update({
            where: { id: matchId },
            data: {
                homeClubId: nextHomeClubId,
                awayClubId: nextAwayClubId,
                scheduledAt: nextScheduledAt,
                homeScore: 0,
                awayScore: 0,
                liveAt: null,
                matchReport: '{}'
            }
        }));

        await prisma.$transaction(operations);

        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'update-match-details',
            targetType: 'match',
            targetId: matchId,
            details: buildAuditMeta(req, {
                previousHomeClubId: match.homeClubId,
                previousAwayClubId: match.awayClubId,
                nextHomeClubId,
                nextAwayClubId,
                previousScheduledAt: match.scheduledAt,
                nextScheduledAt,
                refundedBets
            })
        });

        const message = teamsChanged
            ? `Match updated.${refundedBets > 0 ? ` Refunded ${refundedBets} pending bets.` : ''}`
            : 'Match kickoff updated.';
        res.json({ message });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to update match details.' });
    }
});

router.delete('/matches/:id', async (req, res) => {
    try {
        const matchId = req.params.id;
        const match = await prisma.match.findUnique({ where: { id: matchId } });
        if (!match) return res.status(404).json({ error: 'Match not found.' });
        if (match.status !== 'SCHEDULED') return res.status(400).json({ error: 'Only scheduled matches can be deleted from the match manager.' });

        const refundedBets = await refundAndDeleteBetsForMatches([matchId]);
        await prisma.$transaction([
            prisma.tacticalSupport.deleteMany({ where: { matchId } }),
            prisma.matchPrediction.deleteMany({ where: { matchId } }),
            prisma.betSelection.deleteMany({ where: { matchId } }),
            prisma.match.delete({ where: { id: matchId } })
        ]);

        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'delete-match',
            targetType: 'match',
            targetId: matchId,
            details: buildAuditMeta(req, { refundedBets, scheduledAt: match.scheduledAt })
        });

        res.json({ message: `Match deleted.${refundedBets > 0 ? ` Refunded ${refundedBets} pending bets.` : ''}` });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to delete match.' });
    }
});

// GET /api/admin/season-status - Detailed season + match state
router.get('/season-status', async (req, res) => {
    try {
        const season = await prisma.season.findFirst({
            where: { active: true },
            include: { leagues: { include: { clubs: { select: { clubId: true, points: true, wins: true, draws: true, losses: true, goalsFor: true, goalsAg: true, club: { select: { name: true } } } } } } }
        });
        if (!season) return res.json({ active: false });

        const day = getSeasonDay(season);
        const week = Math.ceil(day / 7);
        const dayDate = new Date(season.startedAt);
        dayDate.setUTCDate(dayDate.getUTCDate() + day - 1);
        const rawDay = dayDate.getUTCDay();
        const dayInWeek = rawDay === 0 ? 7 : rawDay;

        const [scheduled, live, played, leagueMatches, cupMatches, majorMatches] = await Promise.all([
            prisma.match.count({ where: { status: 'SCHEDULED' } }),
            prisma.match.count({ where: { status: 'LIVE' } }),
            prisma.match.count({ where: { status: 'PLAYED' } }),
            prisma.match.count({ where: { leagueId: { not: null } } }),
            prisma.match.count({ where: { stage: { not: 'LEAGUE' }, tournamentId: { not: null } } }),
            prisma.match.count({ where: { stage: { in: ['GROUP', 'QF', 'SF', 'FINAL', 'THIRD'] } } }),
        ]);

        const nextMatch = await prisma.match.findFirst({ where: { status: 'SCHEDULED' }, orderBy: { scheduledAt: 'asc' }, select: { scheduledAt: true, stage: true, leagueId: true, tournamentId: true } });

        const standings = season.leagues[0]?.clubs.map(lc => ({
            name: lc.club.name, pts: lc.points,
            w: lc.wins, d: lc.draws, l: lc.losses,
            gf: lc.goalsFor, ga: lc.goalsAg
        })).sort((a, b) => b.pts - a.pts) || [];

        res.json({ active: true, seasonNumber: season.number, day, week, dayInWeek, startedAt: season.startedAt, scheduled, live, played, leagueMatches, cupMatches, majorMatches, nextMatch, standings });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch season status.' });
    }
});

// GET /api/admin/maintenance - Get current maintenance mode state
router.get('/maintenance', authenticate, adminOnly, (req, res) => {
    res.json({ maintenance: req.app.get('maintenanceMode') === true });
});

// POST /api/admin/maintenance - Enable or disable maintenance mode
router.post('/maintenance', authenticate, adminOnly, (req, res) => {
    const { enabled } = req.body;
    req.app.set('maintenanceMode', !!enabled);
    logAdminAction({
        adminUserId: req.user.userId,
        action: 'maintenance-toggle',
        targetType: 'maintenance-mode',
        details: buildAuditMeta(req, { enabled: !!enabled })
    });
    res.json({ maintenance: !!enabled, message: enabled ? 'Maintenance mode ON.' : 'Maintenance mode OFF.' });
});

// GET /api/admin/clubs/:clubId/matches - Get all matches for a club
router.get('/clubs/:clubId/matches', async (req, res) => {
    try {
        const { clubId } = req.params;
        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: { id: true, name: true }
        });
        if (!club) return res.status(404).json({ error: 'Club not found.' });

        const matches = await prisma.match.findMany({
            where: {
                status: 'PLAYED',
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
            },
            select: {
                id: true, homeClubId: true, awayClubId: true,
                homeScore: true, awayScore: true, matchReport: true,
                playedAt: true, leagueId: true, tournamentId: true,
                stage: true, matchDay: true, extraTime: true,
                penaltyHome: true, penaltyAway: true,
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } },
            },
            orderBy: { playedAt: 'desc' },
        });

        let wins = 0, draws = 0, losses = 0, goalsFor = 0, goalsAg = 0;
        const result = matches.map(match => {
            const isHome = match.homeClubId === clubId;
            const scored = isHome ? match.homeScore : match.awayScore;
            const conceded = isHome ? match.awayScore : match.homeScore;
            goalsFor += scored;
            goalsAg += conceded;
            if (scored > conceded) wins++;
            else if (scored < conceded) losses++;
            else draws++;

            let report;
            try { report = JSON.parse(match.matchReport || '{}'); } catch { report = {}; }

            return {
                matchId: match.id,
                homeClub: match.homeClub,
                awayClub: match.awayClub,
                homeScore: match.homeScore,
                awayScore: match.awayScore,
                playedAt: match.playedAt,
                matchType: match.leagueId ? 'league' : match.tournamentId ? 'tournament' : 'friendly',
                stage: match.stage,
                matchDay: match.matchDay,
                extraTime: match.extraTime,
                penaltyHome: match.penaltyHome,
                penaltyAway: match.penaltyAway,
                result: scored > conceded ? 'W' : scored < conceded ? 'L' : 'D',
                motm: report.motm || null,
                analysis: report.analysis || null,
            };
        });

        res.json({ club, matches: result, total: result.length, stats: { wins, draws, losses, goalsFor, goalsAg } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch club match history.' });
    }
});

module.exports = router;

// POST /api/admin/schedule-match - Schedule a new match
router.post('/schedule-match', authenticate, adminOnly, async (req, res) => {
    try {
        const { homeClubId, awayClubId, type, scheduledAt } = req.body;
        if (!homeClubId || !awayClubId || !scheduledAt) return res.status(400).json({ error: 'Missing required fields' });
        if (homeClubId === awayClubId) return res.status(400).json({ error: 'Home and away clubs must be different' });

        let leagueId = null;
        let tournamentId = null;
        if (type === 'League') {
            const season = await prisma.season.findFirst({ where: { status: 'ACTIVE' } });
            if (!season) return res.status(400).json({ error: 'No active season found for League match' });
            leagueId = season.id;
        } else if (type === 'Tournament') {
            const tournament = await prisma.tournament.findFirst({ where: { status: 'ONGOING' } });
            if (!tournament) return res.status(400).json({ error: 'No active tournament found' });
            tournamentId = tournament.id;
        }

        const match = await prisma.match.create({
            data: {
                homeClubId,
                awayClubId,
                leagueId,
                tournamentId,
                scheduledAt: new Date(scheduledAt),
                status: 'SCHEDULED',
                matchReport: '{}'
            }
        });

        logAdminAction({
            adminUserId: req.user.userId,
            action: 'schedule-match',
            targetType: 'match',
            details: buildAuditMeta(req, { type, matchId: match.id })
        });
        res.json({ message: 'Match scheduled successfully', match });
    } catch (err) {
        console.error('Schedule Match Error:', err);
        res.status(500).json({ error: 'Failed to schedule match' });
    }
});

module.exports = router;
