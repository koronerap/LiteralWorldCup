const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const { calculatePlayerValue } = require('../services/playerGenerator');

// POST /api/transfer/list - List a player for sale
router.post('/list', authenticate, async (req, res) => {
    try {
        const { playerId, askingPrice } = req.body;
        const parsedAskingPrice = Number.parseInt(askingPrice, 10);

        if (!playerId || !Number.isInteger(parsedAskingPrice)) {
            return res.status(400).json({ error: 'Provide playerId and askingPrice.' });
        }

        const listing = await prisma.$transaction(async (tx) => {
            const players = await tx.$queryRawUnsafe(
                'SELECT `id`, `clubId`, `firstName`, `lastName`, `age`, `position`, `strength`, `speed`, `shooting`, `passing`, `defending`, `goalkeeping`, `overall` FROM `Player` WHERE `id` = ? FOR UPDATE',
                playerId
            );
            const player = players?.[0];
            if (!player) {
                const error = new Error('Player not found.');
                error.status = 404;
                throw error;
            }
            if (player.clubId !== req.user.clubId) {
                const error = new Error('You can only sell your own players.');
                error.status = 403;
                throw error;
            }

            const existing = await tx.transferListing.findFirst({
                where: { playerId, status: 'ACTIVE' }
            });
            if (existing) {
                const error = new Error('Player is already on the market.');
                error.status = 400;
                throw error;
            }

            const marketValue = calculatePlayerValue(player);
            const minAskingPrice = Math.max(1000, Math.floor(marketValue * 0.5));
            const maxAskingPrice = Math.max(minAskingPrice, Math.floor(marketValue * 2));
            if (parsedAskingPrice < minAskingPrice || parsedAskingPrice > maxAskingPrice) {
                const error = new Error(`Asking price must be between $${minAskingPrice.toLocaleString()} and $${maxAskingPrice.toLocaleString()}.`);
                error.status = 400;
                throw error;
            }

            return tx.transferListing.create({
                data: {
                    playerId,
                    sellerClubId: req.user.clubId,
                    askingPrice: parsedAskingPrice
                }
            });
        });

        res.status(201).json({ message: 'Player listed on transfer market.', listing });
    } catch (error) {
        console.error(error);
        res.status(error.status || 500).json({ error: error.message || 'Failed to list player.' });
    }
});

// GET /api/transfer/market - Get all active listings
router.get('/market', authenticate, async (req, res) => {
    try {
        const listings = await prisma.transferListing.findMany({
            where: { status: 'ACTIVE' },
            include: {
                player: true
            },
            orderBy: { listedAt: 'desc' }
        });

        const listingsWithValue = listings.map(l => ({
            ...l,
            player: { ...l.player, value: calculatePlayerValue(l.player) }
        }));
        res.json(listingsWithValue);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch market.' });
    }
});

// POST /api/transfer/buy - Buy a player from the market
router.post('/buy', authenticate, async (req, res) => {
    try {
        const { listingId } = req.body;

        const listing = await prisma.$transaction(async (tx) => {
            const currentListing = await tx.transferListing.findUnique({
                where: { id: listingId },
                include: { player: true }
            });
            if (!currentListing || currentListing.status !== 'ACTIVE') {
                const error = new Error('Listing not found or already sold.');
                error.status = 404;
                throw error;
            }

            if (currentListing.sellerClubId === req.user.clubId) {
                const error = new Error('You cannot buy your own player.');
                error.status = 400;
                throw error;
            }
            if (currentListing.askingPrice <= 0) {
                const error = new Error('Invalid listing price.');
                error.status = 400;
                throw error;
            }
            if (currentListing.player.clubId !== currentListing.sellerClubId) {
                const error = new Error('Listing is stale.');
                error.status = 400;
                throw error;
            }

            const reserved = await tx.transferListing.updateMany({
                where: { id: listingId, status: 'ACTIVE' },
                data: { status: 'SOLD' }
            });
            if (reserved.count !== 1) {
                const error = new Error('Listing not found or already sold.');
                error.status = 404;
                throw error;
            }

            const debit = await tx.club.updateMany({
                where: { id: req.user.clubId, balance: { gte: currentListing.askingPrice } },
                data: { balance: { decrement: currentListing.askingPrice } }
            });
            if (debit.count !== 1) {
                const error = new Error('Insufficient funds.');
                error.status = 400;
                throw error;
            }

            await tx.club.update({
                where: { id: currentListing.sellerClubId },
                data: { balance: { increment: currentListing.askingPrice } }
            });
            await tx.player.update({
                where: { id: currentListing.playerId },
                data: { clubId: req.user.clubId }
            });

            return currentListing;
        });

        res.json({ message: `${listing.player.firstName} ${listing.player.lastName} transferred successfully!` });
    } catch (error) {
        console.error(error);
        res.status(error.status || 500).json({ error: error.message || 'Transfer failed.' });
    }
});

// POST /api/transfer/cancel - Cancel a listing
router.post('/cancel', authenticate, async (req, res) => {
    try {
        const { listingId } = req.body;

        const listing = await prisma.transferListing.findUnique({ where: { id: listingId } });
        if (!listing || listing.status !== 'ACTIVE') {
            return res.status(404).json({ error: 'Listing not found.' });
        }
        if (listing.sellerClubId !== req.user.clubId) {
            return res.status(403).json({ error: 'You can only cancel your own listings.' });
        }

        await prisma.transferListing.update({
            where: { id: listingId },
            data: { status: 'CANCELLED' }
        });

        res.json({ message: 'Listing cancelled.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to cancel listing.' });
    }
});

module.exports = router;
