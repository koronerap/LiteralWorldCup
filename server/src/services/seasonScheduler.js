const prisma = require('../db');
const { createBotClub, updateAllPlayerForms } = require('./matchEngine');
const { ensureSquadExists } = require('./playerGenerator');

const TOURNAMENT_HOUR = 20; // Cups + Major at 20:00 UTC (23:00 TR)

// Generate a random league match time between 07:00-17:00 UTC (10:00-20:00 TR)
// Returns { hour, minute } with minute being 0 or 30
function randomLeagueTime() {
    const hour = 7 + Math.floor(Math.random() * 11); // 7..17
    const minute = Math.random() < 0.5 ? 0 : 30;
    return { hour, minute };
}

// -- Cup name pools --
const CUP_NAMES = [
    'Champions Cup', 'Gold Cup', 'Continental Trophy', 'Victory Shield',
    'Crown Classic', 'Emerald Cup', 'Phoenix Trophy', 'Thunder Cup',
    'Legacy Shield', 'Silver Cup', 'Diamond Challenge', 'Iron Cup',
    'Rising Stars Trophy', 'Eclipse Classic', 'Platinum Shield',
    'Heritage Cup', 'Royal Trophy', 'Summit Shield', 'Premier Challenge',
    'Dynasty Cup', 'Horizon Trophy', 'Titan Shield', 'Vanguard Cup',
    'Apex Trophy', 'Zenith Cup', 'Nexus Shield', 'Valor Trophy'
];

const REFEREE_NAMES = [
    'M. Oliver', 'A. Taylor', 'P. Tierney', 'C. Kavanagh', 'D. Coote',
    'S. Attwell', 'R. Jones', 'J. Brooks', 'T. Harrington', 'A. Madley',
    'F. Brych', 'C. Turpin', 'D. Makkelie', 'A. Lahoz', 'G. Rocchi',
];

const REFEREE_MOODS = [
    { id: 'lenient', label: 'Lenient', cardMult: 0.5, redChance: 0.05 },
    { id: 'calm', label: 'Calm', cardMult: 0.8, redChance: 0.08 },
    { id: 'neutral', label: 'Neutral', cardMult: 1.0, redChance: 0.10 },
    { id: 'strict', label: 'Strict', cardMult: 1.5, redChance: 0.15 },
    { id: 'furious', label: 'Furious', cardMult: 2.2, redChance: 0.25 },
];

const CUP_STAGE_SLOTS = {
    RO64: { targetUtcDay: 6, hour: 10, minute: 0 },
    RO32: { targetUtcDay: 6, hour: 12, minute: 0 },
    RO16: { targetUtcDay: 6, hour: 16, minute: 0 },
    QF: { targetUtcDay: 6, hour: 20, minute: 0 },
    SF: { targetUtcDay: 0, hour: 14, minute: 0 },
    FINAL: { targetUtcDay: 0, hour: 20, minute: 0 },
};

function pickReferee() {
    const name = REFEREE_NAMES[Math.floor(Math.random() * REFEREE_NAMES.length)];
    const roll = Math.random();
    let mood;
    if (roll < 0.10) mood = REFEREE_MOODS[0];
    else if (roll < 0.30) mood = REFEREE_MOODS[1];
    else if (roll < 0.65) mood = REFEREE_MOODS[2];
    else if (roll < 0.88) mood = REFEREE_MOODS[3];
    else mood = REFEREE_MOODS[4];
    return { name, mood };
}

// -- Season date helpers --

function getSeasonDay(season) {
    const start = new Date(season.startedAt);
    const now = new Date();
    return Math.floor((now.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
}

function getSeasonWeek(day) {
    return Math.ceil(day / 7);
}

function getDateForSeasonDay(seasonStart, day, hour = 12, minute = 0) {
    const date = new Date(seasonStart);
    date.setDate(date.getDate() + day - 1);
    date.setUTCHours(hour, minute, 0, 0);
    return date;
}

// Round a Date to the next :00 or :30
function roundToHalfHour(date) {
    const d = new Date(date);
    const min = d.getUTCMinutes();
    if (min === 0 || min === 30) { d.setUTCSeconds(0, 0); return d; }
    if (min < 30) { d.setUTCMinutes(30, 0, 0); }
    else { d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0); }
    return d;
}

// Ensure a scheduledAt is not in the past; if it is, reschedule to ~5min from now
function ensureFutureKickoff(date) {
    if (date.getTime() > Date.now() - 60000) return date;
    const rescheduled = roundToHalfHour(new Date(Date.now() + 5 * 60 * 1000));
    console.log(`Tournament kickoff was past (${date.toISOString()}), rescheduled to ${rescheduled.toISOString()}`);
    return rescheduled;
}

// Cup dates: Saturday at TOURNAMENT_HOUR
function getCupSaturday(seasonStart, week) {
    return getNthWeekdayInSeason(seasonStart, 6, week, TOURNAMENT_HOUR);
}

// Cup final: Sunday at TOURNAMENT_HOUR
function getCupSunday(seasonStart, week) {
    return getNthWeekdayInSeason(seasonStart, 0, week, TOURNAMENT_HOUR);
}

function getCupStageKickoff(seasonStart, week, stage) {
    const slot = CUP_STAGE_SLOTS[stage];
    if (!slot) return getCupSaturday(seasonStart, week);
    return getNthWeekdayInSeason(seasonStart, slot.targetUtcDay, week, slot.hour, slot.minute);
}

function getDayInWeek(seasonStart, day) {
    const date = getDateForSeasonDay(seasonStart, day, 12, 0);
    const utcDay = date.getUTCDay();
    return utcDay === 0 ? 7 : utcDay;
}

function getDayName(seasonStart, day) {
    return getDateForSeasonDay(seasonStart, day, 12, 0).toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: 'UTC'
    });
}

function getNthWeekdayInSeason(seasonStart, targetUtcDay, occurrence, hour = 12, minute = 0) {
    let seen = 0;
    for (let day = 1; day <= 21; day++) {
        const date = getDateForSeasonDay(seasonStart, day, hour, minute);
        if (date.getUTCDay() !== targetUtcDay) continue;
        seen++;
        if (seen === occurrence) return date;
    }

    return getDateForSeasonDay(seasonStart, occurrence, hour, minute);
}

function getCurrentCupWeek(seasonStart, day) {
    let count = 0;
    const maxDay = Math.min(day, 21);
    for (let candidate = 1; candidate <= maxDay; candidate++) {
        const date = getDateForSeasonDay(seasonStart, candidate, 12, 0);
        if (date.getUTCDay() === 6) count++;
    }
    return count;
}

function isLeagueMatchDay(seasonStart, day) {
    return day >= 1 && day <= 28;
}

function getNextLeagueMatchDay(seasonStart, day) {
    for (let candidate = day + 1; candidate <= 28; candidate++) {
        if (isLeagueMatchDay(seasonStart, candidate)) return candidate;
    }
    return null;
}

// Major dates: Days 22-28 at TOURNAMENT_HOUR
function getMajorDate(seasonStart, dayInMajor) {
    return getDateForSeasonDay(seasonStart, 21 + dayInMajor, TOURNAMENT_HOUR);
}

// -- Swiss pairing generator --

function generateSwissPairings(standings, playedPairs) {
    const paired = new Set();
    const matches = [];
    const clubs = [...standings];

    for (let i = 0; i < clubs.length; i++) {
        if (paired.has(clubs[i].clubId)) continue;

        let bestIdx = -1;
        for (let j = i + 1; j < clubs.length; j++) {
            if (paired.has(clubs[j].clubId)) continue;
            const pairKey = [clubs[i].clubId, clubs[j].clubId].sort().join('-');
            if (!playedPairs.has(pairKey)) { bestIdx = j; break; }
        }

        if (bestIdx === -1) {
            for (let j = i + 1; j < clubs.length; j++) {
                if (paired.has(clubs[j].clubId)) continue;
                bestIdx = j; break;
            }
        }

        if (bestIdx === -1) continue;

        const a = clubs[i];
        const b = clubs[bestIdx];
        paired.add(a.clubId);
        paired.add(b.clubId);

        const isHome = Math.random() < 0.5;
        matches.push({
            home: isHome ? a.clubId : b.clubId,
            away: isHome ? b.clubId : a.clubId
        });
    }

    return matches;
}

async function ensureAllRealClubsHaveSquads() {
    const realClubs = await prisma.club.findMany({
        where: { isBot: false },
        select: { id: true }
    });

    for (const club of realClubs) {
        const regenerated = await ensureSquadExists(club.id);
        if (regenerated) {
            console.log(`Recovered missing squad for real club ${club.id}`);
        }
    }
}

async function deleteSeasonsFromNumber(startNumber) {
    const seasons = await prisma.season.findMany({
        where: { number: { gte: startNumber } },
        include: {
            leagues: { select: { id: true } },
            tournaments: { select: { id: true } },
            records: { select: { id: true } }
        },
        orderBy: { number: 'asc' }
    });

    if (seasons.length === 0) {
        return { seasonsDeleted: 0, matchesDeleted: 0 };
    }

    const seasonIds = seasons.map(s => s.id);
    const leagueIds = seasons.flatMap(s => s.leagues.map(l => l.id));
    const tournamentIds = seasons.flatMap(s => s.tournaments.map(t => t.id));

    const matchWhere = [];
    if (leagueIds.length > 0) matchWhere.push({ leagueId: { in: leagueIds } });
    if (tournamentIds.length > 0) matchWhere.push({ tournamentId: { in: tournamentIds } });
    if (startNumber === 1) matchWhere.push({ leagueId: null, tournamentId: null });

    const matches = matchWhere.length > 0
        ? await prisma.match.findMany({ where: { OR: matchWhere }, select: { id: true } })
        : [];
    const matchIds = matches.map(m => m.id);

    if (matchIds.length > 0) {
        await prisma.tacticalSupport.deleteMany({ where: { matchId: { in: matchIds } } });
        await prisma.matchPrediction.deleteMany({ where: { matchId: { in: matchIds } } });
        await prisma.betSelection.deleteMany({ where: { matchId: { in: matchIds } } });
        await prisma.match.deleteMany({ where: { id: { in: matchIds } } });
    }

    if (tournamentIds.length > 0) {
        await prisma.tournamentParticipant.deleteMany({ where: { tournamentId: { in: tournamentIds } } });
        await prisma.tournament.deleteMany({ where: { id: { in: tournamentIds } } });
    }

    if (leagueIds.length > 0) {
        await prisma.leagueClub.deleteMany({ where: { leagueId: { in: leagueIds } } });
        await prisma.league.deleteMany({ where: { id: { in: leagueIds } } });
    }

    await prisma.seasonRecord.deleteMany({ where: { seasonId: { in: seasonIds } } });
    await prisma.hallOfFame.deleteMany({
        where: {
            OR: [
                { seasonId: { in: seasonIds } },
                { seasonNumber: { gte: startNumber } }
            ]
        }
    });
    await prisma.season.deleteMany({ where: { id: { in: seasonIds } } });

    console.log(`Deleted seasons >= ${startNumber}: ${seasons.length} seasons, ${matchIds.length} matches`);
    return { seasonsDeleted: seasons.length, matchesDeleted: matchIds.length };
}

// -- Season lifecycle --

async function startNewSeason(overrideNumber = null) {
    const existing = await prisma.season.findFirst({ where: { active: true } });

    const now = new Date();
    now.setUTCHours(0, 0, 0, 0);
    const startDate = now;

    const lastSeason = await prisma.season.findFirst({ orderBy: { number: 'desc' } });
    const seasonNumber = overrideNumber ?? ((lastSeason?.number || 0) + 1);

    if (overrideNumber != null) {
        if (existing && existing.number < seasonNumber) {
            await endSeason(existing.id);
        }
        await deleteSeasonsFromNumber(seasonNumber);
    } else {
        if (existing) { await endSeason(existing.id); }

        // Delete any leftover SCHEDULED matches (endSeason already does this, but guard
        // against the case where startNewSeason is called with no prior active season)
        await prisma.match.deleteMany({ where: { status: 'SCHEDULED' } });
    }

    const season = await prisma.season.create({
        data: { number: seasonNumber, startedAt: startDate, active: true }
    });

    console.log(`Season ${seasonNumber} created, starting ${startDate.toISOString()}`);
    await ensureAllRealClubsHaveSquads();
    await updateAllPlayerForms();
    const league = await createLeague(season);
    await createWeekendCups(season);

    // Generate the first match day immediately so players have matches right away
    if (league) await generateSwissRound(season, 1);

    return season;
}

async function endSeason(seasonId) {
    const season = await prisma.season.findUnique({
        where: { id: seasonId },
        include: {
            leagues: { include: { clubs: { include: { club: true } } } },
            tournaments: { where: { type: 'MAJOR', status: 'COMPLETED' } }
        }
    });
    if (!season) return;

    for (const league of season.leagues) {
        const sorted = [...league.clubs].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const gdA = a.goalsFor - a.goalsAg;
            const gdB = b.goalsFor - b.goalsAg;
            if (gdB !== gdA) return gdB - gdA;
            return b.goalsFor - a.goalsFor;
        });

        for (let i = 0; i < sorted.length; i++) {
            await prisma.seasonRecord.upsert({
                where: { seasonId_clubId: { seasonId: season.id, clubId: sorted[i].clubId } },
                create: {
                    seasonId: season.id, clubId: sorted[i].clubId,
                    clubName: sorted[i].club.name, leagueName: league.name,
                    points: sorted[i].points, wins: sorted[i].wins,
                    draws: sorted[i].draws, losses: sorted[i].losses,
                    goalsFor: sorted[i].goalsFor, goalsAg: sorted[i].goalsAg,
                    rank: i + 1
                },
                update: {}
            });
        }
    }

    await prisma.season.update({ where: { id: seasonId }, data: { active: false, endedAt: new Date() } });
    await prisma.club.updateMany({ data: { points: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAg: 0 } });
    // Only age-progress and retire BOT players — real club players are never auto-deleted
    await prisma.player.updateMany({ where: { club: { is: { isBot: true } } }, data: { age: { increment: 1 } } });
    await prisma.player.deleteMany({ where: { age: { gt: 35 }, club: { is: { isBot: true } } } });
    await prisma.match.deleteMany({ where: { status: 'SCHEDULED' } });
    console.log(`Season ${season.number} ended.`);
}

// -- Unified League creation --

async function createLeague(season) {
    // Only include real (non-bot) clubs in a fresh season league
    const allRealClubs = await prisma.club.findMany({
        where: { isBot: false },
        select: { id: true, players: { select: { overall: true } } }
    });

    let clubs = allRealClubs.map(c => ({
        id: c.id, isBot: false,
        power: c.players.length > 0 ? Math.round(c.players.reduce((s, p) => s + p.overall, 0) / c.players.length) : 0
    }));

    // Recover any real club that lost all its players (e.g. from repeated test season resets)
    for (const c of allRealClubs) {
        if (c.players.length === 0) {
            await ensureSquadExists(c.id);
            const regen = await prisma.player.findMany({ where: { clubId: c.id }, select: { overall: true } });
            const power = regen.length > 0 ? Math.round(regen.reduce((s, p) => s + p.overall, 0) / regen.length) : 50;
            const existing = clubs.find(x => x.id === c.id);
            if (existing) existing.power = power;
            console.log(`Regenerated squad for real club ${c.id} (had 0 players)`);
        }
    }

    // Need at least 2 clubs for a match
    while (clubs.length < 2) {
        const bot = await createBotClub();
        const bp = await prisma.player.findMany({ where: { clubId: bot.id }, select: { overall: true } });
        clubs.push({ id: bot.id, isBot: true, power: bp.length > 0 ? Math.round(bp.reduce((s, p) => s + p.overall, 0) / bp.length) : 40 });
    }

    // Ensure even count — add at most 1 bot
    if (clubs.length % 2 !== 0) {
        const bot = await createBotClub();
        const bp = await prisma.player.findMany({ where: { clubId: bot.id }, select: { overall: true } });
        clubs.push({ id: bot.id, isBot: true, power: bp.length > 0 ? Math.round(bp.reduce((s, p) => s + p.overall, 0) / bp.length) : 40 });
    }

    // Delete old bot clubs not in this new league that have no match history
    const leagueClubIds = new Set(clubs.map(c => c.id));
    const oldBots = await prisma.club.findMany({ where: { isBot: true, id: { notIn: [...leagueClubIds] } } });
    for (const bot of oldBots) {
        const anyMatch = await prisma.match.count({
            where: { OR: [{ homeClubId: bot.id }, { awayClubId: bot.id }] }
        });
        if (anyMatch === 0) {
            await prisma.player.deleteMany({ where: { clubId: bot.id } });
            await prisma.club.delete({ where: { id: bot.id } }).catch(() => { /* ignore FK conflicts */ });
            console.log(`Deleted unused bot club: ${bot.id}`);
        }
    }

    const league = await prisma.league.create({ data: { seasonId: season.id, name: 'Global League', tier: 1 } });
    for (const club of clubs) {
        await prisma.leagueClub.create({ data: { leagueId: league.id, clubId: club.id } });
    }
    const botCount = clubs.filter(c => c.isBot).length;
    console.log(`Global League created with ${clubs.length} clubs (${botCount} bot${botCount !== 1 ? 's' : ''})`);
    return league;
}

// -- Generate today's Swiss round --

async function generateSwissRound(season, matchDay) {
    const league = await prisma.league.findFirst({
        where: { seasonId: season.id },
        include: { clubs: { include: { club: { select: { id: true, players: { select: { overall: true } } } } } } }
    });
    if (!league) return [];

    const blockingRound = await prisma.match.findFirst({
        where: {
            leagueId: league.id,
            stage: 'LEAGUE',
            status: { in: ['SCHEDULED', 'LIVE'] },
            matchDay: { lt: matchDay }
        },
        select: { matchDay: true },
        orderBy: [{ matchDay: 'asc' }, { scheduledAt: 'asc' }]
    });
    if (blockingRound) {
        console.log(`Swiss round ${matchDay} blocked until round ${blockingRound.matchDay} is completed`);
        return [];
    }

    const existingFixtures = await prisma.match.count({
        where: { leagueId: league.id, matchDay, status: { in: ['SCHEDULED', 'LIVE', 'PLAYED'] } }
    });
    if (existingFixtures > 0) { console.log(`Swiss round ${matchDay} already exists, skipping`); return []; }

    const standings = league.clubs.map(lc => ({
        clubId: lc.clubId, points: lc.points, gd: lc.goalsFor - lc.goalsAg, gf: lc.goalsFor,
        power: lc.club.players.length > 0 ? Math.round(lc.club.players.reduce((s, p) => s + p.overall, 0) / lc.club.players.length) : 0
    })).sort((a, b) => {
        if (matchDay === 1) return b.power - a.power;
        if (b.points !== a.points) return b.points - a.points;
        if (b.gd !== a.gd) return b.gd - a.gd;
        return b.gf - a.gf;
    });

    const playedMatches = await prisma.match.findMany({
        where: { leagueId: league.id, status: 'PLAYED' },
        select: { homeClubId: true, awayClubId: true }
    });
    const playedPairs = new Set();
    for (const m of playedMatches) { playedPairs.add([m.homeClubId, m.awayClubId].sort().join('-')); }

    const pairings = generateSwissPairings(standings, playedPairs);
    const seasonStart = new Date(season.startedAt);
    const { hour, minute } = randomLeagueTime();
    let scheduledAt = getDateForSeasonDay(seasonStart, matchDay, hour, minute);
    // If the computed time is already past, schedule 5 minutes from now (rounded to :00/:30)
    if (scheduledAt.getTime() < Date.now() - 60000) {
        scheduledAt = roundToHalfHour(new Date(Date.now() + 5 * 60 * 1000));
        console.log(`Swiss round ${matchDay}: computed time was past, rescheduled to ${scheduledAt.toISOString()}`);
    }

    const created = [];
    for (const pair of pairings) {
        const match = await prisma.match.create({
            data: {
                homeClubId: pair.home, awayClubId: pair.away,
                status: 'SCHEDULED', scheduledAt, matchReport: '{}',
                refereeJson: JSON.stringify(pickReferee()),
                leagueId: league.id, stage: 'LEAGUE', matchDay
            }
        });
        created.push(match);
    }
    console.log(`Swiss round ${matchDay}: ${created.length} matches for ${scheduledAt.toISOString()}`);
    return created;
}

// -- Add new club to current season's league --

async function addClubToLeague(clubId) {
    const season = await prisma.season.findFirst({ where: { active: true } });
    if (!season) return;
    const league = await prisma.league.findFirst({ where: { seasonId: season.id } });
    if (!league) return;

    const existing = await prisma.leagueClub.findFirst({ where: { leagueId: league.id, clubId } });
    if (existing) return;

    // Find any bot(s) currently in the league
    const leagueClubs = await prisma.leagueClub.findMany({
        where: { leagueId: league.id },
        include: { club: { select: { id: true, isBot: true } } }
    });
    const botsInLeague = leagueClubs.filter(lc => lc.club.isBot);

    let freedClubId = null;

    if (botsInLeague.length > 0) {
        // Remove the bot — replace it with this new real club
        const botEntry = botsInLeague[0];
        const botId = botEntry.clubId;

        // Find the real club that was scheduled to face this bot (to re-pair them)
        const botMatch = await prisma.match.findFirst({
            where: {
                status: 'SCHEDULED', leagueId: league.id,
                OR: [{ homeClubId: botId }, { awayClubId: botId }]
            }
        });
        if (botMatch) {
            freedClubId = botMatch.homeClubId === botId ? botMatch.awayClubId : botMatch.homeClubId;
        }

        // Delete ALL the bot's scheduled matches
        await prisma.match.deleteMany({
            where: { status: 'SCHEDULED', OR: [{ homeClubId: botId }, { awayClubId: botId }] }
        });

        // Remove bot from league
        await prisma.leagueClub.delete({ where: { id: botEntry.id } });

        // Delete the bot club entirely if it has no match history
        const anyMatch = await prisma.match.count({
            where: { OR: [{ homeClubId: botId }, { awayClubId: botId }] }
        });
        if (anyMatch === 0) {
            await prisma.player.deleteMany({ where: { clubId: botId } });
            await prisma.club.delete({ where: { id: botId } }).catch(() => { });
            console.log(`Bot ${botId} removed from league and deleted`);
        } else {
            console.log(`Bot ${botId} removed from league (kept in DB — has match history)`);
        }
    }

    // Add the new real club to the league
    await prisma.leagueClub.create({ data: { leagueId: league.id, clubId } });

    // If a real club was freed from a bot match, pair it immediately with the new club
    if (freedClubId) {
        // Use the same scheduled time + matchDay as other current league matches
        const existingLeagueMatch = await prisma.match.findFirst({
            where: { leagueId: league.id, status: 'SCHEDULED' },
            orderBy: { scheduledAt: 'asc' }
        });
        if (existingLeagueMatch) {
            await prisma.match.create({
                data: {
                    homeClubId: freedClubId, awayClubId: clubId,
                    status: 'SCHEDULED', scheduledAt: existingLeagueMatch.scheduledAt,
                    matchReport: '{}', refereeJson: JSON.stringify(pickReferee()),
                    leagueId: league.id, stage: 'LEAGUE', matchDay: existingLeagueMatch.matchDay
                }
            });
            console.log(`Bot replaced: ${freedClubId} vs ${clubId} (day ${existingLeagueMatch.matchDay})`);
        }
    }

    // Ensure even count — add 1 bot only if still odd
    const newCount = await prisma.leagueClub.count({ where: { leagueId: league.id } });
    if (newCount % 2 !== 0) {
        const bot = await createBotClub();
        await prisma.leagueClub.create({ data: { leagueId: league.id, clubId: bot.id } });
        console.log(`Added bot to keep league even (${newCount + 1} clubs total)`);
    }

    console.log(`Club ${clubId} added to Global League (${newCount % 2 === 0 ? newCount : newCount + 1} clubs)`);
}

// -- Weekend Cups --

async function createWeekendCups(season) {
    const usedNames = [];
    for (let week = 1; week <= 3; week++) {
        const available = CUP_NAMES.filter(n => !usedNames.includes(n));
        const name = available[Math.floor(Math.random() * available.length)];
        usedNames.push(name);
        await prisma.tournament.create({
            data: { seasonId: season.id, name, type: 'CUP', week, status: 'UPCOMING', prizePool: 500000 }
        });
        console.log(`Weekend Cup "${name}" created for week ${week}`);
    }
}

async function startWeekendCup(tournamentId) {
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId }, include: { season: true }
    });
    if (!tournament || tournament.status !== 'UPCOMING') return;

    // Top 32 real clubs by squad OVR participate
    const allClubs = await prisma.club.findMany({
        where: { isBot: false },
        select: { id: true, name: true, isBot: true, players: { select: { overall: true } } }
    });

    const realClubs = allClubs.map(c => ({
        id: c.id, name: c.name, isBot: false,
        power: c.players.length > 0 ? c.players.reduce((s, p) => s + p.overall, 0) / c.players.length : 0
    })).sort((a, b) => b.power - a.power).slice(0, 32);

    // Pad to next power of 2 with bots
    let bracketSize = 2;
    while (bracketSize < realClubs.length) bracketSize *= 2;

    const bots = [];
    while (realClubs.length + bots.length < bracketSize) {
        const bot = await createBotClub();
        bots.push({ id: bot.id, name: bot.name, isBot: true, power: 40 });
    }

    // Pair real clubs against each other first (seeded: 1v last, 2v second-last, etc.)
    // Only leftover real clubs (if odd) face bots
    const shuffledReal = [...realClubs];
    const round1 = [];

    // If odd number of real clubs, one real club will face a bot
    if (shuffledReal.length % 2 !== 0 && bots.length > 0) {
        // Lowest-seeded real club plays the strongest bot
        const lastReal = shuffledReal.pop();
        const firstBot = bots.shift();
        round1.push({ home: lastReal.id, away: firstBot.id });
    }

    // Pair remaining real clubs: top seed vs bottom seed
    for (let i = 0; i < shuffledReal.length / 2; i++) {
        round1.push({ home: shuffledReal[i].id, away: shuffledReal[shuffledReal.length - 1 - i].id });
    }

    // Pair remaining bots against each other
    for (let i = 0; i < bots.length; i += 2) {
        if (i + 1 < bots.length) {
            round1.push({ home: bots[i].id, away: bots[i + 1].id });
        }
    }

    const participants = [...realClubs, ...bots];
    // Re-sort for seed assignment
    participants.sort((a, b) => b.power - a.power);
    for (let i = 0; i < participants.length; i++) {
        await prisma.tournamentParticipant.create({
            data: { tournamentId: tournament.id, clubId: participants[i].id, clubName: participants[i].name, seed: i + 1 }
        });
    }

    const stageName = getCupStageName(round1.length);
    const seasonStart = new Date(tournament.season.startedAt);
    const kickoff = ensureFutureKickoff(getCupStageKickoff(seasonStart, tournament.week, stageName));

    for (const match of round1) {
        await prisma.match.create({
            data: {
                homeClubId: match.home, awayClubId: match.away,
                status: 'SCHEDULED', scheduledAt: kickoff, matchReport: '{}',
                refereeJson: JSON.stringify(pickReferee()),
                tournamentId: tournament.id, stage: stageName
            }
        });
    }

    await prisma.tournament.update({ where: { id: tournament.id }, data: { status: 'ACTIVE' } });
    console.log(`Cup "${tournament.name}" started with ${participants.length} teams. First round: ${stageName}`);
}

async function startOverdueWeekendCup(season, currentCupWeek) {
    if (currentCupWeek < 1) return false;

    const overdueCup = await prisma.tournament.findFirst({
        where: {
            seasonId: season.id,
            type: 'CUP',
            status: 'UPCOMING',
            week: { lte: Math.min(currentCupWeek, 3) },
        },
        orderBy: { week: 'asc' }
    });

    if (!overdueCup) return false;
    await startWeekendCup(overdueCup.id);
    return true;
}

function getCupStageName(matchCount) {
    if (matchCount >= 32) return 'RO64';
    if (matchCount >= 16) return 'RO32';
    if (matchCount >= 8) return 'RO16';
    if (matchCount >= 4) return 'QF';
    if (matchCount >= 2) return 'SF';
    return 'FINAL';
}

function getNextStage(stage) {
    const order = ['RO64', 'RO32', 'RO16', 'QF', 'SF', 'FINAL'];
    const idx = order.indexOf(stage);
    return idx >= 0 && idx < order.length - 1 ? order[idx + 1] : null;
}

async function advanceCupRound(tournamentId) {
    const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!tournament || tournament.status !== 'ACTIVE') return;

    const matches = await prisma.match.findMany({ where: { tournamentId, status: 'PLAYED' }, orderBy: { playedAt: 'desc' } });
    const scheduled = await prisma.match.findMany({ where: { tournamentId, status: { in: ['SCHEDULED', 'LIVE'] } } });
    if (scheduled.length > 0) return;

    const lastStage = matches[0]?.stage;
    if (!lastStage) return;

    if (lastStage === 'FINAL') {
        const finalMatch = matches[0];
        const winnerId = getMatchWinner(finalMatch);
        const winner = await prisma.club.findUnique({ where: { id: winnerId }, select: { name: true } });

        await prisma.tournament.update({ where: { id: tournamentId }, data: { status: 'COMPLETED', winnerId, winnerName: winner?.name || 'Unknown' } });

        const prize = tournament.prizePool || 500000;
        await prisma.club.update({ where: { id: winnerId }, data: { balance: { increment: prize } } });

        const season = await prisma.season.findUnique({ where: { id: tournament.seasonId } });
        await prisma.hallOfFame.create({
            data: {
                seasonId: tournament.seasonId, seasonNumber: season?.number || 0,
                clubId: winnerId, clubName: winner?.name || 'Unknown',
                tournamentType: 'CUP', tournamentName: tournament.name, reward: prize
            }
        });

        await prisma.tournamentParticipant.updateMany({ where: { tournamentId, clubId: { not: winnerId } }, data: { eliminated: true } });
        console.log(`Cup "${tournament.name}" won by ${winner?.name}!`);
        return;
    }

    const lastRoundMatches = matches.filter(m => m.stage === lastStage).sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    const winners = lastRoundMatches.map(m => getMatchWinner(m));
    const losers = lastRoundMatches.map(m => getMatchLoser(m));
    for (const loserId of losers) {
        await prisma.tournamentParticipant.updateMany({ where: { tournamentId, clubId: loserId }, data: { eliminated: true } });
    }

    const nextStage = getNextStage(lastStage);
    if (!nextStage || winners.length < 2) return;

    const nextMatches = [];
    for (let i = 0; i < winners.length; i += 2) {
        if (i + 1 < winners.length) nextMatches.push({ home: winners[i], away: winners[i + 1] });
    }

    const season = await prisma.season.findUnique({ where: { id: tournament.seasonId } });
    const scheduledAt = ensureFutureKickoff(getCupStageKickoff(new Date(season.startedAt), tournament.week, nextStage));

    for (const match of nextMatches) {
        await prisma.match.create({
            data: {
                homeClubId: match.home, awayClubId: match.away,
                status: 'SCHEDULED', scheduledAt, matchReport: '{}',
                refereeJson: JSON.stringify(pickReferee()),
                tournamentId, stage: nextStage
            }
        });
    }
    console.log(`Cup "${tournament.name}": advanced to ${nextStage} (${nextMatches.length} matches)`);
}

// -- Major Tournament --

async function startMajor(seasonId) {
    const season = await prisma.season.findUnique({
        where: { id: seasonId },
        include: {
            leagues: { include: { clubs: { include: { club: true }, orderBy: [{ points: 'desc' }, { goalsFor: 'desc' }] } } },
            tournaments: { where: { type: 'CUP', status: 'COMPLETED' } }
        }
    });
    if (!season) return;

    const qualified = new Map();
    for (const league of season.leagues) {
        const sorted = [...league.clubs].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            const gdA = a.goalsFor - a.goalsAg; const gdB = b.goalsFor - b.goalsAg;
            if (gdB !== gdA) return gdB - gdA;
            return b.goalsFor - a.goalsFor;
        });
        for (let i = 0; i < Math.min(16, sorted.length); i++) {
            qualified.set(sorted[i].clubId, { id: sorted[i].clubId, name: sorted[i].club.name, source: 'league' });
        }
    }

    for (const cup of season.tournaments) {
        if (cup.winnerId && !qualified.has(cup.winnerId)) {
            const winner = await prisma.club.findUnique({ where: { id: cup.winnerId }, select: { name: true } });
            qualified.set(cup.winnerId, { id: cup.winnerId, name: winner?.name || 'Unknown', source: 'wildcard' });
        }
    }

    if (qualified.size < 16) {
        for (const league of season.leagues) {
            const sorted = [...league.clubs].sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                return (b.goalsFor - b.goalsAg) - (a.goalsFor - a.goalsAg);
            });
            for (const lc of sorted) {
                if (qualified.size >= 16) break;
                if (!qualified.has(lc.clubId)) qualified.set(lc.clubId, { id: lc.clubId, name: lc.club.name, source: 'fill' });
            }
        }
    }

    const major = await prisma.tournament.create({
        data: { seasonId: season.id, name: `World Cup Season ${season.number}`, type: 'MAJOR', week: 4, status: 'ACTIVE', prizePool: 5000000 }
    });

    const qualifiedArr = Array.from(qualified.values());
    const groupCount = Math.min(4, Math.floor(qualifiedArr.length / 4));
    const groups = ['A', 'B', 'C', 'D'].slice(0, groupCount);

    for (let i = 0; i < qualifiedArr.length && i < groupCount * 4; i++) {
        const groupIdx = i % groupCount;
        await prisma.tournamentParticipant.create({
            data: { tournamentId: major.id, clubId: qualifiedArr[i].id, clubName: qualifiedArr[i].name, groupLetter: groups[groupIdx], seed: i + 1 }
        });
    }

    const seasonStart = new Date(season.startedAt);
    for (const group of groups) {
        const gp = await prisma.tournamentParticipant.findMany({ where: { tournamentId: major.id, groupLetter: group } });
        const ids = gp.map(p => p.clubId);
        const groupRounds = generateRoundRobin(ids);
        for (let round = 0; round < Math.min(groupRounds.length, 3); round++) {
            const scheduledAt = ensureFutureKickoff(getMajorDate(seasonStart, round + 1));
            for (const match of groupRounds[round]) {
                await prisma.match.create({
                    data: {
                        homeClubId: match.home, awayClubId: match.away,
                        status: 'SCHEDULED', scheduledAt, matchReport: '{}',
                        refereeJson: JSON.stringify(pickReferee()),
                        tournamentId: major.id, stage: 'GROUP', matchDay: round + 1
                    }
                });
            }
        }
    }
    console.log(`Major "${major.name}" created with ${qualifiedArr.length} teams in ${groupCount} groups`);
    return major;
}

function generateRoundRobin(teamIds) {
    const teams = [...teamIds];
    if (teams.length % 2 !== 0) teams.push(null);
    const rounds = []; const half = teams.length / 2;
    const fixed = teams[0]; const rotating = teams.slice(1);
    for (let round = 0; round < teams.length - 1; round++) {
        const matches = []; const current = [fixed, ...rotating];
        for (let i = 0; i < half; i++) {
            const home = current[i]; const away = current[current.length - 1 - i];
            if (home !== null && away !== null) {
                if (round % 2 === 0) matches.push({ home, away });
                else matches.push({ home: away, away: home });
            }
        }
        rounds.push(matches); rotating.unshift(rotating.pop());
    }
    return rounds;
}

async function advanceMajorStage(tournamentId) {
    const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId }, include: { season: true } });
    if (!tournament || tournament.type !== 'MAJOR' || tournament.status !== 'ACTIVE') return;

    const scheduled = await prisma.match.count({ where: { tournamentId, status: { in: ['SCHEDULED', 'LIVE'] } } });
    if (scheduled > 0) return;

    const playedMatches = await prisma.match.findMany({ where: { tournamentId, status: 'PLAYED' }, orderBy: { playedAt: 'desc' } });
    if (playedMatches.length === 0) return;

    const lastStage = playedMatches[0].stage;
    const seasonStart = new Date(tournament.season.startedAt);

    if (lastStage === 'GROUP') {
        const participants = await prisma.tournamentParticipant.findMany({ where: { tournamentId } });
        const groups = {};
        for (const p of participants) {
            if (!p.groupLetter) continue;
            if (!groups[p.groupLetter]) groups[p.groupLetter] = [];
            groups[p.groupLetter].push(p);
        }

        const advancers = [];
        for (const [letter, members] of Object.entries(groups)) {
            members.sort((a, b) => {
                if (b.groupPoints !== a.groupPoints) return b.groupPoints - a.groupPoints;
                const gdA = a.groupGF - a.groupGA; const gdB = b.groupGF - b.groupGA;
                if (gdB !== gdA) return gdB - gdA;
                return b.groupGF - a.groupGF;
            });
            for (let i = 0; i < Math.min(2, members.length); i++) advancers.push({ clubId: members[i].clubId, groupRank: i + 1, group: letter });
            for (let i = 2; i < members.length; i++) await prisma.tournamentParticipant.update({ where: { id: members[i].id }, data: { eliminated: true } });
        }

        const groupLetters = Object.keys(groups).sort();
        const qfPairings = [];
        if (groupLetters.length >= 4) {
            const pairMap = [[groupLetters[0], 1, groupLetters[1], 2], [groupLetters[1], 1, groupLetters[0], 2], [groupLetters[2], 1, groupLetters[3], 2], [groupLetters[3], 1, groupLetters[2], 2]];
            for (const [g1, r1, g2, r2] of pairMap) {
                const home = advancers.find(a => a.group === g1 && a.groupRank === r1);
                const away = advancers.find(a => a.group === g2 && a.groupRank === r2);
                if (home && away) qfPairings.push({ home: home.clubId, away: away.clubId });
            }
        } else if (groupLetters.length >= 2) {
            const pairMap = [[groupLetters[0], 1, groupLetters[1], 2], [groupLetters[1], 1, groupLetters[0], 2]];
            for (const [g1, r1, g2, r2] of pairMap) {
                const home = advancers.find(a => a.group === g1 && a.groupRank === r1);
                const away = advancers.find(a => a.group === g2 && a.groupRank === r2);
                if (home && away) qfPairings.push({ home: home.clubId, away: away.clubId });
            }
        }

        const stage = qfPairings.length > 2 ? 'QF' : 'SF';
        const scheduledAt = ensureFutureKickoff(getMajorDate(seasonStart, 5));
        for (const pair of qfPairings) {
            await prisma.match.create({
                data: { homeClubId: pair.home, awayClubId: pair.away, status: 'SCHEDULED', scheduledAt, matchReport: '{}', refereeJson: JSON.stringify(pickReferee()), tournamentId, stage }
            });
        }
        console.log(`Major: Group stage complete. ${stage} generated (${qfPairings.length} matches)`);

    } else if (lastStage === 'QF') {
        const qfMatches = playedMatches.filter(m => m.stage === 'QF').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
        const winners = qfMatches.map(m => getMatchWinner(m));
        const losers = qfMatches.map(m => getMatchLoser(m));
        for (const l of losers) await prisma.tournamentParticipant.updateMany({ where: { tournamentId, clubId: l }, data: { eliminated: true } });
        const scheduledAt = ensureFutureKickoff(getMajorDate(seasonStart, 6));
        for (let i = 0; i < winners.length; i += 2) {
            if (i + 1 < winners.length) await prisma.match.create({ data: { homeClubId: winners[i], awayClubId: winners[i + 1], status: 'SCHEDULED', scheduledAt, matchReport: '{}', refereeJson: JSON.stringify(pickReferee()), tournamentId, stage: 'SF' } });
        }
        console.log(`Major: QF complete. SF generated.`);

    } else if (lastStage === 'SF') {
        const sfMatches = playedMatches.filter(m => m.stage === 'SF').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
        const winners = sfMatches.map(m => getMatchWinner(m));
        const losers = sfMatches.map(m => getMatchLoser(m));
        const finalDate = ensureFutureKickoff(getMajorDate(seasonStart, 7));
        if (winners.length >= 2) await prisma.match.create({ data: { homeClubId: winners[0], awayClubId: winners[1], status: 'SCHEDULED', scheduledAt: finalDate, matchReport: '{}', refereeJson: JSON.stringify(pickReferee()), tournamentId, stage: 'FINAL' } });
        if (losers.length >= 2) await prisma.match.create({ data: { homeClubId: losers[0], awayClubId: losers[1], status: 'SCHEDULED', scheduledAt: finalDate, matchReport: '{}', refereeJson: JSON.stringify(pickReferee()), tournamentId, stage: 'THIRD' } });
        for (const l of losers) await prisma.tournamentParticipant.updateMany({ where: { tournamentId, clubId: l }, data: { eliminated: true } });
        console.log(`Major: SF complete. Final + Third-place generated.`);

    } else if (lastStage === 'FINAL' || lastStage === 'THIRD') {
        const finalMatch = playedMatches.find(m => m.stage === 'FINAL');
        if (finalMatch) {
            const winnerId = getMatchWinner(finalMatch);
            const winner = await prisma.club.findUnique({ where: { id: winnerId }, select: { name: true } });
            await prisma.tournament.update({ where: { id: tournamentId }, data: { status: 'COMPLETED', winnerId, winnerName: winner?.name } });
            await prisma.season.update({ where: { id: tournament.seasonId }, data: { championClubId: winnerId, championClubName: winner?.name } });
            await prisma.club.update({ where: { id: winnerId }, data: { balance: { increment: tournament.prizePool || 5000000 } } });
            const loserId = getMatchLoser(finalMatch);
            await prisma.club.update({ where: { id: loserId }, data: { balance: { increment: Math.floor((tournament.prizePool || 5000000) / 2) } } });
            const season2 = await prisma.season.findUnique({ where: { id: tournament.seasonId } });
            await prisma.hallOfFame.create({
                data: { seasonId: tournament.seasonId, seasonNumber: season2?.number || 0, clubId: winnerId, clubName: winner?.name || 'Unknown', tournamentType: 'MAJOR', tournamentName: tournament.name, reward: tournament.prizePool || 5000000 }
            });
            await prisma.tournamentParticipant.updateMany({ where: { tournamentId, clubId: { not: winnerId } }, data: { eliminated: true } });
            console.log(`MAJOR "${tournament.name}" won by ${winner?.name}! Season champion!`);
        }
    }
}

// -- Match result helpers --

function getMatchWinner(match) {
    if (match.homeScore > match.awayScore) return match.homeClubId;
    if (match.awayScore > match.homeScore) return match.awayClubId;
    if (match.penaltyHome != null && match.penaltyAway != null) {
        return match.penaltyHome > match.penaltyAway ? match.homeClubId : match.awayClubId;
    }
    return match.homeClubId;
}

function getMatchLoser(match) {
    const winner = getMatchWinner(match);
    return winner === match.homeClubId ? match.awayClubId : match.homeClubId;
}

// -- League standings update --

async function updateLeagueStandings(leagueId, homeClubId, awayClubId, homeScore, awayScore) {
    const isHomeWin = homeScore > awayScore;
    const isDraw = homeScore === awayScore;

    await prisma.leagueClub.updateMany({
        where: { leagueId, clubId: homeClubId },
        data: {
            goalsFor: { increment: homeScore }, goalsAg: { increment: awayScore },
            ...(isHomeWin ? { wins: { increment: 1 }, points: { increment: 3 } } : {}),
            ...(isDraw ? { draws: { increment: 1 }, points: { increment: 1 } } : {}),
            ...(!isHomeWin && !isDraw ? { losses: { increment: 1 } } : {})
        }
    });
    await prisma.leagueClub.updateMany({
        where: { leagueId, clubId: awayClubId },
        data: {
            goalsFor: { increment: awayScore }, goalsAg: { increment: homeScore },
            ...(!isHomeWin && !isDraw ? { wins: { increment: 1 }, points: { increment: 3 } } : {}),
            ...(isDraw ? { draws: { increment: 1 }, points: { increment: 1 } } : {}),
            ...(isHomeWin ? { losses: { increment: 1 } } : {})
        }
    });
}

async function updateGroupStandings(tournamentId, homeClubId, awayClubId, homeScore, awayScore) {
    const isHomeWin = homeScore > awayScore;
    const isDraw = homeScore === awayScore;

    await prisma.tournamentParticipant.updateMany({
        where: { tournamentId, clubId: homeClubId },
        data: {
            groupGF: { increment: homeScore }, groupGA: { increment: awayScore },
            ...(isHomeWin ? { groupWins: { increment: 1 }, groupPoints: { increment: 3 } } : {}),
            ...(isDraw ? { groupDraws: { increment: 1 }, groupPoints: { increment: 1 } } : {}),
            ...(!isHomeWin && !isDraw ? { groupLosses: { increment: 1 } } : {})
        }
    });
    await prisma.tournamentParticipant.updateMany({
        where: { tournamentId, clubId: awayClubId },
        data: {
            groupGF: { increment: awayScore }, groupGA: { increment: homeScore },
            ...(!isHomeWin && !isDraw ? { groupWins: { increment: 1 }, groupPoints: { increment: 3 } } : {}),
            ...(isDraw ? { groupDraws: { increment: 1 }, groupPoints: { increment: 1 } } : {}),
            ...(isHomeWin ? { groupLosses: { increment: 1 } } : {})
        }
    });
}

// Pull forward future SCHEDULED league matches to today if today has no fixtures yet
async function pullForwardLeagueMatches(season, today) {
    const league = await prisma.league.findFirst({ where: { seasonId: season.id } });
    if (!league) return;

    const todayCount = await prisma.match.count({
        where: { leagueId: league.id, matchDay: today, status: { in: ['SCHEDULED', 'LIVE', 'PLAYED'] } }
    });
    if (todayCount > 0) return; // today already has fixtures

    // Find the earliest future SCHEDULED round
    const futureMatch = await prisma.match.findFirst({
        where: { leagueId: league.id, stage: 'LEAGUE', status: 'SCHEDULED', matchDay: { gt: today } },
        orderBy: { matchDay: 'asc' },
        select: { matchDay: true }
    });
    if (!futureMatch) return;

    const seasonStart = new Date(season.startedAt);
    const { hour, minute } = randomLeagueTime();
    let scheduledAt = getDateForSeasonDay(seasonStart, today, hour, minute);
    if (scheduledAt.getTime() < Date.now() - 60000) {
        scheduledAt = roundToHalfHour(new Date(Date.now() + 5 * 60 * 1000));
    }

    const updated = await prisma.match.updateMany({
        where: { leagueId: league.id, stage: 'LEAGUE', status: 'SCHEDULED', matchDay: futureMatch.matchDay },
        data: { matchDay: today, scheduledAt }
    });
    console.log(`Pulled forward ${updated.count} league matches from day ${futureMatch.matchDay} to day ${today} (${scheduledAt.toISOString()})`);
}

// -- Season day processing --

async function processSeasonDay(season) {
    const day = getSeasonDay(season);
    const week = getSeasonWeek(day);
    const seasonStart = new Date(season.startedAt);
    const dayInWeek = getDayInWeek(seasonStart, day);
    const currentCupWeek = getCurrentCupWeek(seasonStart, day);

    console.log(`Season ${season.number} -- Day ${day}, Week ${week}, DayInWeek ${dayInWeek}`);

    if (day > 28) { await endSeason(season.id); return 'SEASON_END'; }

    // League: runs every day 1-28
    if (isLeagueMatchDay(seasonStart, day)) {
        await pullForwardLeagueMatches(season, day);
        await generateSwissRound(season, day);
    }

    // Cups: only during weeks 1-3 (days 1-21)
    if (day <= 21 && currentCupWeek >= 1) {
        await startOverdueWeekendCup(season, currentCupWeek);
    }

    if (day <= 21 && dayInWeek === 6) {
        const cup = await prisma.tournament.findFirst({ where: { seasonId: season.id, type: 'CUP', week: currentCupWeek, status: 'UPCOMING' } });
        if (cup) { await startWeekendCup(cup.id); }
    }

    // Major: starts on day 22
    if (day >= 22) {
        const existingMajor = await prisma.tournament.findFirst({ where: { seasonId: season.id, type: 'MAJOR' } });
        if (!existingMajor) { await startMajor(season.id); }
    }

    return 'OK';
}

// -- Post-match processing --

async function postMatchProcessing() {
    const recentCutoff = new Date(Date.now() - 15 * 60 * 1000);
    const recentMatches = await prisma.match.findMany({
        where: { status: 'PLAYED', statsProcessed: false, playedAt: { gte: recentCutoff }, OR: [{ leagueId: { not: null } }, { tournamentId: { not: null } }] }
    });

    for (const match of recentMatches) {
        if (match.leagueId) await updateLeagueStandings(match.leagueId, match.homeClubId, match.awayClubId, match.homeScore, match.awayScore);
        if (match.tournamentId && match.stage === 'GROUP') await updateGroupStandings(match.tournamentId, match.homeClubId, match.awayClubId, match.homeScore, match.awayScore);
    }

    // Mark all processed matches so they won't be counted again
    if (recentMatches.length > 0) {
        await prisma.match.updateMany({
            where: { id: { in: recentMatches.map(m => m.id) } },
            data: { statsProcessed: true }
        });
    }

    const tournamentIds = [...new Set(recentMatches.filter(m => m.tournamentId).map(m => m.tournamentId))];
    for (const tid of tournamentIds) {
        const tournament = await prisma.tournament.findUnique({ where: { id: tid } });
        if (tournament?.type === 'CUP') await advanceCupRound(tid);
        else if (tournament?.type === 'MAJOR') await advanceMajorStage(tid);
    }
}

// -- Recalculate all league standings from scratch (debug / repair) --

async function recalculateAllLeagueStandings() {
    const season = await prisma.season.findFirst({ where: { active: true } });
    if (!season) return { error: 'No active season' };

    const league = await prisma.league.findFirst({ where: { seasonId: season.id } });
    if (!league) return { error: 'No league found' };

    // Reset all league club standings
    await prisma.leagueClub.updateMany({
        where: { leagueId: league.id },
        data: { points: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAg: 0 }
    });

    // Re-apply all played league matches
    const matches = await prisma.match.findMany({
        where: { leagueId: league.id, status: 'PLAYED' },
        select: { id: true, homeClubId: true, awayClubId: true, homeScore: true, awayScore: true }
    });
    for (const m of matches) {
        await updateLeagueStandings(league.id, m.homeClubId, m.awayClubId, m.homeScore, m.awayScore);
    }

    // Mark all league matches as stats-processed
    await prisma.match.updateMany({
        where: { leagueId: league.id, status: 'PLAYED' },
        data: { statsProcessed: true }
    });

    // Also recalculate Club table stats (league-only)
    const allClubs = await prisma.club.findMany({ select: { id: true } });
    const clubStats = {};
    for (const c of allClubs) clubStats[c.id] = { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAg: 0, points: 0 };
    for (const m of matches) {
        const h = clubStats[m.homeClubId], a = clubStats[m.awayClubId];
        if (!h || !a) continue;
        h.goalsFor += m.homeScore; h.goalsAg += m.awayScore;
        a.goalsFor += m.awayScore; a.goalsAg += m.homeScore;
        if (m.homeScore > m.awayScore) { h.wins++; h.points += 3; a.losses++; }
        else if (m.homeScore < m.awayScore) { a.wins++; a.points += 3; h.losses++; }
        else { h.draws++; h.points += 1; a.draws++; a.points += 1; }
    }
    for (const [id, s] of Object.entries(clubStats)) {
        await prisma.club.update({ where: { id }, data: { wins: s.wins, draws: s.draws, losses: s.losses, goalsFor: s.goalsFor, goalsAg: s.goalsAg, points: s.points } });
    }

    console.log(`Recalculated standings: ${matches.length} league matches, ${allClubs.length} clubs updated`);
    return { recalculated: matches.length, clubsUpdated: allClubs.length, leagueId: league.id };
}

// -- Schedule info for frontend --

async function getSeasonScheduleInfo() {
    const season = await prisma.season.findFirst({ where: { active: true } });

    const now = new Date();
    const dow = now.getUTCDay();
    const daysUntilMonday = dow === 1 ? 0 : ((8 - dow) % 7) || 7;
    const nextMonday = new Date(now);
    nextMonday.setUTCDate(nextMonday.getUTCDate() + daysUntilMonday);
    nextMonday.setUTCHours(0, 0, 0, 0);

    function buildCalendar(start) {
        const days = [];
        for (let d = 1; d <= 28; d++) {
            const week = Math.ceil(d / 7);
            const dayInWeek = getDayInWeek(start, d);
            const dayName = getDayName(start, d);

            const events = [];
            if (isLeagueMatchDay(start, d)) {
                events.push({ type: 'LEAGUE', time: null, randomRange: '10:00–20:00' });
            }

            if (d <= 21 && dayInWeek === 6) events.push({ type: 'CUP', time: getDateForSeasonDay(start, d, TOURNAMENT_HOUR).toISOString() });
            if (d <= 21 && dayInWeek === 7) events.push({ type: 'CUP_FINAL', time: getDateForSeasonDay(start, d, TOURNAMENT_HOUR).toISOString() });
            if (d >= 22) events.push({ type: 'MAJOR', time: getDateForSeasonDay(start, d, TOURNAMENT_HOUR).toISOString() });

            days.push({ day: d, week, dayInWeek, dayName, date: getDateForSeasonDay(start, d, 12).toISOString(), events });
        }
        return { days };
    }

    if (!season) {
        const cal = buildCalendar(nextMonday);
        const lastSeason = await prisma.season.findFirst({ orderBy: { number: 'desc' } });
        return { active: false, nextSeasonStart: nextMonday.toISOString(), nextSeasonNumber: (lastSeason?.number || 0) + 1, ...cal };
    }

    const day = getSeasonDay(season);
    const week = getSeasonWeek(day);
    const seasonStart = new Date(season.startedAt);
    const dayInWeek = getDayInWeek(seasonStart, day);

    let phase = 'LEAGUE';
    if (day <= 21 && dayInWeek >= 6) phase = 'LEAGUE_CUP';
    if (day >= 22) phase = 'LEAGUE_MAJOR';

    const cal = buildCalendar(seasonStart);

    return {
        active: true, seasonId: season.id, seasonNumber: season.number,
        startedAt: season.startedAt, day, week, dayInWeek, phase,
        totalDays: 28, daysRemaining: Math.max(0, 28 - day), ...cal
    };
}

// -- Replace bots with real clubs in active cups --

async function repairCupBots() {
    const season = await prisma.season.findFirst({ where: { active: true } });
    if (!season) return { repaired: 0 };

    const activeCups = await prisma.tournament.findMany({
        where: { seasonId: season.id, type: 'CUP', status: 'ACTIVE' }
    });

    let totalRepaired = 0;

    for (const cup of activeCups) {
        // Find SCHEDULED matches with at least one bot
        const scheduledMatches = await prisma.match.findMany({
            where: { tournamentId: cup.id, status: 'SCHEDULED' },
            include: { homeClub: { select: { id: true, isBot: true } }, awayClub: { select: { id: true, isBot: true } } }
        });

        const botMatches = scheduledMatches.filter(m => m.homeClub.isBot || m.awayClub.isBot);
        if (botMatches.length === 0) continue;

        // Get all clubs already in this tournament
        const participants = await prisma.tournamentParticipant.findMany({ where: { tournamentId: cup.id } });
        const participantClubIds = new Set(participants.map(p => p.clubId));

        // Find real clubs NOT in this tournament, ranked by OVR
        const missingClubs = await prisma.club.findMany({
            where: { isBot: false, id: { notIn: [...participantClubIds] } },
            select: { id: true, name: true, players: { select: { overall: true } } }
        });

        const ranked = missingClubs.map(c => ({
            id: c.id, name: c.name,
            power: c.players.length > 0 ? c.players.reduce((s, p) => s + p.overall, 0) / c.players.length : 0
        })).sort((a, b) => b.power - a.power);

        if (ranked.length === 0) continue;

        // Replace bots in scheduled matches with real clubs
        for (const match of botMatches) {
            if (ranked.length === 0) break;

            const homeBotId = match.homeClub.isBot ? match.homeClubId : null;
            const awayBotId = match.awayClub.isBot ? match.awayClubId : null;

            // Replace home bot
            if (homeBotId && ranked.length > 0) {
                const replacement = ranked.shift();
                await prisma.match.update({ where: { id: match.id }, data: { homeClubId: replacement.id } });
                // Replace participant record
                await prisma.tournamentParticipant.updateMany({
                    where: { tournamentId: cup.id, clubId: homeBotId },
                    data: { clubId: replacement.id, clubName: replacement.name }
                });
                console.log(`Cup "${cup.name}": replaced bot ${homeBotId} with real club ${replacement.name}`);
                totalRepaired++;
            }

            // Replace away bot
            if (awayBotId && ranked.length > 0) {
                const replacement = ranked.shift();
                await prisma.match.update({ where: { id: match.id }, data: { awayClubId: replacement.id } });
                await prisma.tournamentParticipant.updateMany({
                    where: { tournamentId: cup.id, clubId: awayBotId },
                    data: { clubId: replacement.id, clubName: replacement.name }
                });
                console.log(`Cup "${cup.name}": replaced bot ${awayBotId} with real club ${replacement.name}`);
                totalRepaired++;
            }
        }
    }

    console.log(`repairCupBots: ${totalRepaired} bot(s) replaced with real clubs`);
    return { repaired: totalRepaired };
}

module.exports = {
    startNewSeason, endSeason, getSeasonScheduleInfo, processSeasonDay,
    postMatchProcessing, startWeekendCup, advanceCupRound, startMajor,
    advanceMajorStage, updateLeagueStandings, updateGroupStandings,
    getSeasonDay, getMatchWinner, getMatchLoser, addClubToLeague,
    generateSwissRound, roundToHalfHour, recalculateAllLeagueStandings,
    getNextLeagueMatchDay, repairCupBots
};
