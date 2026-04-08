const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');

// GET /api/favorite - List user's favorite clubs
router.get('/', authenticate, async (req, res) => {
    try {
        const favorites = await prisma.favoriteClub.findMany({
            where: { userId: req.user.userId },
            include: { club: { select: { id: true, name: true, points: true } } },
            orderBy: { createdAt: 'desc' }
        });
        res.json(favorites.map(f => f.club));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch favorites.' });
    }
});

// POST /api/favorite/:clubId - Add a favorite
router.post('/:clubId', authenticate, async (req, res) => {
    try {
        const { clubId } = req.params;

        // Can't favorite your own club
        if (clubId === req.user.clubId) {
            return res.status(400).json({ error: "You can't favorite your own club." });
        }

        await prisma.favoriteClub.create({
            data: { userId: req.user.userId, clubId }
        });
        res.json({ message: 'Club added to favorites.' });
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Club already in favorites.' });
        }
        console.error(error);
        res.status(500).json({ error: 'Failed to add favorite.' });
    }
});

// DELETE /api/favorite/:clubId - Remove a favorite
router.delete('/:clubId', authenticate, async (req, res) => {
    try {
        await prisma.favoriteClub.deleteMany({
            where: { userId: req.user.userId, clubId: req.params.clubId }
        });
        res.json({ message: 'Club removed from favorites.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to remove favorite.' });
    }
});

module.exports = router;
