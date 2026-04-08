const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const { calculatePlayerValue, ensureSquadExists } = require('../services/playerGenerator');

// GET /api/club - Get current user's club info
router.get('/', authenticate, async (req, res) => {
    try {
        await ensureSquadExists(req.user.clubId);

        const club = await prisma.club.findUnique({
            where: { id: req.user.clubId },
            include: {
                players: { orderBy: { overall: 'desc' } }
            }
        });

        if (!club) return res.status(404).json({ error: 'Club not found.' });

        res.json(club);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch club.', detail: error.message?.slice(0, 300) });
    }
});

// GET /api/club/dashboard - Get dashboard summary (last match + best player)
router.get('/dashboard', authenticate, async (req, res) => {
    try {
        const clubId = req.user.clubId;

        const lastMatch = await prisma.match.findFirst({
            where: {
                status: 'PLAYED',
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
            },
            include: {
                homeClub: { select: { name: true, isBot: true } },
                awayClub: { select: { name: true, isBot: true } }
            },
            orderBy: { playedAt: 'desc' }
        });

        const bestPlayer = await prisma.player.findFirst({
            where: { clubId },
            orderBy: { overall: 'desc' }
        });

        const totalMatches = await prisma.match.count({
            where: {
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }],
                NOT: { leagueId: null, tournamentId: null }
            }
        });

        res.json({ lastMatch, bestPlayer, totalMatches });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch dashboard data.' });
    }
});

// GET /api/club/squad - Get squad list
router.get('/squad', authenticate, async (req, res) => {
    try {
        await ensureSquadExists(req.user.clubId);

        const players = await prisma.player.findMany({
            where: { clubId: req.user.clubId },
            orderBy: { overall: 'desc' }
        });

        const playersWithValue = players.map(p => ({ ...p, value: calculatePlayerValue(p) }));
        res.json(playersWithValue);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch squad.', detail: error.message?.slice(0, 300) });
    }
});

// PUT /api/club/formation - Set club formation
const VALID_FORMATIONS = ['4-4-2', '4-3-3', '3-5-2', '4-5-1', '3-4-3', '5-3-2', '5-4-1', '4-2-3-1', '4-1-4-1'];
router.put('/formation', authenticate, async (req, res) => {
    try {
        const { formation } = req.body;
        if (!formation || !VALID_FORMATIONS.includes(formation)) {
            return res.status(400).json({ error: 'Invalid formation.', validFormations: VALID_FORMATIONS });
        }
        const club = await prisma.club.update({
            where: { id: req.user.clubId },
            data: { formation }
        });
        res.json({ formation: club.formation });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to update formation.' });
    }
});

// PUT /api/club/tactics - Set tactical options and key roles
const VALID_STYLES = ['possession', 'counter', 'balanced', 'allout', 'parkbus'];
const VALID_PRESSING = ['gegen', 'medium', 'low'];
const VALID_TACKLING = ['hard', 'normal', 'soft'];
const VALID_ATTACK_STYLES = ['direct', 'wide', 'tikitak'];
const VALID_DEF_LINES = ['high', 'medium', 'deep'];
const VALID_ATTACK_ZONES = ['balanced', 'left', 'central', 'right'];

async function getClubPlayerIdSet(clubId) {
    const players = await prisma.player.findMany({ where: { clubId }, select: { id: true } });
    return new Set(players.map(player => player.id));
}

router.put('/tactics', authenticate, async (req, res) => {
    try {
        const { playStyle, pressing, tackling, offsideTrap, captainId, penaltyTakerId, freeKickTakerId, shootOnSight, attackStyle, defensiveLine, attackZone } = req.body;
        const data = {};
        const roleIds = [captainId, penaltyTakerId, freeKickTakerId].filter(Boolean);
        let clubPlayerIds = null;
        if (roleIds.length > 0) clubPlayerIds = await getClubPlayerIdSet(req.user.clubId);
        if (playStyle !== undefined) {
            if (!VALID_STYLES.includes(playStyle)) return res.status(400).json({ error: 'Invalid play style.' });
            data.playStyle = playStyle;
        }
        if (pressing !== undefined) {
            if (!VALID_PRESSING.includes(pressing)) return res.status(400).json({ error: 'Invalid pressing.' });
            data.pressing = pressing;
        }
        if (tackling !== undefined) {
            if (!VALID_TACKLING.includes(tackling)) return res.status(400).json({ error: 'Invalid tackling.' });
            data.tackling = tackling;
        }
        if (attackStyle !== undefined) {
            if (!VALID_ATTACK_STYLES.includes(attackStyle)) return res.status(400).json({ error: 'Invalid attack style.' });
            data.attackStyle = attackStyle;
        }
        if (defensiveLine !== undefined) {
            if (!VALID_DEF_LINES.includes(defensiveLine)) return res.status(400).json({ error: 'Invalid defensive line.' });
            data.defensiveLine = defensiveLine;
        }
        if (attackZone !== undefined) {
            if (!VALID_ATTACK_ZONES.includes(attackZone)) return res.status(400).json({ error: 'Invalid attack zone.' });
            data.attackZone = attackZone;
        }
        if (offsideTrap !== undefined) data.offsideTrap = !!offsideTrap;
        if (shootOnSight !== undefined) data.shootOnSight = !!shootOnSight;
        if (captainId !== undefined) {
            if (captainId && !clubPlayerIds.has(captainId)) return res.status(400).json({ error: 'Captain must belong to your club.' });
            data.captainId = captainId || null;
        }
        if (penaltyTakerId !== undefined) {
            if (penaltyTakerId && !clubPlayerIds.has(penaltyTakerId)) return res.status(400).json({ error: 'Penalty taker must belong to your club.' });
            data.penaltyTakerId = penaltyTakerId || null;
        }
        if (freeKickTakerId !== undefined) {
            if (freeKickTakerId && !clubPlayerIds.has(freeKickTakerId)) return res.status(400).json({ error: 'Free kick taker must belong to your club.' });
            data.freeKickTakerId = freeKickTakerId || null;
        }
        if (Object.keys(data).length === 0) return res.status(400).json({ error: 'No valid fields.' });
        const club = await prisma.club.update({ where: { id: req.user.clubId }, data });
        res.json(club);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to update tactics.' });
    }
});

// PUT /api/club/lineup - Save current lineup as ordered player IDs
router.put('/lineup', authenticate, async (req, res) => {
    try {
        const { lineup } = req.body;
        if (!Array.isArray(lineup)) return res.status(400).json({ error: 'lineup must be an array.' });
        if (lineup.length !== 11) return res.status(400).json({ error: 'Lineup must contain exactly 11 players.' });
        const clubPlayerIds = await getClubPlayerIdSet(req.user.clubId);
        const uniqueLineup = new Set(lineup);
        if (uniqueLineup.size !== lineup.length) return res.status(400).json({ error: 'Lineup cannot contain duplicate players.' });
        for (const playerId of lineup) {
            if (typeof playerId !== 'string' || !clubPlayerIds.has(playerId)) {
                return res.status(400).json({ error: 'Lineup contains a player outside your club.' });
            }
        }
        await prisma.club.update({
            where: { id: req.user.clubId },
            data: { lineupJson: JSON.stringify(lineup) }
        });
        res.json({ message: 'Lineup saved.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to save lineup.' });
    }
});

// POST /api/club/release - Release a player (delete + get 25% of market value)
router.post('/release', authenticate, async (req, res) => {
    try {
        const { playerId } = req.body;
        if (!playerId) return res.status(400).json({ error: 'Player ID required.' });

        const player = await prisma.player.findUnique({ where: { id: playerId } });
        if (!player || player.clubId !== req.user.clubId) {
            return res.status(404).json({ error: 'Player not found in your club.' });
        }

        // Check squad won't go below 11
        const squadCount = await prisma.player.count({ where: { clubId: req.user.clubId } });
        if (squadCount <= 11) {
            return res.status(400).json({ error: 'Cannot release — minimum 11 players required.' });
        }

        // Check player is not on transfer market
        const activeListing = await prisma.transferListing.findFirst({
            where: { playerId, status: 'ACTIVE' }
        });
        if (activeListing) {
            return res.status(400).json({ error: 'Cancel the transfer listing first.' });
        }

        const value = calculatePlayerValue(player);
        const refund = Math.floor(value / 4);

        await prisma.$transaction([
            prisma.transferListing.deleteMany({ where: { playerId } }),
            prisma.player.delete({ where: { id: playerId } }),
            prisma.club.update({ where: { id: req.user.clubId }, data: { balance: { increment: refund } } })
        ]);

        res.json({ message: `${player.firstName} ${player.lastName} released. $${refund.toLocaleString()} refunded.`, refund });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to release player.' });
    }
});

// GET /api/club/profile/:clubId - Public club profile
router.get('/profile/:clubId', authenticate, async (req, res) => {
    try {
        const { clubId } = req.params;
        const club = await prisma.club.findUnique({
            where: { id: clubId },
            include: {
                nameHistory: { orderBy: { changedAt: 'desc' }, select: { oldName: true, changedAt: true } }
            },
        });
        if (!club) return res.status(404).json({ error: 'Club not found.' });

        const rank = await prisma.club.count({ where: { points: { gt: club.points } } }) + 1;

        // Get current active season
        const activeSeason = await prisma.season.findFirst({ where: { active: true } });

        const upcomingMatches = await prisma.match.findMany({
            where: {
                status: { in: ['SCHEDULED', 'LIVE'] },
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
            },
            include: {
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } }
            },
            orderBy: [{ status: 'desc' }, { scheduledAt: 'asc' }],
            take: 5
        });

        // Recent matches (last 20) — exclude test/friendly matches (must have leagueId or tournamentId)
        const recentMatches = await prisma.match.findMany({
            where: {
                status: 'PLAYED',
                OR: [{ homeClubId: clubId }, { awayClubId: clubId }],
                NOT: { leagueId: null, tournamentId: null }
            },
            include: {
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } }
            },
            orderBy: { playedAt: 'desc' },
            take: 20
        });

        // Current season league stats
        let leagueStats = null;
        if (activeSeason) {
            const leagueClub = await prisma.leagueClub.findFirst({
                where: { clubId, league: { seasonId: activeSeason.id } },
                include: { league: { select: { name: true } } }
            });
            if (leagueClub) {
                leagueStats = {
                    leagueName: leagueClub.league.name,
                    wins: leagueClub.wins,
                    draws: leagueClub.draws,
                    losses: leagueClub.losses,
                    goalsFor: leagueClub.goalsFor,
                    goalsAg: leagueClub.goalsAg,
                    points: leagueClub.points,
                };
            }
        }

        // Current season tournament stats (Cups + Major)
        let tournamentStats = null;
        if (activeSeason) {
            const tournamentParticipations = await prisma.tournamentParticipant.findMany({
                where: { clubId, tournament: { seasonId: activeSeason.id } },
                include: { tournament: { select: { name: true, type: true, status: true, winnerId: true } } }
            });
            if (tournamentParticipations.length > 0) {
                const tMatches = await prisma.match.findMany({
                    where: {
                        status: 'PLAYED',
                        tournamentId: { in: tournamentParticipations.map(tp => tp.tournamentId) },
                        OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
                    }
                });
                let tWins = 0, tDraws = 0, tLosses = 0, tGF = 0, tGA = 0;
                for (const m of tMatches) {
                    const isHome = m.homeClubId === clubId;
                    const myScore = isHome ? m.homeScore : m.awayScore;
                    const opScore = isHome ? m.awayScore : m.homeScore;
                    tGF += myScore; tGA += opScore;
                    if (myScore > opScore) tWins++;
                    else if (myScore < opScore) tLosses++;
                    else tDraws++;
                }
                const trophies = tournamentParticipations
                    .filter(tp => tp.tournament.status === 'COMPLETED' && tp.tournament.winnerId === clubId)
                    .map(tp => tp.tournament.name);
                tournamentStats = {
                    participated: tournamentParticipations.length,
                    wins: tWins, draws: tDraws, losses: tLosses,
                    goalsFor: tGF, goalsAg: tGA,
                    trophies,
                };
            }
        }

        let lastActiveAt = null;
        if (club.userId) {
            try {
                const rows = await prisma.$queryRawUnsafe(
                    'SELECT lastLoginAt, createdAt FROM `User` WHERE id = ?', club.userId
                );
                if (rows.length > 0) lastActiveAt = rows[0].lastLoginAt ?? rows[0].createdAt ?? null;
            } catch (_) { }
        }

        res.json({
            id: club.id,
            name: club.name,
            isBot: club.isBot,
            points: club.points,
            wins: club.wins,
            draws: club.draws,
            losses: club.losses,
            goalsFor: club.goalsFor,
            goalsAg: club.goalsAg,
            rank,
            lastActiveAt,
            nameHistory: club.nameHistory,
            leagueStats,
            tournamentStats,
            upcomingMatches: upcomingMatches.map(m => ({
                id: m.id,
                status: m.status,
                homeClub: m.homeClub,
                awayClub: m.awayClub,
                homeScore: m.homeScore,
                awayScore: m.awayScore,
                scheduledAt: m.scheduledAt,
                liveAt: m.liveAt
            })),
            recentMatches: recentMatches.map(m => ({
                id: m.id,
                homeClub: m.homeClub,
                awayClub: m.awayClub,
                homeScore: m.homeScore,
                awayScore: m.awayScore,
                penaltyHome: m.penaltyHome,
                penaltyAway: m.penaltyAway,
                extraTime: m.extraTime,
                playedAt: m.playedAt,
                matchType: m.leagueId ? 'league' : m.tournamentId ? 'tournament' : null
            })),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch club profile.' });
    }
});

// PUT /api/club/rename - Rename club (once per 30 days)
router.put('/rename', authenticate, async (req, res) => {
    try {
        const { newName } = req.body;
        if (!newName || typeof newName !== 'string' || newName.trim().length < 2 || newName.trim().length > 30) {
            return res.status(400).json({ error: 'Club name must be 2-30 characters.' });
        }

        const club = await prisma.club.findUnique({ where: { id: req.user.clubId } });
        if (!club) return res.status(404).json({ error: 'Club not found.' });

        // Check 30-day cooldown
        if (club.lastNameChangeAt) {
            const daysSince = (Date.now() - new Date(club.lastNameChangeAt).getTime()) / (1000 * 60 * 60 * 24);
            if (daysSince < 30) {
                const nextDate = new Date(new Date(club.lastNameChangeAt).getTime() + 30 * 24 * 60 * 60 * 1000);
                return res.status(400).json({ error: `You can rename again after ${nextDate.toLocaleDateString()}.` });
            }
        }

        const trimmed = newName.trim();
        if (trimmed === club.name) {
            return res.status(400).json({ error: 'New name must be different from current name.' });
        }

        // Check uniqueness
        const existing = await prisma.club.findUnique({ where: { name: trimmed } });
        if (existing) return res.status(400).json({ error: 'This club name is already taken.' });

        // Save old name to history and update
        await prisma.$transaction([
            prisma.clubNameHistory.create({ data: { clubId: club.id, oldName: club.name } }),
            prisma.club.update({ where: { id: club.id }, data: { name: trimmed, lastNameChangeAt: new Date() } }),
        ]);

        res.json({ message: 'Club renamed successfully.', name: trimmed });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to rename club.' });
    }
});

// POST /api/club/daily-reward - Claim daily reward
router.post('/daily-reward', authenticate, async (req, res) => {
    try {
        const club = await prisma.club.findUnique({ where: { id: req.user.clubId } });
        if (!club) return res.status(404).json({ error: 'Club not found.' });

        // Get active season
        const currentSeason = await prisma.season.findFirst({ where: { active: true }, orderBy: { number: 'desc' } });
        const seasonId = currentSeason ? currentSeason.id : null;

        const now = new Date();
        let currentStreak = club.dailyRewardStreak || 0;
        let lastClaim = club.lastDailyRewardAt ? new Date(club.lastDailyRewardAt) : null;

        // Reset if season changed
        if (seasonId !== club.lastRewardSeasonId) {
            currentStreak = 0;
            lastClaim = null; // force logic to start from zero
        } else if (lastClaim) {
            const timeDiff = now.getTime() - lastClaim.getTime();
            const hoursDiff = timeDiff / (1000 * 60 * 60);

            // If less than 24h passed, user can't claim yet
            if (hoursDiff < 24) {
                const hoursLeft = Math.ceil(24 - hoursDiff);
                return res.status(400).json({ error: `You must wait ${hoursLeft} more hours to claim your next reward.` });
            }

            // If more than 48h passed, streak rests
            if (hoursDiff > 48) {
                currentStreak = 0;
            }
        }

        // Increment streak
        currentStreak += 1;

        let rewardMoney = 50000;
        let rewardMsg = "";

        // Reward Tiers (28-Day Weekly Scale):
        if (currentStreak >= 28) {
            rewardMoney = 2500000;
        } else if (currentStreak >= 21) {
            rewardMoney = currentStreak === 21 ? 1000000 : 500000 + ((currentStreak - 21) * 50000);
        } else if (currentStreak >= 14) {
            rewardMoney = currentStreak === 14 ? 500000 : 300000 + ((currentStreak - 14) * 20000);
        } else if (currentStreak >= 7) {
            rewardMoney = currentStreak === 7 ? 250000 : 150000 + ((currentStreak - 7) * 15000);
        } else {
            // Days 1-6
            const basicRewards = [50000, 75000, 100000, 100000, 150000, 150000];
            rewardMoney = basicRewards[currentStreak - 1] || 150000;
        }

        rewardMsg = `Day ${currentStreak} Streak! You received $${rewardMoney.toLocaleString()}!`;

        // Optimistic Concurrency Control: Prevents "Auto-Clicker" double claims
        const updateResult = await prisma.club.updateMany({
            where: {
                id: req.user.clubId,
                lastDailyRewardAt: club.lastDailyRewardAt // Must match exactly what we fetched earlier
            },
            data: {
                balance: { increment: rewardMoney },
                dailyRewardStreak: currentStreak,
                lastDailyRewardAt: now,
                lastRewardSeasonId: seasonId
            }
        });

        if (updateResult.count === 0) {
            return res.status(400).json({ error: 'Request conflicted or already claimed. Please try again.' });
        }

        // Fetch the updated balance to return to client
        const updatedClub = await prisma.club.findUnique({
            where: { id: req.user.clubId },
            select: { balance: true, dailyRewardStreak: true }
        });

        res.json({
            message: rewardMsg,
            newBalance: updatedClub.balance,
            streak: updatedClub.dailyRewardStreak
        });

    } catch (error) {
        console.error("Daily Reward Error:", error);
        res.status(500).json({ error: 'Failed to claim daily reward.' });
    }
});

module.exports = router;
