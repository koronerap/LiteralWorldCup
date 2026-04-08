const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const adminOnly = require('../middleware/adminMiddleware');
const { endSeason, startNewSeason } = require('../services/seasonScheduler');

// GET /api/season/current - Get current active season
router.get('/current', authenticate, async (req, res) => {
    try {
        let season = await prisma.season.findFirst({
            where: { active: true },
            include: {
                leagues: { select: { id: true, name: true, tier: true } },
                tournaments: { select: { id: true, name: true, type: true, week: true, status: true, winnerName: true } }
            }
        });
        if (!season) {
            season = await startNewSeason();
        }
        res.json(season);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch season.' });
    }
});

// GET /api/season/history - Get all past seasons with records
router.get('/history', authenticate, async (req, res) => {
    try {
        const seasons = await prisma.season.findMany({
            where: { active: false },
            include: {
                records: { orderBy: { rank: 'asc' } }
            },
            orderBy: { number: 'desc' }
        });
        res.json(seasons);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch season history.' });
    }
});

// POST /api/season/end - End current season and start new one (admin action)
router.post('/end', authenticate, adminOnly, async (req, res) => {
    try {
        const currentSeason = await prisma.season.findFirst({ where: { active: true } });
        if (!currentSeason) return res.status(400).json({ error: 'No active season.' });

        await endSeason(currentSeason.id);
        const newSeason = await startNewSeason();

        // Re-trigger scheduling
        const reschedule = req.app.get('scheduleNextMatchCycle');
        if (reschedule) reschedule();

        res.json({ message: `Season ${currentSeason.number} ended. Season ${newSeason.number} started!`, newSeason });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to end season.' });
    }
});

module.exports = router;
