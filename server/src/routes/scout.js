const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const { generateScoutPlayer, calculatePlayerValue, generatePlayerForRarity, calculateOverall } = require('../services/playerGenerator');

const VALID_POSITIONS = ['GK', 'DEF', 'MID', 'ATT'];
const SCOUT_COST = 50000;
const SIGN_COST = 100000;
const OFFER_TTL_MS = 10 * 60 * 1000;

function buildScoutPayload(player) {
    return {
        firstName: player.firstName,
        lastName: player.lastName,
        nationality: player.nationality,
        age: player.age,
        position: player.position,
        strength: player.strength,
        speed: player.speed,
        shooting: player.shooting,
        passing: player.passing,
        defending: player.defending,
        goalkeeping: player.goalkeeping,
    };
}

function assertValidScoutPayload(payload) {
    if (!payload || !payload.firstName || !payload.lastName || !payload.nationality) throw new Error('Invalid scout offer payload.');
    if (!VALID_POSITIONS.includes(payload.position)) throw new Error('Invalid scout position.');
    if (!Number.isInteger(payload.age) || payload.age < 15 || payload.age > 40) throw new Error('Invalid scout age.');

    for (const stat of ['strength', 'speed', 'shooting', 'passing', 'defending', 'goalkeeping']) {
        if (!Number.isInteger(payload[stat]) || payload[stat] < 1 || payload[stat] > 100) {
            throw new Error('Invalid scout stats.');
        }
    }
}

async function reserveClubBalance(tx, clubId, amount, errorMessage) {
    const debit = await tx.club.updateMany({
        where: { id: clubId, balance: { gte: amount } },
        data: { balance: { decrement: amount } }
    });
    if (debit.count !== 1) {
        const error = new Error(errorMessage);
        error.status = 400;
        throw error;
    }
}

// POST /api/scout/search - Scout a random young player (costs money)
router.post('/search', authenticate, async (req, res) => {
    try {
        const { position } = req.body;
        if (position && !VALID_POSITIONS.includes(position)) {
            return res.status(400).json({ error: 'Invalid position.' });
        }

        const club = await prisma.club.findUnique({ where: { id: req.user.clubId } });
        if (!club) return res.status(404).json({ error: 'Club not found.' });
        if (club.balance < SCOUT_COST) return res.status(400).json({ error: `Not enough funds. Scouting costs $${SCOUT_COST.toLocaleString()}.` });

        // CS:GO style: determine legendary upfront — guaranteed legendary or guaranteed NOT legendary
        const isLegendary = Math.random() < 0.02; // 2% chance
        let resultPlayer;
        if (isLegendary) {
            resultPlayer = generatePlayerForRarity(position || null, 75, 100);
            resultPlayer.age = 16 + Math.floor(Math.random() * 5);
        } else {
            resultPlayer = generateScoutPlayer(position || null, false); // never legendary
        }
        resultPlayer.value = calculatePlayerValue(resultPlayer);

        // Decoys: never legendary — no "???" masked cards roll by unless result is legendary
        const decoys = [];
        for (let i = 0; i < 30; i++) {
            const d = generateScoutPlayer(position || null, false);
            d.value = calculatePlayerValue(d);
            decoys.push(d);
        }

        await prisma.$transaction(async (tx) => {
            await reserveClubBalance(tx, club.id, SCOUT_COST, `Not enough funds. Scouting costs $${SCOUT_COST.toLocaleString()}.`);

            await tx.scoutOffer.deleteMany({
                where: {
                    clubId: club.id,
                    OR: [
                        { usedAt: { not: null } },
                        { expiresAt: { lte: new Date() } }
                    ]
                }
            });

            const offer = await tx.scoutOffer.create({
                data: {
                    clubId: club.id,
                    payloadJson: JSON.stringify(buildScoutPayload(resultPlayer)),
                    expiresAt: new Date(Date.now() + OFFER_TTL_MS)
                }
            });

            resultPlayer.offerId = offer.id;
        });

        res.json({ player: resultPlayer, decoys, cost: SCOUT_COST });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Scouting failed.' });
    }
});

// POST /api/scout/sign - Sign a scouted player
router.post('/sign', authenticate, async (req, res) => {
    try {
        const { offerId } = req.body;
        if (!offerId || typeof offerId !== 'string') {
            return res.status(400).json({ error: 'Valid scout offer ID is required.' });
        }

        const newPlayer = await prisma.$transaction(async (tx) => {
            const now = new Date();
            const offer = await tx.scoutOffer.findUnique({ where: { id: offerId } });
            if (!offer || offer.clubId !== req.user.clubId) {
                const err = new Error('Scout offer not found.');
                err.status = 404;
                throw err;
            }

            const reserved = await tx.scoutOffer.updateMany({
                where: {
                    id: offerId,
                    clubId: req.user.clubId,
                    usedAt: null,
                    expiresAt: { gt: now }
                },
                data: { usedAt: now }
            });
            if (reserved.count !== 1) {
                const err = new Error('Scout offer is invalid, expired, or already used.');
                err.status = 400;
                throw err;
            }

            const club = await tx.club.findUnique({ where: { id: req.user.clubId } });
            if (!club) {
                const err = new Error('Club not found.');
                err.status = 404;
                throw err;
            }
            if (club.balance < SIGN_COST) {
                const err = new Error(`Not enough funds. Signing costs $${SIGN_COST.toLocaleString()}.`);
                err.status = 400;
                throw err;
            }

            const squadCount = await tx.player.count({ where: { clubId: club.id } });
            if (squadCount >= 25) {
                const err = new Error('Squad is full (max 25 players).');
                err.status = 400;
                throw err;
            }

            const payload = JSON.parse(offer.payloadJson);
            assertValidScoutPayload(payload);
            const overall = calculateOverall(payload, payload.position);

            await reserveClubBalance(tx, club.id, SIGN_COST, `Not enough funds. Signing costs $${SIGN_COST.toLocaleString()}.`);

            return tx.player.create({
                data: {
                    firstName: payload.firstName,
                    lastName: payload.lastName,
                    nationality: payload.nationality,
                    age: payload.age,
                    position: payload.position,
                    strength: payload.strength,
                    speed: payload.speed,
                    shooting: payload.shooting,
                    passing: payload.passing,
                    defending: payload.defending,
                    goalkeeping: payload.goalkeeping,
                    overall,
                    clubId: club.id
                }
            });
        });

        res.json(newPlayer);
    } catch (error) {
        console.error(error);
        res.status(error.status || 500).json({ error: error.message || 'Failed to sign player.' });
    }
});

module.exports = router;
