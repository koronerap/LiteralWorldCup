const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const { getSeasonScheduleInfo } = require('../services/seasonScheduler');

// GET /api/tournament/season - Current season schedule info
router.get('/season', authenticate, async (req, res) => {
    try {
        const info = await getSeasonScheduleInfo();
        res.json(info || { active: false });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch season info.' });
    }
});

// GET /api/tournament/my-league - User's league standings
router.get('/my-league', authenticate, async (req, res) => {
    try {
        const clubId = req.user.clubId;
        if (!clubId) return res.json(null);

        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.json(null);

        // Find user's league
        const leagueClub = await prisma.leagueClub.findFirst({
            where: { clubId },
            include: { league: true }
        });
        if (!leagueClub) return res.json(null);

        const standings = await prisma.leagueClub.findMany({
            where: { leagueId: leagueClub.leagueId },
            include: { club: { select: { id: true, name: true, isBot: true } } },
            orderBy: [{ points: 'desc' }, { goalsFor: 'desc' }]
        });

        // Sort properly (points, GD, GF)
        standings.sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const gdA = a.goalsFor - a.goalsAg;
            const gdB = b.goalsFor - b.goalsAg;
            if (gdB !== gdA) return gdB - gdA;
            return b.goalsFor - a.goalsFor;
        });

        res.json({
            league: leagueClub.league,
            standings: standings.map((s, i) => ({
                rank: i + 1,
                clubId: s.clubId,
                clubName: s.club.name,
                isBot: s.club.isBot,
                points: s.points,
                wins: s.wins,
                draws: s.draws,
                losses: s.losses,
                goalsFor: s.goalsFor,
                goalsAg: s.goalsAg,
                gd: s.goalsFor - s.goalsAg,
                qualified: i < 4 // Top 4 qualify for Major
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch league standings.' });
    }
});

// GET /api/tournament/leagues - All leagues for current season
router.get('/leagues', authenticate, async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.json([]);

        const leagues = await prisma.league.findMany({
            where: { seasonId: season.id },
            include: {
                clubs: {
                    include: { club: { select: { id: true, name: true, isBot: true } } },
                    orderBy: [{ points: 'desc' }, { goalsFor: 'desc' }]
                }
            },
            orderBy: { tier: 'asc' }
        });

        res.json(leagues.map(league => ({
            id: league.id,
            name: league.name,
            tier: league.tier,
            standings: league.clubs
                .sort((a, b) => {
                    if (b.points !== a.points) return b.points - a.points;
                    return (b.goalsFor - b.goalsAg) - (a.goalsFor - a.goalsAg);
                })
                .map((s, i) => ({
                    rank: i + 1,
                    clubId: s.clubId,
                    clubName: s.club.name,
                    isBot: s.club.isBot,
                    points: s.points,
                    wins: s.wins,
                    draws: s.draws,
                    losses: s.losses,
                    goalsFor: s.goalsFor,
                    goalsAg: s.goalsAg,
                    gd: s.goalsFor - s.goalsAg
                }))
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch leagues.' });
    }
});

// GET /api/tournament/league/:id - Specific league standings
router.get('/league/:id', authenticate, async (req, res) => {
    try {
        const league = await prisma.league.findUnique({
            where: { id: req.params.id },
            include: {
                clubs: {
                    include: { club: { select: { id: true, name: true, isBot: true } } }
                }
            }
        });
        if (!league) return res.status(404).json({ error: 'League not found.' });

        const standings = [...league.clubs].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            return (b.goalsFor - b.goalsAg) - (a.goalsFor - a.goalsAg);
        });

        res.json({
            id: league.id,
            name: league.name,
            tier: league.tier,
            standings: standings.map((s, i) => ({
                rank: i + 1,
                clubId: s.clubId,
                clubName: s.club.name,
                isBot: s.club.isBot,
                points: s.points,
                wins: s.wins,
                draws: s.draws,
                losses: s.losses,
                goalsFor: s.goalsFor,
                goalsAg: s.goalsAg,
                gd: s.goalsFor - s.goalsAg
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch league.' });
    }
});

// GET /api/tournament/cups - All cups for current season
router.get('/cups', authenticate, async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.json([]);

        const cups = await prisma.tournament.findMany({
            where: { seasonId: season.id, type: 'CUP' },
            orderBy: { week: 'asc' }
        });

        res.json(cups.map(c => ({
            id: c.id,
            name: c.name,
            week: c.week,
            status: c.status,
            winnerId: c.winnerId,
            winnerName: c.winnerName,
            prizePool: c.prizePool,
            createdAt: c.createdAt
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch cups.' });
    }
});

// GET /api/tournament/cup/:id - Cup bracket/results
router.get('/cup/:id', authenticate, async (req, res) => {
    try {
        const tournament = await prisma.tournament.findUnique({
            where: { id: req.params.id },
            include: {
                participants: {
                    include: { club: { select: { id: true, name: true, isBot: true } } },
                    orderBy: { seed: 'asc' }
                },
                matches: {
                    include: {
                        homeClub: { select: { id: true, name: true } },
                        awayClub: { select: { id: true, name: true } }
                    },
                    orderBy: [{ stage: 'asc' }, { scheduledAt: 'asc' }]
                }
            }
        });
        if (!tournament) return res.status(404).json({ error: 'Tournament not found.' });

        // Group matches by stage
        const stageOrder = ['RO64', 'RO32', 'RO16', 'QF', 'SF', 'FINAL'];
        const bracket = {};
        for (const stage of stageOrder) {
            const stageMatches = tournament.matches.filter(m => m.stage === stage);
            if (stageMatches.length > 0) {
                bracket[stage] = stageMatches.map(m => ({
                    id: m.id,
                    homeClub: m.homeClub,
                    awayClub: m.awayClub,
                    homeScore: m.status === 'PLAYED' ? m.homeScore : null,
                    awayScore: m.status === 'PLAYED' ? m.awayScore : null,
                    penaltyHome: m.penaltyHome,
                    penaltyAway: m.penaltyAway,
                    extraTime: m.extraTime,
                    status: m.status,
                    scheduledAt: m.scheduledAt
                }));
            }
        }

        res.json({
            id: tournament.id,
            name: tournament.name,
            type: tournament.type,
            week: tournament.week,
            status: tournament.status,
            winnerId: tournament.winnerId,
            winnerName: tournament.winnerName,
            prizePool: tournament.prizePool,
            participants: tournament.participants.map(p => ({
                clubId: p.clubId,
                clubName: p.clubName,
                isBot: p.club.isBot,
                seed: p.seed,
                eliminated: p.eliminated
            })),
            bracket
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch cup.' });
    }
});

// GET /api/tournament/major - Current/latest major tournament
router.get('/major', authenticate, async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) return res.json(null);

        const major = await prisma.tournament.findFirst({
            where: { seasonId: season.id, type: 'MAJOR' },
            include: {
                participants: {
                    include: { club: { select: { id: true, name: true, isBot: true } } },
                    orderBy: { seed: 'asc' }
                },
                matches: {
                    include: {
                        homeClub: { select: { id: true, name: true } },
                        awayClub: { select: { id: true, name: true } }
                    },
                    orderBy: [{ scheduledAt: 'asc' }]
                }
            }
        });
        if (!major) return res.json(null);

        // Build group standings
        const groups = {};
        for (const p of major.participants) {
            if (!p.groupLetter) continue;
            if (!groups[p.groupLetter]) groups[p.groupLetter] = [];
            groups[p.groupLetter].push({
                clubId: p.clubId,
                clubName: p.clubName,
                isBot: p.club.isBot,
                points: p.groupPoints,
                wins: p.groupWins,
                draws: p.groupDraws,
                losses: p.groupLosses,
                gf: p.groupGF,
                ga: p.groupGA,
                gd: p.groupGF - p.groupGA,
                eliminated: p.eliminated
            });
        }
        // Sort each group
        for (const letter in groups) {
            groups[letter].sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                if (b.gd !== a.gd) return b.gd - a.gd;
                return b.gf - a.gf;
            });
        }

        // Group matches by stage
        const stageOrder = ['GROUP', 'QF', 'SF', 'THIRD', 'FINAL'];
        const bracket = {};
        for (const stage of stageOrder) {
            const stageMatches = major.matches.filter(m => m.stage === stage);
            if (stageMatches.length > 0) {
                bracket[stage] = stageMatches.map(m => ({
                    id: m.id,
                    homeClub: m.homeClub,
                    awayClub: m.awayClub,
                    homeScore: m.status === 'PLAYED' ? m.homeScore : null,
                    awayScore: m.status === 'PLAYED' ? m.awayScore : null,
                    penaltyHome: m.penaltyHome,
                    penaltyAway: m.penaltyAway,
                    extraTime: m.extraTime,
                    status: m.status,
                    scheduledAt: m.scheduledAt,
                    matchDay: m.matchDay
                }));
            }
        }

        res.json({
            id: major.id,
            name: major.name,
            status: major.status,
            winnerId: major.winnerId,
            winnerName: major.winnerName,
            prizePool: major.prizePool,
            groups,
            bracket
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch major.' });
    }
});

// GET /api/tournament/hall-of-fame - All-time champions
router.get('/hall-of-fame', authenticate, async (req, res) => {
    try {
        const records = await prisma.hallOfFame.findMany({
            orderBy: [{ achievedAt: 'desc' }]
        });
        res.json(records);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch hall of fame.' });
    }
});

module.exports = router;
