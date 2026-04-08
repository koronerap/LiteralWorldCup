const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');

const LIVE_DURATION_MS = 10 * 60 * 1000;
const FULL_TIME_SECONDS = 90 * 60;

function buildLiveSnapshot(match, forceFullTime = false) {
    const report = match.matchReport && match.matchReport !== '{}' ? JSON.parse(match.matchReport) : { events: [] };
    const allEvents = report.events || [];
    let totalGameSeconds = 0;

    if (forceFullTime) {
        totalGameSeconds = FULL_TIME_SECONDS;
    } else {
        const elapsed = Math.max(0, Date.now() - new Date(match.liveAt).getTime());
        const progress = Math.min(1, elapsed / LIVE_DURATION_MS);
        totalGameSeconds = Math.min(FULL_TIME_SECONDS, Math.floor(progress * FULL_TIME_SECONDS));
    }

    const gameMinute = Math.floor(totalGameSeconds / 60);
    const gameSecond = totalGameSeconds % 60;
    const visibleEvents = forceFullTime ? allEvents : allEvents.filter(event => event.minute <= gameMinute);
    const homeScore = visibleEvents.filter(event => event.type === 'GOAL' && event.team === 'home').length;
    const awayScore = visibleEvents.filter(event => event.type === 'GOAL' && event.team === 'away').length;

    return {
        ready: true,
        gameMinute,
        gameSecond,
        homeScore,
        awayScore,
        events: visibleEvents,
        activeBoosts: report.activeBoosts || {},
        passiveBoosts: report.passiveBoosts || {},
        homeClub: match.homeClub,
        awayClub: match.awayClub,
        finished: forceFullTime,
    };
}

// GET /api/match/next - Get next scheduled/live match for user's club
router.get('/next', authenticate, async (req, res) => {
    try {
        const clubId = req.user.clubId;
        const nextMatch = await prisma.match.findFirst({
            where: {
                status: { in: ['SCHEDULED', 'LIVE'] },
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
            },
            include: {
                homeClub: { select: { id: true, name: true, isBot: true } },
                awayClub: { select: { id: true, name: true, isBot: true } }
            },
            orderBy: { scheduledAt: 'asc' }
        });
        res.json(nextMatch);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch next match.' });
    }
});

// GET /api/match/favorites - Get matches for user's favorited clubs
router.get('/favorites', authenticate, async (req, res) => {
    try {
        const favorites = await prisma.favoriteClub.findMany({
            where: { userId: req.user.userId },
            select: { clubId: true }
        });
        const clubIds = favorites.map(f => f.clubId);
        if (clubIds.length === 0) return res.json({ fixtures: [], history: [] });

        const [fixtures, history] = await Promise.all([
            prisma.match.findMany({
                where: {
                    status: { in: ['SCHEDULED', 'LIVE'] },
                    OR: [{ homeClubId: { in: clubIds } }, { awayClubId: { in: clubIds } }]
                },
                include: {
                    homeClub: { select: { id: true, name: true, isBot: true } },
                    awayClub: { select: { id: true, name: true, isBot: true } }
                },
                orderBy: { scheduledAt: 'asc' }
            }),
            prisma.match.findMany({
                where: {
                    status: 'PLAYED',
                    OR: [{ homeClubId: { in: clubIds } }, { awayClubId: { in: clubIds } }]
                },
                include: {
                    homeClub: { select: { id: true, name: true, isBot: true } },
                    awayClub: { select: { id: true, name: true, isBot: true } }
                },
                orderBy: { playedAt: 'desc' },
                take: 30
            })
        ]);
        res.json({ fixtures, history });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch favorite matches.' });
    }
});

// GET /api/match/fixtures - Get upcoming scheduled/live matches for user's club
router.get('/fixtures', authenticate, async (req, res) => {
    try {
        const clubId = req.user.clubId;
        const fixtures = await prisma.match.findMany({
            where: {
                status: { in: ['SCHEDULED', 'LIVE'] },
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
            },
            include: {
                homeClub: { select: { id: true, name: true, isBot: true } },
                awayClub: { select: { id: true, name: true, isBot: true } }
            },
            orderBy: { scheduledAt: 'asc' }
        });

        // Include liveAt from any LIVE match for countdown timer
        let liveAt = null;
        const liveMatch = fixtures.find(m => m.status === 'LIVE');
        if (liveMatch) liveAt = liveMatch.liveAt;

        res.json({ fixtures, liveAt });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch fixtures.' });
    }
});

// GET /api/match/history - Get match history for current user's club
router.get('/history', authenticate, async (req, res) => {
    try {
        const matches = await prisma.match.findMany({
            where: {
                status: 'PLAYED',
                OR: [
                    { homeClubId: req.user.clubId },
                    { awayClubId: req.user.clubId }
                ]
            },
            include: {
                homeClub: { select: { id: true, name: true, isBot: true } },
                awayClub: { select: { id: true, name: true, isBot: true } }
            },
            orderBy: { playedAt: 'desc' },
            take: 20
        });

        res.json(matches);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch match history.' });
    }
});

// GET /api/match/h2h - Head to head history
router.get('/h2h', authenticate, async (req, res) => {
    try {
        const { club1, club2 } = req.query;
        if (!club1 || !club2) return res.status(400).json({ error: 'Provide club1 and club2.' });
        const matches = await prisma.match.findMany({
            where: { status: 'PLAYED', OR: [{ homeClubId: club1, awayClubId: club2 }, { homeClubId: club2, awayClubId: club1 }] },
            include: { homeClub: { select: { id: true, name: true, isBot: true } }, awayClub: { select: { id: true, name: true, isBot: true } } },
            orderBy: { playedAt: 'desc' }, take: 10
        });
        res.json(matches);
    } catch (error) { console.error(error); res.status(500).json({ error: 'Failed to fetch h2h.' }); }
});

// GET /api/match/live/:matchId - Progressive live event feed based on elapsed time
// 10 real minutes = 90 game minutes → each real second = 0.15 game minutes
router.get('/live/:matchId', authenticate, async (req, res) => {
    try {
        const match = await prisma.match.findUnique({
            where: { id: req.params.matchId },
            select: {
                id: true, status: true, liveAt: true,
                matchReport: true,
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } }
            }
        });
        if (!match) return res.status(404).json({ error: 'Match not found.' });

        // If match already finished, return full final data so frontend can show the result
        if (match.status === 'PLAYED') {
            const report = match.matchReport && match.matchReport !== '{}' ? JSON.parse(match.matchReport) : null;
            const allEvents = report?.events || [];
            const homeScore = allEvents.filter(e => e.type === 'GOAL' && e.team === 'home').length;
            const awayScore = allEvents.filter(e => e.type === 'GOAL' && e.team === 'away').length;
            return res.json({ ready: true, gameMinute: 90, homeScore, awayScore, events: allEvents, homeClub: match.homeClub, awayClub: match.awayClub, finished: true, motm: report?.motm || null, analysis: report?.analysis || null });
        }

        if (match.status !== 'LIVE') return res.status(400).json({ error: 'Match is not live.' });
        if (!match.matchReport || match.matchReport === '{}') {
            return res.json({ ready: false, gameMinute: 0, homeScore: 0, awayScore: 0, events: [] });
        }

        const elapsed = Date.now() - new Date(match.liveAt).getTime();
        res.json(buildLiveSnapshot(match, elapsed >= LIVE_DURATION_MS));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch live match data.' });
    }
});

// GET /api/match/stats-leaders - Aggregate goals/assists/cards from all PLAYED match reports
router.get('/stats-leaders', authenticate, async (req, res) => {
    try {
        const playedMatches = await prisma.match.findMany({
            where: { status: 'PLAYED' },
            select: { matchReport: true }
        });

        // Aggregate stats per playerId
        const stats = {}; // { playerId: { goals, assists, yellowCards, redCards } }
        for (const match of playedMatches) {
            let report;
            try { report = JSON.parse(match.matchReport); } catch { continue; }
            const events = report.events || [];
            for (const evt of events) {
                if (!evt.playerId) continue;
                if (!stats[evt.playerId]) stats[evt.playerId] = { goals: 0, assists: 0, yellowCards: 0, redCards: 0 };
                if (evt.type === 'GOAL') stats[evt.playerId].goals++;
                if (evt.type === 'YELLOW_CARD' || evt.type === 'SECOND_YELLOW_RED') stats[evt.playerId].yellowCards++;
                if (evt.type === 'RED_CARD' || evt.type === 'SECOND_YELLOW_RED') stats[evt.playerId].redCards++;
                if (evt.assistPlayerId) {
                    if (!stats[evt.assistPlayerId]) stats[evt.assistPlayerId] = { goals: 0, assists: 0, yellowCards: 0, redCards: 0 };
                    stats[evt.assistPlayerId].assists++;
                }
            }
        }

        const playerIds = Object.keys(stats);
        if (playerIds.length === 0) return res.json({ topScorers: [], topAssisters: [], mostBooked: [], mostSentOff: [] });

        const players = await prisma.player.findMany({
            where: { id: { in: playerIds } },
            select: { id: true, firstName: true, lastName: true, position: true, overall: true, clubId: true, club: { select: { name: true } } }
        });
        const playerLookup = Object.fromEntries(players.map(p => [p.id, p]));

        const enriched = playerIds.map(id => ({
            playerId: id,
            player: playerLookup[id] || null,
            ...stats[id]
        })).filter(e => e.player);

        const top = (arr, key, limit = 10) =>
            [...arr].sort((a, b) => b[key] - a[key]).filter(e => e[key] > 0).slice(0, limit);

        res.json({
            topScorers: top(enriched, 'goals'),
            topAssisters: top(enriched, 'assists'),
            mostBooked: top(enriched, 'yellowCards'),
            mostSentOff: top(enriched, 'redCards'),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch stats.' });
    }
});

// GET /api/match/watch/:matchId - Public live match feed (no auth required)
// Returns same progressive data as /live/:matchId but accessible without login
router.get('/watch/:matchId', async (req, res) => {
    try {
        const match = await prisma.match.findUnique({
            where: { id: req.params.matchId },
            select: {
                id: true, status: true, liveAt: true,
                homeScore: true, awayScore: true,
                matchReport: true, scheduledAt: true,
                stage: true, matchDay: true,
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } }
            }
        });
        if (!match) return res.status(404).json({ error: 'Match not found.' });

        if (match.status === 'SCHEDULED') {
            return res.json({ status: 'SCHEDULED', scheduledAt: match.scheduledAt, homeClub: match.homeClub, awayClub: match.awayClub, stage: match.stage, matchDay: match.matchDay });
        }

        if (match.status === 'PLAYED') {
            const report = match.matchReport && match.matchReport !== '{}' ? JSON.parse(match.matchReport) : null;
            const allEvents = report?.events || [];
            return res.json({ status: 'PLAYED', gameMinute: 90, homeScore: match.homeScore, awayScore: match.awayScore, events: allEvents, homeClub: match.homeClub, awayClub: match.awayClub, stage: match.stage, matchDay: match.matchDay, finished: true, motm: report?.motm || null, analysis: report?.analysis || null });
        }

        if (match.status === 'LIVE') {
            if (!match.matchReport || match.matchReport === '{}') {
                return res.json({ status: 'LIVE', ready: false, gameMinute: 0, homeScore: 0, awayScore: 0, events: [], homeClub: match.homeClub, awayClub: match.awayClub });
            }
            const elapsed = Date.now() - new Date(match.liveAt).getTime();
            const forceFullTime = elapsed >= LIVE_DURATION_MS;
            const snapshot = buildLiveSnapshot(match, forceFullTime);
            return res.json({ status: forceFullTime ? 'PLAYED' : 'LIVE', ...snapshot, stage: match.stage, matchDay: match.matchDay });
        }

        res.status(400).json({ error: 'Unknown match status.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch match data.' });
    }
});

// GET /api/match/:id - Get specific match detail
router.get('/:id', authenticate, async (req, res) => {
    try {
        const match = await prisma.match.findUnique({
            where: { id: req.params.id },
            include: {
                homeClub: { select: { id: true, name: true, isBot: true } },
                awayClub: { select: { id: true, name: true, isBot: true } }
            }
        });

        if (!match) return res.status(404).json({ error: 'Match not found.' });

        // If match is LIVE, hide score and report
        if (match.status === 'LIVE') {
            return res.json({
                ...match,
                homeScore: null,
                awayScore: null,
                matchReport: { events: [] }
            });
        }

        res.json({ ...match, matchReport: JSON.parse(match.matchReport) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch match.' });
    }
});


// POST /api/match/:id/live-boost
router.post('/:id/live-boost', authenticate, async (req, res) => {
    try {
        const { type, gameMinute } = req.body;
        const matchId = req.params.id;
        const clubId = req.user.clubId;

        const match = await prisma.match.findUnique({
            where: { id: matchId }
        });

        if (!match || match.status !== 'LIVE') return res.json({ success: false });
        if (match.homeClubId !== clubId && match.awayClubId !== clubId) return res.json({ success: false });

        const isHome = match.homeClubId === clubId;
        const opTeam = isHome ? 'away' : 'home';
        const myTeam = isHome ? 'home' : 'away';

        if (!match.matchReport || match.matchReport === '{}') return res.json({ success: false });
        const report = JSON.parse(match.matchReport);

        let modified = false;

        if (type === 'passive') {
            if (!report.passiveBoosts) report.passiveBoosts = {};
            if (!report.passiveBoosts[myTeam]) {
                report.passiveBoosts[myTeam] = true;
                // Legacy compat
                if (!report.passiveBoostApplied) report.passiveBoostApplied = true;
                modified = true;
                // Give 15% advantage by altering upcoming events
                report.events = report.events.map(e => {
                    if (e.minute >= gameMinute && e.type === 'GOAL' && e.team === opTeam) {
                        if (Math.random() < 0.15) { e.type = 'SAVE'; modified = true; }
                    }
                    if (e.minute >= gameMinute && e.type === 'SAVE' && e.team === myTeam) {
                        if (Math.random() < 0.15) { e.type = 'GOAL'; modified = true; }
                    }
                    return e;
                });
            }
        }
        else if (type === 'active') {
            if (!report.activeBoosts) report.activeBoosts = {};
            // Server-side cooldown: 5 game-minutes between boosts
            const lastBoost = report.activeBoosts[myTeam];
            if (lastBoost !== undefined && gameMinute < lastBoost + 5) {
                return res.json({ success: false, reason: 'cooldown' });
            }
            report.activeBoosts[myTeam] = gameMinute;
            modified = true;

            // Find the NEXT event
            const nextEventIndex = report.events.findIndex(e => e.minute >= gameMinute);
            if (nextEventIndex !== -1) {
                const e = report.events[nextEventIndex];
                if (e.team === opTeam && ['GOAL', 'PENALTY_MISS', 'SAVE'].includes(e.type)) {
                    if (Math.random() < 0.25) {
                        e.type = e.type === 'GOAL' ? 'SAVE' : 'FOUL';
                        modified = true;
                    }
                } else if (e.team === myTeam && ['SAVE', 'YELLOW_CARD', 'FOUL'].includes(e.type)) {
                    if (Math.random() < 0.25) {
                        e.type = 'GOAL';
                        modified = true;
                    }
                }
            }
        }

        if (modified) {
            let newHome = 0;
            let newAway = 0;
            report.events.forEach(e => {
                if (e.type === 'GOAL') {
                    if (e.team === 'home') newHome++;
                    if (e.team === 'away') newAway++;
                }
            });
            report.homeScore = newHome;
            report.awayScore = newAway;

            await prisma.match.update({
                where: { id: matchId },
                data: { matchReport: JSON.stringify(report) }
            });
        }
        res.json({ success: true, modified });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: 'Boost failed' });
    }
});

// POST /api/match/:id/predict - Submit prediction
router.post('/:id/predict', authenticate, async (req, res) => {
    try {
        const { predHome, predAway } = req.body;
        if (predHome == null || predAway == null || predHome < 0 || predAway < 0) {
            return res.status(400).json({ error: 'Invalid prediction.' });
        }
        const match = await prisma.match.findUnique({ where: { id: req.params.id } });
        if (!match || match.status !== 'SCHEDULED') return res.status(400).json({ error: 'Can only predict scheduled matches.' });
        if (match.homeClubId === req.user.clubId || match.awayClubId === req.user.clubId) {
            return res.status(400).json({ error: 'Cannot predict your own match.' });
        }
        const prediction = await prisma.matchPrediction.upsert({
            where: { userId_matchId: { userId: req.user.userId, matchId: req.params.id } },
            create: { userId: req.user.userId, matchId: req.params.id, predHome: parseInt(predHome), predAway: parseInt(predAway) },
            update: { predHome: parseInt(predHome), predAway: parseInt(predAway) }
        });
        res.json(prediction);
    } catch (error) { console.error(error); res.status(500).json({ error: 'Failed to submit prediction.' }); }
});

// GET /api/match/:id/prediction - Get user's prediction for a match
router.get('/:id/prediction', authenticate, async (req, res) => {
    try {
        const prediction = await prisma.matchPrediction.findUnique({
            where: { userId_matchId: { userId: req.user.userId, matchId: req.params.id } }
        });
        res.json(prediction);
    } catch (error) { console.error(error); res.status(500).json({ error: 'Failed to fetch prediction.' }); }
});

module.exports = router;
