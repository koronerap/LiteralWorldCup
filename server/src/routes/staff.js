const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');

// Daily hire rates per tier (index = tier)
const STAFF_DAILY_RATES = {
    agent: [0, 3000, 8000, 20000, 50000, 120000],
    formCoach: [0, 5000, 15000],
    psychologist: [0, 6000, 18000],
    assistantManager: [0, 4000, 12000],
    fitnessCoach: [0, 8000],
};

const DURATION_OPTIONS = [1, 3, 7, 14, 30]; // purchasable day options

const TACTICAL_SUPPORT_PRICE = 15000;

const STAFF_CONFIG = {
    agent: {
        label: 'Agent',
        maxTier: 5,
        dailyRates: STAFF_DAILY_RATES.agent,
        descriptions: [
            'No agent hired.',
            'Basic agent. No scouting intel.',
            'Amateur agent. See opponent formation before kick-off.',
            'Semi-pro agent. Formation + play style & pressing.',
            'Professional agent. Full tactical report.',
            'Elite agent. Full tactics + squad average rating.'
        ]
    },
    formCoach: {
        label: 'Form Coach',
        maxTier: 2,
        dailyRates: STAFF_DAILY_RATES.formCoach,
        descriptions: [
            'No form coach.',
            '+3 form drift bonus every day.',
            '+7 form drift bonus, minimum form floor 40.'
        ]
    },
    psychologist: {
        label: 'Psychologist',
        maxTier: 2,
        dailyRates: STAFF_DAILY_RATES.psychologist,
        descriptions: [
            'No psychologist.',
            '+3 morale boost every day.',
            '+7 morale boost daily, minimum morale floor 40.'
        ]
    },
    assistantManager: {
        label: 'Assistant Manager',
        maxTier: 2,
        dailyRates: STAFF_DAILY_RATES.assistantManager,
        descriptions: [
            'No assistant manager.',
            'Formation suggestion before each match.',
            'Full tactical suggestion based on opponent.'
        ]
    },
    fitnessCoach: {
        label: 'Fitness Coach',
        maxTier: 1,
        dailyRates: STAFF_DAILY_RATES.fitnessCoach,
        descriptions: [
            'No fitness coach.',
            '+20% training XP from matches.'
        ]
    }
};

function staffTypeActive(staff, type) {
    if (!staff) return false;
    const expiry = staff[`${type}ExpiresAt`];
    return !!(expiry && new Date(expiry) > new Date());
}

function buildStaffStatus(staff) {
    const now = new Date();
    const status = {};
    for (const type of Object.keys(STAFF_CONFIG)) {
        const expiry = staff?.[`${type}ExpiresAt`];
        const tier = staff?.[`${type}Tier`] ?? 0;
        const active = !!(expiry && new Date(expiry) > now);
        status[type] = { tier: active ? tier : 0, active, expiresAt: expiry || null };
    }
    return status;
}

async function reserveClubBalance(tx, clubId, amount) {
    const debit = await tx.club.updateMany({
        where: { id: clubId, balance: { gte: amount } },
        data: { balance: { decrement: amount } }
    });
    return debit.count === 1;
}

function ensureClubMatch(match, clubId) {
    return !!match && (match.homeClubId === clubId || match.awayClubId === clubId);
}

// GET /api/staff
router.get('/', authenticate, async (req, res) => {
    try {
        const clubId = req.user.clubId;
        if (!clubId) return res.status(403).json({ error: 'No club associated with your account.' });
        const [staffRec, club] = await Promise.all([
            prisma.clubStaff.findUnique({ where: { clubId } }),
            prisma.club.findUnique({ where: { id: clubId }, select: { balance: true } })
        ]);
        const staff = staffRec || await prisma.clubStaff.create({ data: { clubId } });
        res.json({ staff, config: STAFF_CONFIG, durationOptions: DURATION_OPTIONS, status: buildStaffStatus(staff), balance: club?.balance ?? 0 });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

// POST /api/staff/purchase — hire or extend a staff member
// body: { staffType, tier, days }
router.post('/purchase', authenticate, async (req, res) => {
    try {
        const { staffType } = req.body;
        const tier = Number.parseInt(req.body.tier, 10);
        const days = Number.parseInt(req.body.days, 10);
        const cfg = STAFF_CONFIG[staffType];
        if (!cfg) return res.status(400).json({ error: 'Invalid staff type.' });
        if (!Number.isInteger(tier) || tier < 1 || tier > cfg.maxTier) return res.status(400).json({ error: 'Invalid tier.' });
        if (!DURATION_OPTIONS.includes(days)) return res.status(400).json({ error: 'Invalid duration.' });

        const clubId = req.user.clubId;
        if (!clubId) return res.status(403).json({ error: 'No club.' });

        const dailyCost = STAFF_DAILY_RATES[staffType][tier];
        const totalCost = dailyCost * days;

        const result = await prisma.$transaction(async (tx) => {
            const [staffRec, club] = await Promise.all([
                tx.clubStaff.findUnique({ where: { clubId } }),
                tx.club.findUnique({ where: { id: clubId }, select: { balance: true } })
            ]);
            if (!club) {
                const error = new Error('Club not found.');
                error.status = 404;
                throw error;
            }

            const staff = staffRec || await tx.clubStaff.create({ data: { clubId } });

            const now = new Date();
            const currentExpiry = staff[`${staffType}ExpiresAt`];
            const currentTier = staff[`${staffType}Tier`] ?? 0;
            let baseDate = now;
            if (currentTier === tier && currentExpiry && new Date(currentExpiry) > now) {
                baseDate = new Date(currentExpiry);
            }
            const newExpiry = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);

            const reserved = await reserveClubBalance(tx, clubId, totalCost);
            if (!reserved) {
                const error = new Error(`Insufficient funds. Need $${totalCost.toLocaleString()}.`);
                error.status = 400;
                throw error;
            }

            const updatedStaff = await tx.clubStaff.update({
                where: { clubId },
                data: { [`${staffType}Tier`]: tier, [`${staffType}ExpiresAt`]: newExpiry }
            });

            return { staff: updatedStaff, newBalance: club.balance - totalCost };
        });

        res.json({ staff: result.staff, status: buildStaffStatus(result.staff), newBalance: result.newBalance });
    } catch (err) {
        console.error(err);
        res.status(err.status || 500).json({ error: err.message || 'Server error' });
    }
});

// GET /api/staff/scout/:matchId
router.get('/scout/:matchId', authenticate, async (req, res) => {
    try {
        const { matchId } = req.params;
        const clubId = req.user.clubId;
        if (!clubId) return res.status(403).json({ error: 'No club associated with your account.' });

        const staff = await prisma.clubStaff.findUnique({ where: { clubId } });
        const agentActive = staffTypeActive(staff, 'agent');
        const agentTier = agentActive ? (staff?.agentTier ?? 0) : 0;
        if (agentTier < 2) return res.status(403).json({ error: 'Active agent (tier 2+) required for scout reports.' });

        const match = await prisma.match.findUnique({
            where: { id: matchId },
            include: {
                homeClub: { include: { players: { orderBy: { overall: 'desc' } } } },
                awayClub: { include: { players: { orderBy: { overall: 'desc' } } } }
            }
        });
        if (!match) return res.status(404).json({ error: 'Match not found' });
        if (match.status !== 'SCHEDULED') return res.status(400).json({ error: 'Match not scheduled' });
        if (!ensureClubMatch(match, clubId)) return res.status(403).json({ error: 'Scout reports are only available for your club matches.' });

        const isHome = match.homeClubId === clubId;
        const opponent = isHome ? match.awayClub : match.homeClub;
        const avgOvr = opponent.players.length > 0
            ? Math.round(opponent.players.slice(0, 11).reduce((s, p) => s + p.overall, 0) / Math.min(11, opponent.players.length))
            : 0;

        const report = { opponentName: opponent.name };
        if (agentTier >= 2) report.formation = opponent.formation;
        if (agentTier >= 3) { report.playStyle = opponent.playStyle; report.pressing = opponent.pressing; }
        if (agentTier >= 4) { report.tackling = opponent.tackling; report.defensiveLine = opponent.defensiveLine; report.attackStyle = opponent.attackStyle; report.attackZone = opponent.attackZone; }
        if (agentTier >= 5) report.squadAvgOvr = avgOvr;
        res.json({ agentTier, report });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

function generateTacticalTips(myClub, opponent, referee) {
    const tips = [];
    const moodId = referee?.mood?.id || 'neutral';

    // Referee tips
    const refWarning = moodId === 'furious' || moodId === 'strict';
    if (moodId === 'furious') {
        tips.push({ category: 'Referee', tip: 'Furious referee — extreme card risk. Avoid aggressive tackling entirely and minimize high pressing.', priority: 'high' });
    } else if (moodId === 'strict') {
        tips.push({ category: 'Referee', tip: 'Strict referee — elevated card risk. Stay disciplined in every challenge.', priority: 'medium' });
    } else if (moodId === 'lenient' || moodId === 'calm') {
        tips.push({ category: 'Referee', tip: 'Lenient referee today — you can afford to be more physical without as much card risk.', priority: 'low' });
    }
    if (refWarning && (myClub.pressing === 'high' || myClub.pressing === 'gegen')) {
        tips.push({ category: 'Referee', tip: 'High pressing + strict/furious referee is a dangerous mix. Drop to medium pressing to minimize yellow card risk.', priority: 'high' });
    }
    if (refWarning && myClub.tackling === 'hard') {
        tips.push({ category: 'Referee', tip: 'Hard tackling with this referee will draw cards quickly. Switch to normal tackling just for today.', priority: 'high' });
    }

    // Formation tips
    if (opponent?.formation && myClub?.formation) {
        const oppF = opponent.formation.split('-').map(Number);
        const myF = myClub.formation.split('-').map(Number);
        if (oppF.length >= 3 && myF.length >= 3) {
            const [oppDef, oppMid, oppAtt] = oppF;
            const [, myMid, myAtt] = myF;
            if (oppDef >= 5) tips.push({ category: 'Formation', tip: `Opponent deploys ${oppDef} defenders. Wide flanks and crosses are the key to breaking their block.`, priority: 'medium' });
            if (oppAtt >= 3) tips.push({ category: 'Defense', tip: `Opponent fields ${oppAtt} forwards. Stay compact and track their runs closely.`, priority: 'high' });
            if (oppMid > myMid + 1) tips.push({ category: 'Formation', tip: `Opponent outnumbers you in midfield (${oppMid} vs ${myMid}). High pressing or possession play can compensate.`, priority: 'medium' });
            if (myAtt > oppDef) tips.push({ category: 'Attack', tip: `You have more attackers (${myAtt}) than they have defenders (${oppDef}). Take the game to them early.`, priority: 'high' });
        }
    }

    // Style tips
    const oppStyle = opponent?.playStyle || 'balanced';
    const myStyle = myClub?.playStyle || 'balanced';
    if (oppStyle === 'counter') tips.push({ category: 'Tactics', tip: 'Counter-attack opponent — maintain possession and commit players forward carefully. Track their runners.', priority: 'high' });
    else if (oppStyle === 'allout') tips.push({ category: 'Defense', tip: 'All-out attack opponent — they leave space behind. A compact block with quick transitions can be lethal.', priority: 'high' });
    else if (oppStyle === 'possession') tips.push({ category: 'Tactics', tip: 'Possession opponent — high pressing disrupts their rhythm and forces errors in their own half.', priority: 'medium' });
    else if (oppStyle === 'parkbus') tips.push({ category: 'Attack', tip: 'Park-the-bus opponent — patience, wide play, and set pieces will be your main routes to goal.', priority: 'medium' });

    const styleCounters = { counter_allout: true, possession_counter: true, parkbus_possession: true, allout_parkbus: true };
    if (styleCounters[`${myStyle}_${oppStyle}`]) {
        tips.push({ category: 'Matchup', tip: `Your ${myStyle} style has a natural tactical edge over their ${oppStyle} approach. Trust your system and play confidently.`, priority: 'high' });
    }

    // Pressing tips
    if (opponent?.pressing === 'high' || opponent?.pressing === 'gegen') {
        tips.push({ category: 'Tactics', tip: 'Heavy pressing opponent — direct balls and long passes bypass their press. Avoid midfield traps.', priority: 'medium' });
    }

    // Defensive line tips
    if (opponent?.defensiveLine === 'high' && (myClub?.attackStyle === 'direct' || myClub?.playStyle === 'counter')) {
        tips.push({ category: 'Attack', tip: 'Opponent plays a high defensive line — pace in behind will create constant danger. Exploit it early.', priority: 'high' });
    }
    if (opponent?.defensiveLine === 'deep') {
        tips.push({ category: 'Attack', tip: 'Deep defensive line — build up patiently and create overloads. Set pieces could be decisive.', priority: 'medium' });
    }

    if (tips.length < 2) {
        tips.push({ category: 'Tactics', tip: 'No critical vulnerabilities identified. Execute your game plan with full confidence.', priority: 'low' });
    }
    return tips.slice(0, 6);
}

// GET /api/staff/tactical-support/:matchId
router.get('/tactical-support/:matchId', authenticate, async (req, res) => {
    try {
        const { matchId } = req.params;
        const clubId = req.user.clubId;
        if (!clubId) return res.status(403).json({ error: 'No club.' });
        let support;
        try {
            support = await prisma.tacticalSupport.findUnique({ where: { clubId_matchId: { clubId, matchId } } });
        } catch { support = null; }
        if (!support) return res.json(null);
        res.json({ tips: JSON.parse(support.tips), purchasedAt: support.purchasedAt });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Server error' });
    }
});

const TACTICAL_REFRESH_PRICE = 10000; // $10,000

// POST /api/staff/tactical-support/:matchId
router.post('/tactical-support/:matchId', authenticate, async (req, res) => {
    try {
        const { matchId } = req.params;
        const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
        const clubId = req.user.clubId;
        if (!clubId) return res.status(403).json({ error: 'No club.' });

        let existing;
        try {
            existing = await prisma.tacticalSupport.findUnique({ where: { clubId_matchId: { clubId, matchId } } });
        } catch { existing = null; }

        // If already purchased and NOT refreshing, return existing
        if (existing && !refresh) return res.json({ tips: JSON.parse(existing.tips), alreadyPurchased: true, purchasedAt: existing.purchasedAt });

        const price = existing ? TACTICAL_REFRESH_PRICE : TACTICAL_SUPPORT_PRICE;
        const match = await prisma.match.findUnique({ where: { id: matchId }, include: { homeClub: true, awayClub: true } });
        if (!match) return res.status(404).json({ error: 'Match not found' });
        if (!ensureClubMatch(match, clubId)) return res.status(403).json({ error: 'Tactical support is only available for your club matches.' });

        const result = await prisma.$transaction(async (tx) => {
            const club = await tx.club.findUnique({ where: { id: clubId } });
            if (!club) {
                const error = new Error('Club not found.');
                error.status = 404;
                throw error;
            }

            const reserved = await reserveClubBalance(tx, clubId, price);
            if (!reserved) {
                const error = new Error(`Insufficient funds. Need $${price.toLocaleString()}.`);
                error.status = 400;
                throw error;
            }

            const isHome = match.homeClubId === clubId;
            const opponent = isHome ? match.awayClub : match.homeClub;
            let referee = null;
            try { referee = match.refereeJson ? JSON.parse(match.refereeJson) : null; } catch { /* ignore */ }

            const tips = generateTacticalTips(club, opponent, referee);
            const purchasedAt = new Date();
            const matchEndsAt = match.scheduledAt
                ? new Date(new Date(match.scheduledAt).getTime() + 2 * 60 * 60 * 1000)
                : null;

            if (existing) {
                await tx.tacticalSupport.update({
                    where: { clubId_matchId: { clubId, matchId } },
                    data: { tips: JSON.stringify(tips), purchasedAt, matchEndsAt }
                });
            } else {
                await tx.tacticalSupport.create({
                    data: { clubId, matchId, tips: JSON.stringify(tips), purchasedAt, matchEndsAt }
                });
            }

            return { tips, newBalance: club.balance - price, purchasedAt };
        });

        res.json(result);
    } catch (err) {
        console.error(err);
        res.status(err.status || 500).json({ error: err.message || 'Server error' });
    }
});

module.exports = router;
