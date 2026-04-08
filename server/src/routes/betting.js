const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');

function computeOdds(homeAvgOvr, awayAvgOvr) {
    const h = homeAvgOvr || 60;
    const a = awayAvgOvr || 60;

    // A more realistic rating translation (exponent base)
    const homeStr = Math.pow(1.06, h) * 1.15; // 15% home advantage
    const awayStr = Math.pow(1.06, a);
    // Draw probability usually drops if teams are very uneven, 
    // so we peg it to the weaker team's strength x some factor, or geometric mean.
    const drawStr = Math.sqrt(homeStr * awayStr) * 0.55;

    const total = homeStr + awayStr + drawStr;
    const pHome = homeStr / total;
    const pDraw = drawStr / total;
    const pAway = awayStr / total;

    // Apply bookmaker overround (margin). Overround > 1 means odds are lower than fair.
    const overround = 1.08; // 8% house edge

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const homeOdds = clamp(1 / (pHome * overround), 1.05, 25.0);
    const drawOdds = clamp(1 / (pDraw * overround), 1.5, 15.0);
    const awayOdds = clamp(1 / (pAway * overround), 1.05, 25.0);

    return {
        home: parseFloat(homeOdds.toFixed(2)),
        draw: parseFloat(drawOdds.toFixed(2)),
        away: parseFloat(awayOdds.toFixed(2))
    };
}

function computeFixtureOdds(match) {
    const homeRated = (match.homeClub?.players || []).slice(0, 11);
    const awayRated = (match.awayClub?.players || []).slice(0, 11);
    const homeAvg = homeRated.length > 0 ? Math.round(homeRated.reduce((sum, player) => sum + player.overall, 0) / homeRated.length) : 60;
    const awayAvg = awayRated.length > 0 ? Math.round(awayRated.reduce((sum, player) => sum + player.overall, 0) / awayRated.length) : 60;
    return computeOdds(homeAvg, awayAvg);
}

// GET /api/betting/fixtures — SCHEDULED matches with odds
router.get('/fixtures', authenticate, async (req, res) => {
    try {
        const matches = await prisma.match.findMany({
            where: { status: 'SCHEDULED' },
            include: {
                homeClub: { include: { players: { orderBy: { overall: 'desc' } } } },
                awayClub: { include: { players: { orderBy: { overall: 'desc' } } } }
            },
            orderBy: { scheduledAt: 'asc' }
        });

        const fixtures = matches.map(m => {
            return {
                id: m.id,
                homeClubId: m.homeClubId,
                homeClubName: m.homeClub.name,
                awayClubId: m.awayClubId,
                awayClubName: m.awayClub.name,
                scheduledAt: m.scheduledAt,
                odds: computeFixtureOdds(m)
            };
        });

        res.json(fixtures);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// POST /api/betting/place — place a coupon bet
router.post('/place', authenticate, async (req, res) => {
    try {
        const { selections, stake } = req.body;
        const parsedStake = Number.parseInt(stake, 10);

        if (!Array.isArray(selections) || selections.length < 1 || selections.length > 10) {
            return res.status(400).json({ error: 'Coupon must have 1-10 selections' });
        }
        if (!Number.isInteger(parsedStake) || parsedStake < 5000) {
            return res.status(400).json({ error: 'Minimum stake is $5,000' });
        }

        const userId = req.user.userId;
        const clubId = req.user.clubId;

        // Validate all matches exist and are still SCHEDULED
        const matchIds = selections.map(s => s.matchId);
        const uniqueIds = [...new Set(matchIds)];
        if (uniqueIds.length !== matchIds.length) {
            return res.status(400).json({ error: 'Duplicate matches in coupon' });
        }

        for (const sel of selections) {
            if (!['home', 'draw', 'away'].includes(sel.prediction)) {
                return res.status(400).json({ error: 'Invalid prediction value' });
            }
        }

        const result = await prisma.$transaction(async (tx) => {
            const club = await tx.club.findUnique({ where: { id: clubId } });
            if (!club) {
                const error = new Error('Club not found');
                error.status = 404;
                throw error;
            }

            const matches = await tx.match.findMany({
                where: { id: { in: uniqueIds }, status: 'SCHEDULED' },
                include: {
                    homeClub: { include: { players: { orderBy: { overall: 'desc' } } } },
                    awayClub: { include: { players: { orderBy: { overall: 'desc' } } } }
                }
            });
            if (matches.length !== uniqueIds.length) {
                const error = new Error('One or more matches are no longer scheduled');
                error.status = 400;
                throw error;
            }

            if (clubId) {
                const ownMatch = matches.find(match => match.homeClubId === clubId || match.awayClubId === clubId);
                if (ownMatch) {
                    const error = new Error('You cannot bet on your own matches.');
                    error.status = 400;
                    throw error;
                }
            }

            const matchMap = Object.fromEntries(matches.map(match => [match.id, match]));
            const authoritativeSelections = selections.map(selection => {
                const match = matchMap[selection.matchId];
                const odds = computeFixtureOdds(match)[selection.prediction];
                return {
                    matchId: selection.matchId,
                    homeClubName: match.homeClub.name,
                    awayClubName: match.awayClub.name,
                    prediction: selection.prediction,
                    odds
                };
            });

            const totalOdds = parseFloat(authoritativeSelections.reduce((acc, selection) => acc * selection.odds, 1).toFixed(2));
            const potentialWin = Math.floor(parsedStake * totalOdds);

            const debit = await tx.club.updateMany({
                where: { id: clubId, balance: { gte: parsedStake } },
                data: { balance: { decrement: parsedStake } }
            });
            if (debit.count !== 1) {
                const error = new Error('Insufficient funds');
                error.status = 400;
                throw error;
            }

            const bet = await tx.bet.create({
                data: {
                    userId,
                    stake: parsedStake,
                    totalOdds,
                    potentialWin,
                    selections: { create: authoritativeSelections }
                },
                include: { selections: true }
            });

            return { bet, newBalance: club.balance - parsedStake };
        });

        res.json(result);
    } catch (err) {
        console.error(err);
        res.status(err.status || 500).json({ error: err.message || 'Server error' });
    }
});

// GET /api/betting/my-bets — user's bet history
router.get('/my-bets', authenticate, async (req, res) => {
    try {
        const userId = req.user.userId; const bets = await prisma.bet.findMany({
            where: { userId },
            include: {
                selections: {
                    include: {
                        match: {
                            include: { homeClub: true, awayClub: true }
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(bets);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

module.exports = router;
