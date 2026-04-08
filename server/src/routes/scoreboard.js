const express = require('express');
const router = express.Router();
const prisma = require('../db');

// GET /api/scoreboard - League standings (current season)
router.get('/', async (req, res) => {
    try {
        const season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) {
            return res.json([]);
        }

        const league = await prisma.league.findFirst({
            where: { seasonId: season.id },
            include: {
                clubs: {
                    include: { club: { select: { id: true, name: true, isBot: true } } },
                    orderBy: [{ points: 'desc' }, { goalsFor: 'desc' }]
                }
            }
        });

        if (!league) {
            return res.json([]);
        }

        const clubs = league.clubs.map(lc => ({
            id: lc.club.id,
            name: lc.club.name,
            isBot: lc.club.isBot,
            points: lc.points,
            wins: lc.wins,
            draws: lc.draws,
            losses: lc.losses,
            goalsFor: lc.goalsFor,
            goalsAg: lc.goalsAg
        }));

        // Sort by points, then goal difference, then goals scored
        clubs.sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const gdA = a.goalsFor - a.goalsAg;
            const gdB = b.goalsFor - b.goalsAg;
            if (gdB !== gdA) return gdB - gdA;
            return b.goalsFor - a.goalsFor;
        });

        res.json(clubs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch scoreboard.' });
    }
});

module.exports = router;
