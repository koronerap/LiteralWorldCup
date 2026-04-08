const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');

const VALID_STATS = ['strength', 'speed', 'shooting', 'passing', 'defending', 'goalkeeping'];
const TRAINING_TARGETS = {
    GK: { goalkeeping: 99, strength: 80, passing: 72, speed: 62, defending: 45, shooting: 25 },
    DEF: { defending: 99, strength: 88, speed: 80, passing: 74, shooting: 50, goalkeeping: 20 },
    MID: { passing: 99, speed: 86, shooting: 82, defending: 76, strength: 78, goalkeeping: 20 },
    ATT: { shooting: 99, speed: 90, passing: 82, strength: 78, defending: 45, goalkeeping: 20 },
};

function getBestTrainingStat(player) {
    const targets = TRAINING_TARGETS[player.position] || TRAINING_TARGETS.MID;
    let bestStat = null;
    let bestGap = -Infinity;

    for (const stat of VALID_STATS) {
        if ((player[stat] ?? 0) >= 99) continue;
        const gap = (targets[stat] ?? 70) - (player[stat] ?? 0);
        if (gap > bestGap) {
            bestGap = gap;
            bestStat = stat;
        }
    }

    return bestStat;
}

async function trainPlayerStat(player, clubId, stat) {
    const xpCost = 10;
    if (player.clubId !== clubId) throw new Error('This player does not belong to your club.');
    if (player.xp < xpCost) throw new Error(`Not enough XP. Need ${xpCost}, have ${player.xp}.`);

    const staff = await prisma.clubStaff.findUnique({ where: { clubId } }).catch(() => null);
    const baseBoost = Math.floor(Math.random() * 3) + 1;
    const boost = staff?.fitnessCoachTier >= 1 ? Math.ceil(baseBoost * 1.2) : baseBoost;
    const currentStatValue = player[stat];
    const newStatValue = Math.min(99, currentStatValue + boost);

    const { calculateOverall } = require('../services/playerGenerator');
    const updatedStats = {
        strength: player.strength,
        speed: player.speed,
        shooting: player.shooting,
        passing: player.passing,
        defending: player.defending,
        goalkeeping: player.goalkeeping,
        [stat]: newStatValue
    };
    const newOverall = calculateOverall(updatedStats, player.position);

    return prisma.player.update({
        where: { id: player.id },
        data: {
            [stat]: newStatValue,
            overall: newOverall,
            xp: player.xp - xpCost
        }
    });
}

// POST /api/training/train - Train a player's specific stat
router.post('/train', authenticate, async (req, res) => {
    try {
        const { playerId, stat } = req.body;

        if (!playerId || !stat) {
            return res.status(400).json({ error: 'Please provide playerId and stat.' });
        }

        if (!VALID_STATS.includes(stat)) {
            return res.status(400).json({ error: 'Invalid stat. Choose from: ' + VALID_STATS.join(', ') });
        }

        // Get the player and verify ownership
        const player = await prisma.player.findUnique({ where: { id: playerId } });
        if (!player) return res.status(404).json({ error: 'Player not found.' });
        const updatedPlayer = await trainPlayerStat(player, req.user.clubId, stat);

        res.json({
            message: `${player.firstName} ${player.lastName}'s ${stat} improved!`,
            player: updatedPlayer
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Training failed.' });
    }
});

// POST /api/training/auto-train-all - Train every eligible player once using best-fit stat
router.post('/auto-train-all', authenticate, async (req, res) => {
    try {
        const players = await prisma.player.findMany({
            where: { clubId: req.user.clubId },
            orderBy: { overall: 'desc' }
        });

        const updatedPlayers = [];
        const skippedPlayers = [];

        for (const player of players) {
            const bestStat = getBestTrainingStat(player);
            if (!bestStat || player.xp < 10) {
                skippedPlayers.push(player.id);
                continue;
            }

            const updated = await trainPlayerStat(player, req.user.clubId, bestStat);
            updatedPlayers.push(updated);
        }

        const refreshedPlayers = await prisma.player.findMany({
            where: { clubId: req.user.clubId },
            orderBy: { overall: 'desc' }
        });

        res.json({
            message: `Auto training complete. ${updatedPlayers.length} players improved.${skippedPlayers.length > 0 ? ` ${skippedPlayers.length} skipped.` : ''}`,
            trainedCount: updatedPlayers.length,
            skippedCount: skippedPlayers.length,
            players: refreshedPlayers
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Auto training failed.' });
    }
});

module.exports = router;
