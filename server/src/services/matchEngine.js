const prisma = require('../db');
const { generateSquad, calculateOverall } = require('./playerGenerator');
const { notifyFixture, notifyMatchResult } = require('./newsService');

// --- Bot club name pools ---
const BOT_PREFIXES = ['FC', 'SC', 'AC', 'Real', 'Dynamo', 'Sporting', 'Athletic', 'Racing', 'Olympic', 'United'];
const BOT_CITIES = [
    'Silverstone', 'Avalon', 'Ironhaven', 'Stormdale', 'Oakridge', 'Thornfield',
    'Frostburg', 'Ashwick', 'Duskholm', 'Ravencrest', 'Goldmere', 'Blackstone',
    'Northwatch', 'Sunvale', 'Deepwater', 'Highcliff', 'Greymoor', 'Shadowfen',
    'Brighthollow', 'Ironwood', 'Starfall', 'Windcrest', 'Embervale', 'Crystalpeak',
    'Cobalton', 'Dragonsgate', 'Crimsonfield', 'Nighthaven', 'Steelmarch', 'Fableford'
];

function randomFrom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

// Formation bonuses
const FORMATION_BONUS = {
    '4-4-2': { attack: 1.0, midfield: 1.0, defense: 1.0 },
    '4-3-3': { attack: 1.15, midfield: 0.9, defense: 0.95 },
    '3-5-2': { attack: 1.05, midfield: 1.15, defense: 0.85 },
    '4-5-1': { attack: 0.85, midfield: 1.15, defense: 1.05 },
    '3-4-3': { attack: 1.2, midfield: 1.0, defense: 0.8 },
    '5-3-2': { attack: 0.9, midfield: 0.9, defense: 1.2 },
    '5-4-1': { attack: 0.8, midfield: 1.0, defense: 1.2 },
    '4-2-3-1': { attack: 1.0, midfield: 1.1, defense: 1.0 },
    '4-1-4-1': { attack: 0.95, midfield: 1.1, defense: 1.05 },
};

// Play style bonuses
const PLAY_STYLE_BONUS = {
    'possession': { attack: 1.05, midfield: 1.15, defense: 1.0 },
    'counter': { attack: 1.15, midfield: 0.90, defense: 1.10 },
    'balanced': { attack: 1.0, midfield: 1.0, defense: 1.0 },
    'allout': { attack: 1.25, midfield: 0.95, defense: 0.80 },
    'parkbus': { attack: 0.75, midfield: 0.95, defense: 1.25 },
};

// Attack style bonuses
const ATTACK_STYLE_BONUS = {
    'direct': { attack: 1.0, midfield: 1.0 },
    'wide': { attack: 1.08, midfield: 0.95 },
    'tikitak': { attack: 0.95, midfield: 1.12 },
};

// Defensive line effects
const DEF_LINE_MOD = {
    'high': { defenseBonus: 0.95, ownOffsideMult: 1.4 },
    'medium': { defenseBonus: 1.0, ownOffsideMult: 1.0 },
    'deep': { defenseBonus: 1.08, ownOffsideMult: 0.6 },
};

// Attack zone effects (slight asymmetry in attack multiplier)
const ATTACK_ZONE_BONUS = {
    'balanced': { attack: 1.0 },
    'left': { attack: 1.05 },
    'central': { attack: 1.05 },
    'right': { attack: 1.05 },
};

function getStyleCounterBonus(myStyle, oppStyle) {
    const counters = { counter_allout: 0.12, possession_counter: 0.10, parkbus_possession: 0.08, allout_parkbus: 0.10 };
    return counters[`${myStyle}_${oppStyle}`] || 0;
}

const PRESSING_MOD = {
    'gegen': { oppMidfield: -0.10, injuryMult: 1.5, foulMult: 1.3 },
    'medium': { oppMidfield: -0.05, injuryMult: 1.0, foulMult: 1.0 },
    'low': { oppMidfield: 0, injuryMult: 0.6, foulMult: 0.7 },
};

const TACKLING_MOD = {
    'hard': { defenseBonus: 1.08, foulMult: 2.0, cardMult: 1.8 },
    'normal': { defenseBonus: 1.0, foulMult: 1.0, cardMult: 1.0 },
    'soft': { defenseBonus: 0.93, foulMult: 0.5, cardMult: 0.5 },
};

// Staff is active if its contract has not expired
function staffTypeActive(staff, type) {
    if (!staff) return false;
    const expiry = staff[`${type}ExpiresAt`];
    return !!(expiry && new Date(expiry) > new Date());
}

function applyMoraleAndForm(players) {
    return players.map(p => {
        const moraleMult = 1 + ((p.morale ?? 50) - 50) / 250;
        const formMult = 1 + ((p.form ?? 50) - 50) / 250;
        const factor = (moraleMult + formMult) / 2;
        return {
            ...p,
            shooting: Math.round(p.shooting * factor), speed: Math.round(p.speed * factor),
            passing: Math.round(p.passing * factor), defending: Math.round(p.defending * factor),
            goalkeeping: Math.round(p.goalkeeping * factor), strength: Math.round(p.strength * factor),
        };
    });
}

function getFormationSlots(formation = '4-4-2') {
    const parts = String(formation || '4-4-2')
        .split('-')
        .map(part => parseInt(part, 10))
        .filter(part => Number.isFinite(part) && part > 0);

    if (parts.length < 3) {
        return ['GK', 'DEF', 'DEF', 'DEF', 'DEF', 'MID', 'MID', 'MID', 'MID', 'ATT', 'ATT'];
    }

    const defenders = parts[0];
    const attackers = parts[parts.length - 1];
    const midfielders = parts.slice(1, -1).reduce((sum, part) => sum + part, 0);

    return [
        'GK',
        ...Array(defenders).fill('DEF'),
        ...Array(midfielders).fill('MID'),
        ...Array(attackers).fill('ATT')
    ];
}

function parseSavedLineup(lineupJson) {
    if (!lineupJson) return [];
    try {
        const parsed = JSON.parse(lineupJson);
        return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
    } catch {
        return [];
    }
}

function pickBestOverallPlayer(players) {
    if (!players.length) return null;
    return [...players].sort((a, b) => {
        if ((b.overall || 0) !== (a.overall || 0)) return (b.overall || 0) - (a.overall || 0);
        if ((b.form || 0) !== (a.form || 0)) return (b.form || 0) - (a.form || 0);
        return (b.morale || 0) - (a.morale || 0);
    })[0];
}

function pickBestPlayerForRole(players, role) {
    const exactMatches = players.filter(player => player.position === role);
    return pickBestOverallPlayer(exactMatches.length > 0 ? exactMatches : players);
}

function buildMatchSquad(club) {
    const fullSquad = Array.isArray(club.players) ? club.players : [];
    const eligibleSquad = fullSquad.filter(player => (player.injuredMatches || 0) <= 0 && (player.suspendedMatches || 0) <= 0);
    const candidateSquad = eligibleSquad.length >= 11 ? eligibleSquad : fullSquad;
    const slotRoles = getFormationSlots(club.formation);
    const savedLineup = parseSavedLineup(club.lineupJson).slice(0, slotRoles.length);
    const candidateMap = new Map(candidateSquad.map(player => [player.id, player]));
    const usedIds = new Set();
    const starters = [];

    for (let index = 0; index < slotRoles.length; index++) {
        const savedPlayerId = savedLineup[index];
        const savedPlayer = savedPlayerId ? candidateMap.get(savedPlayerId) : null;
        if (savedPlayer && !usedIds.has(savedPlayer.id)) {
            starters[index] = savedPlayer;
            usedIds.add(savedPlayer.id);
        }
    }

    for (let index = 0; index < slotRoles.length; index++) {
        if (starters[index]) continue;
        const remainingPlayers = candidateSquad.filter(player => !usedIds.has(player.id));
        const replacement = pickBestPlayerForRole(remainingPlayers, slotRoles[index]);
        if (!replacement) continue;
        starters[index] = replacement;
        usedIds.add(replacement.id);
    }

    const normalizedStarters = starters.filter(Boolean);
    const bench = candidateSquad
        .filter(player => !usedIds.has(player.id))
        .sort((a, b) => (b.overall || 0) - (a.overall || 0));

    return {
        starters: normalizedStarters,
        bench,
        candidateSquad,
    };
}

function getPlayerName(player) {
    return `${player.firstName} ${player.lastName}`;
}

function pickRandomPlayer(players) {
    if (!players.length) return null;
    return players[Math.floor(Math.random() * players.length)];
}

function removeActivePlayer(state, playerId) {
    const index = state.active.findIndex(player => player.id === playerId);
    if (index === -1) return null;
    return state.active.splice(index, 1)[0];
}

function removeBenchPlayer(state, playerId) {
    const index = state.bench.findIndex(player => player.id === playerId);
    if (index === -1) return null;
    return state.bench.splice(index, 1)[0];
}

function pickBenchReplacement(state, outgoingPlayer) {
    if (!state.bench.length) return null;
    const preferred = state.bench.filter(player => player.position === outgoingPlayer.position);
    return pickBestOverallPlayer(preferred.length > 0 ? preferred : state.bench);
}

function createLineupState(club) {
    return {
        active: (club.matchStarters || club.players || []).map(player => ({ ...player })),
        bench: (club.matchBench || []).map(player => ({ ...player })),
    };
}

function sortPlannedEvents(events) {
    const priorities = {
        INJURY: 10,
        RED_CARD: 20,
        SECOND_YELLOW_RED: 20,
        YELLOW_CARD: 21,
        SUBSTITUTION: 30,
        GOAL: 40,
        PENALTY_MISS: 41,
        SAVE: 45,
        FOUL: 46,
        OFFSIDE: 47,
        CORNER: 48,
        TACKLE: 49,
        HALF_TIME: 90,
    };

    return [...events].sort((a, b) => {
        if (a.minute !== b.minute) return a.minute - b.minute;
        const aPriority = priorities[a.type] || 50;
        const bPriority = priorities[b.type] || 50;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return a.sequence - b.sequence;
    });
}

function getAgeXpMultiplier(age) {
    if (age <= 22) return 1.3;
    if (age <= 29) return 1.0;
    if (age <= 33) return 0.7;
    return 0.4;
}

function getTeamStrength(players, formation = '4-4-2') {
    if (players.length === 0) return { attack: 40, midfield: 40, defense: 40, goalkeeping: 40 };
    let attack = 0, midfield = 0, defense = 0, goalkeeping = 0;
    let atkCount = 0, midCount = 0, defCount = 0, gkCount = 0;

    for (const p of players) {
        switch (p.position) {
            case 'ATT':
                attack += (p.shooting * 0.4 + p.speed * 0.3 + p.passing * 0.2 + p.strength * 0.1);
                atkCount++; break;
            case 'MID':
                midfield += (p.passing * 0.35 + p.speed * 0.2 + p.shooting * 0.2 + p.defending * 0.15 + p.strength * 0.1);
                midCount++; break;
            case 'DEF':
                defense += (p.defending * 0.4 + p.strength * 0.25 + p.speed * 0.2 + p.passing * 0.15);
                defCount++; break;
            case 'GK':
                goalkeeping += (p.goalkeeping * 0.6 + p.defending * 0.2 + p.speed * 0.1 + p.strength * 0.1);
                gkCount++; break;
        }
    }

    const avgAtk = atkCount > 0 ? attack / atkCount : 40;
    const avgMid = midCount > 0 ? midfield / midCount : 40;
    const avgDef = defCount > 0 ? defense / defCount : 40;
    const avgGk = gkCount > 0 ? goalkeeping / gkCount : 40;
    const bonus = FORMATION_BONUS[formation] || FORMATION_BONUS['4-4-2'];
    return { attack: avgAtk * bonus.attack, midfield: avgMid * bonus.midfield, defense: avgDef * bonus.defense, goalkeeping: avgGk };
}

function simulateGoals(attackStrength, opponentDefense, opponentGk) {
    const defenseRating = (opponentDefense * 0.6 + opponentGk * 0.4);
    const diff = attackStrength - defenseRating;
    // Diminishing returns: extreme stat gaps have progressively softer impact
    let lambda = Math.max(0.1, 1.15 + diff / (35 + Math.abs(diff) * 0.15));
    // Poisson sampling
    let goals = 0;
    let p = Math.exp(-lambda);
    let cumP = p;
    const r = Math.random();
    while (cumP < r) {
        goals++;
        p *= lambda / goals;
        cumP += p;
    }
    return goals;
}

function pickScorer(players) {
    const posWeight = { ATT: 8, MID: 3, DEF: 1, GK: 0.08 };
    let weights = players.map(p => {
        const pw = posWeight[p.position] || 1;
        const shooting = p.shooting || 50;
        return pw * (shooting / 50);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return null;
    let r = Math.random() * total;
    for (let i = 0; i < players.length; i++) {
        r -= weights[i];
        if (r <= 0) return players[i];
    }
    return players[players.length - 1];
}

function pickAssister(players, scorerId) {
    const eligible = players.filter(p => p.id !== scorerId && p.position !== 'GK');
    if (eligible.length === 0 || Math.random() < 0.25) return null;
    const posWeight = { MID: 5, ATT: 3, DEF: 1 };
    let weights = eligible.map(p => {
        const pw = posWeight[p.position] || 1;
        const passing = p.passing || 50;
        return pw * (passing / 50);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return eligible[Math.floor(Math.random() * eligible.length)];
    let r = Math.random() * total;
    for (let i = 0; i < eligible.length; i++) {
        r -= weights[i];
        if (r <= 0) return eligible[i];
    }
    return eligible[eligible.length - 1];
}

function pickCardPlayer(players) {
    const posWeight = { DEF: 3, MID: 2, ATT: 1, GK: 0.5 };
    let weights = players.map(p => {
        const pw = posWeight[p.position] || 1;
        const aggression = ((p.strength || 50) + (p.defending || 50)) / 100;
        return pw * aggression;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return players.length > 0 ? players[Math.floor(Math.random() * players.length)] : null;
    let r = Math.random() * total;
    for (let i = 0; i < players.length; i++) {
        r -= weights[i];
        if (r <= 0) return players[i];
    }
    return players[players.length - 1];
}

function pickSaver(players) {
    const gks = players.filter(p => p.position === 'GK');
    if (gks.length > 0) return gks[Math.floor(Math.random() * gks.length)];
    return players.length > 0 ? players[Math.floor(Math.random() * players.length)] : null;
}

function pickDefender(players) {
    const defs = players.filter(p => p.position === 'DEF');
    if (defs.length > 0) return defs[Math.floor(Math.random() * defs.length)];
    return players.length > 0 ? players[Math.floor(Math.random() * players.length)] : null;
}

// Referee mood system
const REFEREE_MOODS = [
    { id: 'lenient', label: 'Lenient', cardMult: 0.5, redChance: 0.05 },
    { id: 'calm', label: 'Calm', cardMult: 0.8, redChance: 0.08 },
    { id: 'neutral', label: 'Neutral', cardMult: 1.0, redChance: 0.10 },
    { id: 'strict', label: 'Strict', cardMult: 1.5, redChance: 0.15 },
    { id: 'furious', label: 'Furious', cardMult: 2.2, redChance: 0.25 },
];

const REFEREE_NAMES = [
    'M. Oliver', 'A. Taylor', 'P. Tierney', 'C. Kavanagh', 'D. Coote',
    'S. Attwell', 'R. Jones', 'J. Brooks', 'T. Harrington', 'A. Madley',
    'F. Brych', 'C. Turpin', 'D. Makkelie', 'A. Lahoz', 'G. Rocchi',
    'D. Orsato', 'S. Marciniak', 'I. Kovacs', 'O. Hategan', 'C. Del Cerro',
];

function pickReferee() {
    const name = REFEREE_NAMES[Math.floor(Math.random() * REFEREE_NAMES.length)];
    // Weighted random: neutral most common, furious rare
    const roll = Math.random();
    let mood;
    if (roll < 0.10) mood = REFEREE_MOODS[0];       // 10% lenient
    else if (roll < 0.30) mood = REFEREE_MOODS[1];   // 20% calm
    else if (roll < 0.65) mood = REFEREE_MOODS[2];   // 35% neutral
    else if (roll < 0.88) mood = REFEREE_MOODS[3];   // 23% strict
    else mood = REFEREE_MOODS[4];                     // 12% furious
    return { name, mood };
}

function generateMatchReport(homeClub, awayClub, homeScore, awayScore, tacticsContext = {}) {
    const events = [];
    const plannedEvents = [];
    let sequence = 0;
    const tc = tacticsContext;
    const referee = tc.preAssignedReferee || pickReferee();
    const homeTackMod = TACKLING_MOD[tc.homeTackling] || TACKLING_MOD['normal'];
    const awayTackMod = TACKLING_MOD[tc.awayTackling] || TACKLING_MOD['normal'];
    const homePressMod = PRESSING_MOD[tc.homePressing] || PRESSING_MOD['medium'];
    const awayPressMod = PRESSING_MOD[tc.awayPressing] || PRESSING_MOD['medium'];
    // High pressing increases card risk
    const homePressCardMult = tc.homePressing === 'high' ? 1.25 : tc.homePressing === 'low' ? 0.85 : 1.0;
    const awayPressCardMult = tc.awayPressing === 'high' ? 1.25 : tc.awayPressing === 'low' ? 0.85 : 1.0;
    const totalGoals = homeScore + awayScore;
    // Generate unique minutes for goals — no two goals in the same minute
    const usedMinutes = new Set();
    const uniqueMinute = (min = 1, max = 90) => {
        let m;
        let attempts = 0;
        do { m = Math.floor(Math.random() * (max - min + 1)) + min; attempts++; } while (usedMinutes.has(m) && attempts < 200);
        usedMinutes.add(m);
        return m;
    };
    const goalMinutes = [];
    for (let i = 0; i < totalGoals; i++) goalMinutes.push(uniqueMinute());
    goalMinutes.sort((a, b) => a - b);

    const states = {
        home: createLineupState(homeClub),
        away: createLineupState(awayClub),
    };
    const discipline = {
        home: new Map(),
        away: new Map(),
    };

    const pushPlan = (type, team, club, minute) => {
        plannedEvents.push({ type, team, club, minute, sequence: sequence++ });
    };

    let homeGoalsLeft = homeScore, awayGoalsLeft = awayScore;
    for (const minute of goalMinutes) {
        let team, club;
        if (homeGoalsLeft > 0 && awayGoalsLeft > 0) {
            if (Math.random() < homeScore / totalGoals) { team = 'home'; club = homeClub; homeGoalsLeft--; }
            else { team = 'away'; club = awayClub; awayGoalsLeft--; }
        } else if (homeGoalsLeft > 0) { team = 'home'; club = homeClub; homeGoalsLeft--; }
        else { team = 'away'; club = awayClub; awayGoalsLeft--; }

        // Goal event chain: some goals preceded by a corner or foul
        const chainRoll = Math.random();
        if (chainRoll < 0.25 && minute > 1) {
            // Goal from corner
            pushPlan('CORNER', team, club.name, Math.max(1, minute - 1));
        } else if (chainRoll < 0.40 && minute > 1) {
            // Goal from free kick after foul
            const oppTeam = team === 'home' ? 'away' : 'home';
            const oppClubRef = team === 'home' ? awayClub : homeClub;
            pushPlan('FOUL', oppTeam, oppClubRef.name, Math.max(1, minute - 1));
        }

        pushPlan('GOAL', team, club.name, minute);
    }

    // Cards (adjusted by tackling style, pressing AND referee mood)
    for (const [team, club, tackMod, pressCardMult] of [['home', homeClub, homeTackMod, homePressCardMult], ['away', awayClub, awayTackMod, awayPressCardMult]]) {
        const cardCount = Math.round(Math.floor(Math.random() * 4) * tackMod.cardMult * pressCardMult * referee.mood.cardMult);
        for (let i = 0; i < cardCount; i++) {
            const cardType = Math.random() < referee.mood.redChance ? 'RED_CARD' : 'YELLOW_CARD';
            pushPlan(cardType, team, club.name, uniqueMinute());
        }
    }

    // Saves (defending GK) — score-aware: more saves when opponent scores more
    for (const [team, club, oppScore] of [['home', homeClub, awayScore], ['away', awayClub, homeScore]]) {
        const saveCount = Math.max(1, oppScore + Math.floor(Math.random() * 3));
        for (let i = 0; i < saveCount; i++) {
            pushPlan('SAVE', team, club.name, uniqueMinute());
        }
    }

    // Corners — dominant team gets more corners
    const homeAtkTotal = (tc.homeStr?.attack || 50) + (tc.homeStr?.midfield || 50) * 0.3;
    const awayAtkTotal = (tc.awayStr?.attack || 50) + (tc.awayStr?.midfield || 50) * 0.3;
    const totalAtk = homeAtkTotal + awayAtkTotal;
    for (const [team, club, atkShare] of [['home', homeClub, homeAtkTotal / totalAtk], ['away', awayClub, awayAtkTotal / totalAtk]]) {
        const baseCorners = 2 + Math.floor(Math.random() * 5);
        const cornerCount = Math.round(baseCorners * (0.6 + atkShare * 0.8));
        for (let i = 0; i < cornerCount; i++) {
            pushPlan('CORNER', team, club.name, Math.floor(Math.random() * 90) + 1);
        }
    }

    // Fouls (adjusted by tackling style)
    for (const [team, club, tackMod] of [['home', homeClub, homeTackMod], ['away', awayClub, awayTackMod]]) {
        const foulCount = Math.round((3 + Math.floor(Math.random() * 8)) * tackMod.foulMult);
        for (let i = 0; i < foulCount; i++) {
            pushPlan('FOUL', team, club.name, Math.floor(Math.random() * 90) + 1);
        }
    }

    // Offsides (adjusted by opponent's offside trap)
    for (const [team, club, oppTrap] of [['home', homeClub, tc.awayOffsideTrap], ['away', awayClub, tc.homeOffsideTrap]]) {
        const baseOffsides = Math.floor(Math.random() * 4);
        const offsideCount = oppTrap ? Math.round(baseOffsides * 1.6) + 1 : baseOffsides;
        for (let i = 0; i < offsideCount; i++) {
            pushPlan('OFFSIDE', team, club.name, Math.floor(Math.random() * 90) + 1);
        }
    }

    // Penalty miss (use designated taker if set)
    for (const [team, club, takerId] of [['home', homeClub, tc.homePenaltyTaker], ['away', awayClub, tc.awayPenaltyTaker]]) {
        if (Math.random() < 0.12) {
            pushPlan('PENALTY_MISS', team, club.name, uniqueMinute());
        }
    }

    // Injuries (adjusted by pressing intensity)
    for (const [team, club, pressMod] of [['home', homeClub, homePressMod], ['away', awayClub, awayPressMod]]) {
        if (Math.random() < 0.2 * pressMod.injuryMult) {
            pushPlan('INJURY', team, club.name, uniqueMinute(1, 85));
        }
    }

    // Substitutions — realistic: 1-3 subs per team based on bench availability
    for (const [team, club] of [['home', homeClub], ['away', awayClub]]) {
        const benchSize = (club.matchBench || []).length;
        let subCount = 0;
        if (benchSize >= 3) subCount = 2 + (Math.random() < 0.45 ? 1 : 0);
        else if (benchSize === 2) subCount = 1 + (Math.random() < 0.5 ? 1 : 0);
        else if (benchSize === 1) subCount = 1;
        for (let i = 0; i < subCount; i++) {
            pushPlan('SUBSTITUTION', team, club.name, 55 + Math.floor(Math.random() * 32));
        }
    }

    // Tackles (good defensive plays)
    for (const [team, club] of [['home', homeClub], ['away', awayClub]]) {
        const tackleCount = 2 + Math.floor(Math.random() * 5);
        for (let i = 0; i < tackleCount; i++) {
            pushPlan('TACKLE', team, club.name, Math.floor(Math.random() * 90) + 1);
        }
    }

    // Woodwork (post/crossbar hits) — add tension
    for (const [team, club] of [['home', homeClub], ['away', awayClub]]) {
        if (Math.random() < 0.25) {
            pushPlan('WOODWORK', team, club.name, uniqueMinute());
        }
    }

    // Own goal — rare but realistic (~4% of matches)
    for (const [team, club, oppTeam, oppClub] of [['home', homeClub, 'away', awayClub], ['away', awayClub, 'home', homeClub]]) {
        if (Math.random() < 0.02) {
            pushPlan('OWN_GOAL', team, club.name, uniqueMinute());
        }
    }

    // Half-time whistle
    pushPlan('HALF_TIME', null, null, 45);

    for (const plan of sortPlannedEvents(plannedEvents)) {
        if (plan.type === 'HALF_TIME') {
            events.push({ minute: 45, type: 'HALF_TIME', team: null, club: null, player: 'Half Time', commentary: 'The referee blows for half time.' });
            continue;
        }

        const teamState = plan.team ? states[plan.team] : null;
        const teamClub = plan.team === 'home' ? homeClub : awayClub;
        const activePlayers = teamState ? teamState.active : [];

        if (plan.type === 'GOAL') {
            const scorer = pickScorer(activePlayers);
            if (!scorer) continue;
            const assister = pickAssister(activePlayers, scorer.id);
            const goalCommentaries = [
                s => `${s} scores! What a finish!`,
                s => `GOAL! ${s} fires it into the net!`,
                s => `${s} finds the back of the net! Brilliant!`,
                s => `It's in! ${s} makes no mistake!`,
                s => `${s} with a clinical finish! Goal!`,
                s => `The ball is in the net! ${s} scores!`,
                s => `A towering header from ${s}! Goal!`,
                s => `${s} volleys it home! Spectacular!`,
                s => `${s} curls it into the far corner! Unstoppable!`,
                s => `Tap-in! ${s} was in the right place at the right time!`,
                s => `${s} smashes it from distance! What a strike!`,
                s => `Cool as you like — ${s} slots it past the keeper!`,
                s => `${s} rounds the goalkeeper and scores! Brilliant composure!`,
            ];
            const assistCommentaries = [
                (s, a) => `${s} scores! Wonderful assist by ${a}!`,
                (s, a) => `GOAL! ${s} finishes off a brilliant pass from ${a}!`,
                (s, a) => `${s} converts the chance! Great setup by ${a}!`,
                (s, a) => `What a team goal! ${a} to ${s} — it's in!`,
                (s, a) => `${a} delivers the perfect cross and ${s} heads it home!`,
                (s, a) => `Through ball from ${a}! ${s} is one-on-one and scores!`,
                (s, a) => `${a} with a defense-splitting pass — ${s} makes no mistake!`,
                (s, a) => `Quick combination! ${a} lays it off for ${s} to finish!`,
            ];
            const scorerName = getPlayerName(scorer);
            const assistName = assister ? getPlayerName(assister) : null;
            events.push({
                minute: plan.minute,
                type: 'GOAL',
                team: plan.team,
                club: plan.club,
                player: scorerName,
                playerId: scorer.id,
                assist: assistName,
                assistPlayerId: assister?.id || null,
                commentary: assister
                    ? assistCommentaries[Math.floor(Math.random() * assistCommentaries.length)](scorerName, assistName)
                    : goalCommentaries[Math.floor(Math.random() * goalCommentaries.length)](scorerName)
            });
            continue;
        }

        if (!teamState || !teamClub || activePlayers.length === 0) continue;

        if (plan.type === 'RED_CARD' || plan.type === 'YELLOW_CARD') {
            const player = pickCardPlayer(activePlayers);
            if (!player) continue;
            const playerName = getPlayerName(player);
            const playerCards = discipline[plan.team].get(player.id) || { yellow: 0 };
            const redComms = [
                n => `${n} receives a straight red card! He's off!`,
                n => `RED CARD! ${n} is sent off! Shocking tackle!`,
                n => `The referee shows red to ${n}! He has to go!`,
            ];
            const yellowComms = [
                n => `${n} is booked. Yellow card.`,
                n => `Yellow card shown to ${n} for a reckless challenge.`,
                n => `The referee reaches for the yellow — ${n} goes into the book.`,
            ];
            const secondYellowComms = [
                n => `${n} sees a second yellow and is sent off!`,
                n => `Second booking for ${n}! That means a red card.`,
                n => `${n} is off after a second yellow card.`,
            ];
            const eventType = plan.type === 'YELLOW_CARD' && playerCards.yellow >= 1 ? 'SECOND_YELLOW_RED' : plan.type;
            events.push({
                minute: plan.minute,
                type: eventType,
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: eventType === 'RED_CARD'
                    ? redComms[Math.floor(Math.random() * redComms.length)](playerName)
                    : eventType === 'SECOND_YELLOW_RED'
                        ? secondYellowComms[Math.floor(Math.random() * secondYellowComms.length)](playerName)
                        : yellowComms[Math.floor(Math.random() * yellowComms.length)](playerName)
            });

            if (eventType === 'YELLOW_CARD') {
                discipline[plan.team].set(player.id, { yellow: playerCards.yellow + 1 });
            }

            if (eventType === 'RED_CARD' || eventType === 'SECOND_YELLOW_RED') {
                discipline[plan.team].set(player.id, { yellow: Math.max(2, playerCards.yellow + 1) });
                removeActivePlayer(teamState, player.id);
            }
            continue;
        }

        if (plan.type === 'SAVE') {
            const goalkeeper = pickSaver(activePlayers);
            if (!goalkeeper) continue;
            const goalkeeperName = getPlayerName(goalkeeper);
            const saveComms = [
                n => `Great save by ${n}! Keeps his team in it!`,
                n => `${n} with a stunning stop! Magnificent reflexes!`,
                n => `What a save! ${n} denies the shot!`,
                n => `${n} gets down well to make the save!`,
            ];
            events.push({
                minute: plan.minute,
                type: 'SAVE',
                team: plan.team,
                club: plan.club,
                player: goalkeeperName,
                playerId: goalkeeper.id,
                commentary: saveComms[Math.floor(Math.random() * saveComms.length)](goalkeeperName)
            });
            continue;
        }

        if (plan.type === 'CORNER') {
            const cornerComms = [
                c => `Corner kick for ${c}.`,
                c => `${c} win a corner. The ball is swung in...`,
                c => `Corner awarded to ${c}. Players lining up in the box.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'CORNER',
                team: plan.team,
                club: plan.club,
                commentary: cornerComms[Math.floor(Math.random() * cornerComms.length)](plan.club)
            });
            continue;
        }

        if (plan.type === 'FOUL') {
            const player = pickCardPlayer(activePlayers);
            if (!player) continue;
            const playerName = getPlayerName(player);
            const foulComms = [
                n => `Foul by ${n}. Free kick awarded.`,
                n => `${n} catches his opponent late. The referee blows.`,
                n => `${n} makes a clumsy challenge. Free kick.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'FOUL',
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: foulComms[Math.floor(Math.random() * foulComms.length)](playerName)
            });
            continue;
        }

        if (plan.type === 'OFFSIDE') {
            const player = pickScorer(activePlayers);
            if (!player) continue;
            const playerName = getPlayerName(player);
            const offsideComms = [
                n => `${n} is caught offside. Flag goes up.`,
                n => `Offside! ${n} was ahead of the last defender.`,
                n => `The linesman flags ${n} offside.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'OFFSIDE',
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: offsideComms[Math.floor(Math.random() * offsideComms.length)](playerName)
            });
            continue;
        }

        if (plan.type === 'PENALTY_MISS') {
            let player = null;
            if (plan.team === 'home' && tc.homePenaltyTaker) {
                player = activePlayers.find(activePlayer => activePlayer.id === tc.homePenaltyTaker) || null;
            }
            if (plan.team === 'away' && tc.awayPenaltyTaker) {
                player = activePlayers.find(activePlayer => activePlayer.id === tc.awayPenaltyTaker) || null;
            }
            if (!player) player = pickScorer(activePlayers);
            if (!player) continue;

            const playerName = getPlayerName(player);
            const penComms = [
                n => `${n} steps up... and misses! The keeper saves it!`,
                n => `Penalty missed by ${n}! It goes wide!`,
                n => `${n} strikes the crossbar! What a miss from the spot!`,
            ];
            events.push({
                minute: plan.minute,
                type: 'PENALTY_MISS',
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: penComms[Math.floor(Math.random() * penComms.length)](playerName)
            });
            continue;
        }

        if (plan.type === 'INJURY') {
            const player = pickRandomPlayer(activePlayers);
            if (!player) continue;
            const playerName = getPlayerName(player);
            const injuryComms = [
                n => `${n} goes down injured! The physio is on the pitch.`,
                n => `Oh no, ${n} is hurt! He can't continue.`,
                n => `${n} pulls up with what looks like a muscle injury.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'INJURY',
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: injuryComms[Math.floor(Math.random() * injuryComms.length)](playerName)
            });

            removeActivePlayer(teamState, player.id);
            const replacement = pickBenchReplacement(teamState, player);
            if (replacement) {
                removeBenchPlayer(teamState, replacement.id);
                teamState.active.push(replacement);
                const replacementName = getPlayerName(replacement);
                const subComms = [
                    (incoming, outgoing) => `Substitution: ${incoming} comes on for ${outgoing}.`,
                    (incoming, outgoing) => `Change for ${teamClub.name} — ${outgoing} makes way for ${incoming}.`,
                    (incoming, outgoing) => `${outgoing} is replaced by ${incoming}. Fresh legs on the pitch.`,
                ];
                events.push({
                    minute: plan.minute,
                    type: 'SUBSTITUTION',
                    team: plan.team,
                    club: teamClub.name,
                    player: replacementName,
                    playerId: replacement.id,
                    subOut: playerName,
                    subOutPlayerId: player.id,
                    commentary: subComms[Math.floor(Math.random() * subComms.length)](replacementName, playerName)
                });
            }
            continue;
        }

        if (plan.type === 'SUBSTITUTION') {
            if (!teamState.bench.length || teamState.active.length === 0) continue;
            const outCandidates = teamState.active.filter(player => player.position !== 'GK');
            const outgoingPlayer = pickRandomPlayer(outCandidates.length > 0 ? outCandidates : teamState.active);
            if (!outgoingPlayer) continue;
            const incomingPlayer = pickBenchReplacement(teamState, outgoingPlayer);
            if (!incomingPlayer) continue;

            removeActivePlayer(teamState, outgoingPlayer.id);
            removeBenchPlayer(teamState, incomingPlayer.id);
            teamState.active.push(incomingPlayer);

            const incomingName = getPlayerName(incomingPlayer);
            const outgoingName = getPlayerName(outgoingPlayer);
            const subComms = [
                (incoming, outgoing) => `Substitution: ${incoming} comes on for ${outgoing}.`,
                (incoming, outgoing) => `Change for ${teamClub.name} — ${outgoing} makes way for ${incoming}.`,
                (incoming, outgoing) => `${outgoing} is replaced by ${incoming}. Fresh legs on the pitch.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'SUBSTITUTION',
                team: plan.team,
                club: plan.club,
                player: incomingName,
                playerId: incomingPlayer.id,
                subOut: outgoingName,
                subOutPlayerId: outgoingPlayer.id,
                commentary: subComms[Math.floor(Math.random() * subComms.length)](incomingName, outgoingName)
            });
            continue;
        }

        if (plan.type === 'TACKLE') {
            const player = pickDefender(activePlayers);
            if (!player) continue;
            const playerName = getPlayerName(player);
            const tackleComms = [
                n => `Strong tackle by ${n}! He wins the ball cleanly.`,
                n => `${n} slides in and comes away with the ball!`,
                n => `Great defensive work from ${n}!`,
                n => `${n} reads the play perfectly and intercepts!`,
                n => `Brilliant challenge from ${n}! Possession recovered.`,
            ];
            events.push({
                minute: plan.minute,
                type: 'TACKLE',
                team: plan.team,
                club: plan.club,
                player: playerName,
                playerId: player.id,
                commentary: tackleComms[Math.floor(Math.random() * tackleComms.length)](playerName)
            });
            continue;
        }

        if (plan.type === 'WOODWORK') {
            const shooter = pickScorer(activePlayers);
            if (!shooter) continue;
            const shooterName = getPlayerName(shooter);
            const woodworkComms = [
                n => `${n} hits the post! So close!`,
                n => `Off the crossbar! ${n} was inches away from scoring!`,
                n => `${n} rattles the woodwork! What a strike!`,
                n => `Denied by the frame of the goal! ${n} can't believe it!`,
            ];
            events.push({
                minute: plan.minute,
                type: 'WOODWORK',
                team: plan.team,
                club: plan.club,
                player: shooterName,
                playerId: shooter.id,
                commentary: woodworkComms[Math.floor(Math.random() * woodworkComms.length)](shooterName)
            });
            continue;
        }

        if (plan.type === 'OWN_GOAL') {
            const oppTeam = plan.team === 'home' ? 'away' : 'home';
            const oppState = states[oppTeam];
            const oppClub = oppTeam === 'home' ? homeClub : awayClub;
            const defenders = activePlayers.filter(p => p.position === 'DEF');
            const unlucky = defenders.length > 0 ? defenders[Math.floor(Math.random() * defenders.length)] : pickRandomPlayer(activePlayers);
            if (!unlucky) continue;
            const unluckyName = getPlayerName(unlucky);
            const ownGoalComms = [
                n => `Own goal! ${n} puts it into his own net! Disaster!`,
                n => `Oh no! ${n} with a terrible own goal!`,
                n => `${n} deflects the ball into his own goal! Unlucky!`,
            ];
            events.push({
                minute: plan.minute,
                type: 'OWN_GOAL',
                team: plan.team,
                club: plan.club,
                player: unluckyName,
                playerId: unlucky.id,
                commentary: ownGoalComms[Math.floor(Math.random() * ownGoalComms.length)](unluckyName)
            });
            continue;
        }
    }

    const homeAvgOvr = homeClub.players?.length > 0 ? Math.round(homeClub.players.reduce((s, p) => s + p.overall, 0) / homeClub.players.length) : 0;
    const awayAvgOvr = awayClub.players?.length > 0 ? Math.round(awayClub.players.reduce((s, p) => s + p.overall, 0) / awayClub.players.length) : 0;

    // Compute all match stats
    const homeCorners = events.filter(e => e.type === 'CORNER' && e.team === 'home').length;
    const awayCorners = events.filter(e => e.type === 'CORNER' && e.team === 'away').length;
    const homeFouls = events.filter(e => e.type === 'FOUL' && e.team === 'home').length;
    const awayFouls = events.filter(e => e.type === 'FOUL' && e.team === 'away').length;
    const homeSaves = events.filter(e => e.type === 'SAVE' && e.team === 'home').length;
    const awaySaves = events.filter(e => e.type === 'SAVE' && e.team === 'away').length;
    const homeTackles = events.filter(e => e.type === 'TACKLE' && e.team === 'home').length;
    const awayTackles = events.filter(e => e.type === 'TACKLE' && e.team === 'away').length;
    const homeOffsides = events.filter(e => e.type === 'OFFSIDE' && e.team === 'home').length;
    const awayOffsides = events.filter(e => e.type === 'OFFSIDE' && e.team === 'away').length;

    // Extended computed stats
    const homeMid = tc.homeStr?.midfield || 50;
    const awayMid = tc.awayStr?.midfield || 50;
    const homePossession = Math.round(homeMid / (homeMid + awayMid) * 100);
    const awayPossession = 100 - homePossession;
    const homeShots = homeScore + awaySaves + 2 + Math.floor(Math.random() * 5);
    const awayShots = awayScore + homeSaves + 2 + Math.floor(Math.random() * 5);
    const homeShotsOnTarget = homeScore + awaySaves;
    const awayShotsOnTarget = awayScore + homeSaves;
    const homePasses = Math.round(200 + homeMid * 2 + homePossession + Math.random() * 50);
    const awayPasses = Math.round(200 + awayMid * 2 + awayPossession + Math.random() * 50);
    const homePassAcc = Math.min(95, Math.round(60 + homeMid / 5 + Math.random() * 10));
    const awayPassAcc = Math.min(95, Math.round(60 + awayMid / 5 + Math.random() * 10));

    // MOTM (Man of the Match) — rating based on match events
    const playerRatings = new Map();
    const allMatchPlayers = [...(homeClub.matchStarters || homeClub.players || []), ...(awayClub.matchStarters || awayClub.players || [])];
    for (const p of allMatchPlayers) {
        playerRatings.set(p.id, { id: p.id, name: getPlayerName(p), team: homeClub.players?.some(hp => hp.id === p.id) ? 'home' : 'away', rating: 6.0 });
    }
    for (const evt of events) {
        if (!evt.playerId || !playerRatings.has(evt.playerId)) continue;
        const pr = playerRatings.get(evt.playerId);
        switch (evt.type) {
            case 'GOAL': pr.rating += 1.5; break;
            case 'SAVE': pr.rating += 1.0; break;
            case 'TACKLE': pr.rating += 0.4; break;
            case 'YELLOW_CARD': pr.rating -= 0.5; break;
            case 'RED_CARD': case 'SECOND_YELLOW_RED': pr.rating -= 2.0; break;
            case 'FOUL': pr.rating -= 0.3; break;
            case 'OWN_GOAL': pr.rating -= 1.5; break;
            case 'PENALTY_MISS': pr.rating -= 1.0; break;
            case 'WOODWORK': pr.rating += 0.3; break;
        }
        if (evt.assistPlayerId && playerRatings.has(evt.assistPlayerId)) {
            playerRatings.get(evt.assistPlayerId).rating += 1.0;
        }
    }
    // Clamp ratings between 1.0 and 10.0
    for (const pr of playerRatings.values()) {
        pr.rating = Math.round(Math.max(1.0, Math.min(10.0, pr.rating)) * 10) / 10;
    }
    const motm = [...playerRatings.values()].sort((a, b) => b.rating - a.rating)[0] || null;

    // Enrich events with player positions for UI coloring
    const posMap = new Map();
    for (const p of allMatchPlayers) posMap.set(p.id, p.position);
    for (const evt of events) {
        if (evt.playerId && posMap.has(evt.playerId)) evt.playerPosition = posMap.get(evt.playerId);
        if (evt.assistPlayerId && posMap.has(evt.assistPlayerId)) evt.assistPosition = posMap.get(evt.assistPlayerId);
        if (evt.subOutPlayerId && posMap.has(evt.subOutPlayerId)) evt.subOutPosition = posMap.get(evt.subOutPlayerId);
    }

    return {
        homeClub: homeClub.name, awayClub: awayClub.name, homeScore, awayScore,
        homeAvgOvr, awayAvgOvr, events,
        referee: { name: referee.name, mood: referee.mood.id, moodLabel: referee.mood.label },
        motm: motm ? { playerId: motm.id, name: motm.name, team: motm.team, rating: motm.rating } : null,
        _eventPools: {
            home: states.home.active.map(player => ({ ...player })),
            away: states.away.active.map(player => ({ ...player })),
        },
        stats: {
            homeCorners, awayCorners, homeFouls, awayFouls, homeSaves, awaySaves,
            homeTackles, awayTackles, homeOffsides, awayOffsides,
            homePossession, awayPossession,
            homeShots, awayShots, homeShotsOnTarget, awayShotsOnTarget,
            homePasses, awayPasses, homePassAcc, awayPassAcc
        }
    };
}

// ==================== BOT CLUB SYSTEM ====================

async function createBotClub() {
    let name;
    for (let attempt = 0; attempt < 20; attempt++) {
        name = `${randomFrom(BOT_PREFIXES)} ${randomFrom(BOT_CITIES)}`;
        const exists = await prisma.club.findUnique({ where: { name } });
        if (!exists) break;
    }
    const styles = ['possession', 'counter', 'balanced', 'allout', 'parkbus'];
    const pressings = ['gegen', 'medium', 'low'];
    const tacklings = ['hard', 'normal', 'soft'];
    const club = await prisma.club.create({
        data: {
            name, isBot: true, balance: 1000000,
            playStyle: randomFrom(styles), pressing: randomFrom(pressings),
            tackling: randomFrom(tacklings), offsideTrap: Math.random() < 0.3,
        }
    });
    await generateSquad(club.id);
    const topPlayer = await prisma.player.findFirst({ where: { clubId: club.id }, orderBy: { overall: 'desc' } });
    if (topPlayer) await prisma.club.update({ where: { id: club.id }, data: { captainId: topPlayer.id } });
    console.log(`Bot club created: ${name}`);
    return club;
}

// ==================== AUTO-MATCH FOR NEW CLUB ====================

async function assignMatchForClub(clubId) {
    // If an active season exists, the league system manages all match scheduling — skip legacy creation
    const activeSeason = await prisma.season.findFirst({ where: { active: true }, select: { id: true } });
    if (activeSeason) return null;

    // Find the next scheduled match time, or generate a random one 6-12h from now
    const nextScheduled = await prisma.match.findFirst({
        where: { status: 'SCHEDULED' },
        orderBy: { scheduledAt: 'asc' },
        select: { scheduledAt: true }
    });
    let scheduledAt;
    if (nextScheduled) {
        scheduledAt = nextScheduled.scheduledAt;
    } else {
        const now = new Date();
        const hoursFromNow = 6 + Math.random() * 6;
        scheduledAt = new Date(now.getTime() + hoursFromNow * 60 * 60 * 1000);
        scheduledAt.setSeconds(0, 0);
    }

    // Check if club already has a match scheduled for this time slot
    const existing = await prisma.match.findFirst({
        where: {
            scheduledAt,
            status: { in: ['SCHEDULED', 'LIVE'] },
            OR: [{ homeClubId: clubId }, { awayClubId: clubId }]
        }
    });
    if (existing) return null;

    const allClubs = await prisma.club.findMany({ select: { id: true, isBot: true } });
    const scheduledMatches = await prisma.match.findMany({
        where: { scheduledAt, status: { in: ['SCHEDULED', 'LIVE'] } },
        include: { homeClub: { select: { id: true, isBot: true } }, awayClub: { select: { id: true, isBot: true } } }
    });
    const scheduledClubIds = new Set();
    for (const m of scheduledMatches) {
        scheduledClubIds.add(m.homeClubId);
        scheduledClubIds.add(m.awayClubId);
    }

    // Priority 1: Find a real club with no match at all
    const unmatchedReal = allClubs.filter(c => c.id !== clubId && !c.isBot && !scheduledClubIds.has(c.id));
    if (unmatchedReal.length > 0) {
        const opponent = unmatchedReal[Math.floor(Math.random() * unmatchedReal.length)];
        return createFixture(clubId, opponent.id, scheduledAt);
    }

    // Priority 2: Find a real club that's currently matched against a bot — steal them
    const realVsBotMatches = scheduledMatches.filter(m => {
        const homeIsBot = m.homeClub.isBot;
        const awayIsBot = m.awayClub.isBot;
        // One side is real, other is bot, and the real side is not us
        return (
            (!homeIsBot && awayIsBot && m.homeClubId !== clubId) ||
            (homeIsBot && !awayIsBot && m.awayClubId !== clubId)
        );
    });
    if (realVsBotMatches.length > 0) {
        const targetMatch = realVsBotMatches[Math.floor(Math.random() * realVsBotMatches.length)];
        const realOpponentId = targetMatch.homeClub.isBot ? targetMatch.awayClubId : targetMatch.homeClubId;
        await prisma.match.delete({ where: { id: targetMatch.id } });
        console.log(`Replaced bot match ${targetMatch.id} — pairing real clubs together`);
        return createFixture(clubId, realOpponentId, scheduledAt);
    }

    // Priority 3: No real players available — assign an existing idle bot
    const unmatchedBots = allClubs.filter(c => c.id !== clubId && c.isBot && !scheduledClubIds.has(c.id));
    if (unmatchedBots.length > 0) {
        const bot = unmatchedBots[Math.floor(Math.random() * unmatchedBots.length)];
        return createFixture(clubId, bot.id, scheduledAt);
    }

    // Priority 4: No idle bots — create a new bot
    const newBot = await createBotClub();
    return createFixture(clubId, newBot.id, scheduledAt);
}

async function createFixture(clubId, opponentId, scheduledAt) {
    const isHome = Math.random() < 0.5;
    const referee = pickReferee();
    const fixture = await prisma.match.create({
        data: {
            homeClubId: isHome ? clubId : opponentId,
            awayClubId: isHome ? opponentId : clubId,
            status: 'SCHEDULED',
            scheduledAt,
            refereeJson: JSON.stringify(referee),
            matchReport: '{}'
        }
    });
    console.log(`Match assigned: ${fixture.homeClubId} vs ${fixture.awayClubId} at ${scheduledAt.toISOString()}`);
    try { await notifyFixture(fixture); } catch (e) { console.error('Fixture notification error:', e); }
    return fixture;
}

// ==================== FIXTURE GENERATION ====================

async function generateFixtures(customScheduledAt) {
    // If an active season exists, the league system manages all match scheduling — skip legacy creation
    const activeSeason = await prisma.season.findFirst({ where: { active: true }, select: { id: true } });
    if (activeSeason) {
        console.log('Skipping legacy fixture generation — active season in progress.');
        return [];
    }

    // Don't generate fixtures while matches are still LIVE
    const liveCount = await prisma.match.count({ where: { status: 'LIVE' } });
    if (liveCount > 0) {
        console.log('Skipping fixture generation — there are still LIVE matches.');
        return [];
    }

    // Use provided time or generate a random time 6-12 hours from now
    let scheduledAt;
    if (customScheduledAt) {
        scheduledAt = new Date(customScheduledAt);
    } else {
        const now = new Date();
        const hoursFromNow = 6 + Math.random() * 6; // 6 to 12 hours
        scheduledAt = new Date(now.getTime() + hoursFromNow * 60 * 60 * 1000);
        // Round to nearest :00 or :30
        const min = scheduledAt.getUTCMinutes();
        if (min < 30) scheduledAt.setUTCMinutes(30, 0, 0);
        else if (min > 30) { scheduledAt.setUTCHours(scheduledAt.getUTCHours() + 1, 0, 0, 0); }
        else scheduledAt.setUTCSeconds(0, 0);
    }

    // Find clubs that DON'T have a match for this time slot
    const allClubs = await prisma.club.findMany({ select: { id: true, isBot: true } });
    if (allClubs.length < 1) return [];

    const scheduledMatches = await prisma.match.findMany({
        where: { scheduledAt, status: { in: ['SCHEDULED', 'LIVE'] } },
        select: { homeClubId: true, awayClubId: true }
    });
    const scheduledClubIds = new Set();
    for (const m of scheduledMatches) {
        scheduledClubIds.add(m.homeClubId);
        scheduledClubIds.add(m.awayClubId);
    }

    const unmatched = allClubs.filter(c => !scheduledClubIds.has(c.id));
    if (unmatched.length < 1) return [];

    // Only create fixtures for real clubs — bots exist only as opponents
    const realClubs = unmatched.filter(c => !c.isBot).sort(() => Math.random() - 0.5);
    if (realClubs.length < 1) return [];
    const idleBots = unmatched.filter(c => c.isBot).sort(() => Math.random() - 0.5);
    const fixtures = [];

    // Pair real clubs with each other first
    const paired = [];
    for (let i = 0; i < realClubs.length - 1; i += 2) {
        paired.push([realClubs[i], realClubs[i + 1]]);
    }

    // If odd real club left, pair with an existing idle bot (or create one)
    if (realClubs.length % 2 === 1) {
        const loneClub = realClubs[realClubs.length - 1];
        if (idleBots.length > 0) {
            paired.push([loneClub, idleBots[0]]);
        } else {
            const bot = await createBotClub();
            paired.push([loneClub, bot]);
        }
    }

    for (const [a, b] of paired) {
        const fixture = await prisma.match.create({
            data: {
                homeClubId: a.id,
                awayClubId: b.id,
                status: 'SCHEDULED',
                scheduledAt,
                refereeJson: JSON.stringify(pickReferee()),
                matchReport: '{}'
            },
            include: {
                homeClub: { select: { id: true, name: true } },
                awayClub: { select: { id: true, name: true } }
            }
        });
        fixtures.push(fixture);
        try { await notifyFixture(fixture); } catch (e) { console.error('Fixture notification error:', e); }
    }

    console.log(`Fixtures generated: ${fixtures.length} matches scheduled for ${scheduledAt.toISOString()}`);
    return fixtures;
}

// ==================== POST-MATCH ANALYSIS ====================

function generatePostMatchAnalysis(ctx) {
    const {
        homeClub, awayClub, rawHomeClub, rawAwayClub,
        homeBase, awayBase, homeStr, awayStr,
        homeScore, awayScore, homeAvgOvr, awayAvgOvr,
        extraTime, penaltyHome, penaltyAway,
        homeSquad, awaySquad
    } = ctx;

    const lines = [];
    const hName = homeClub.name, aName = awayClub.name;
    const penaltyWin = penaltyHome != null && penaltyHome !== penaltyAway;
    const isDraw = homeScore === awayScore && !penaltyWin;
    const homeWon = homeScore > awayScore || (penaltyWin && penaltyHome > penaltyAway);
    const winnerName = isDraw ? null : homeWon ? hName : aName;
    const loserName = isDraw ? null : homeWon ? aName : hName;
    const totalGoals = homeScore + awayScore;

    // OVR comparison
    const ovrDiff = Math.abs(homeAvgOvr - awayAvgOvr);
    const strongerName = homeAvgOvr >= awayAvgOvr ? hName : aName;
    const weakerName = homeAvgOvr >= awayAvgOvr ? aName : hName;
    const strongerOvr = Math.max(homeAvgOvr, awayAvgOvr);
    const weakerOvr = Math.min(homeAvgOvr, awayAvgOvr);
    const strongerWon = (homeWon && homeAvgOvr >= awayAvgOvr) || (!homeWon && !isDraw && awayAvgOvr > homeAvgOvr);
    const upset = !isDraw && !penaltyWin && !strongerWon && ovrDiff >= 3;

    // Morale & Form averages (from raw players — pre-morale/form adjustments)
    const avgStat = (players, key) => {
        if (!players || players.length === 0) return 50;
        return Math.round(players.reduce((s, p) => s + (p[key] ?? 50), 0) / players.length);
    };
    const homeMorale = avgStat(rawHomeClub.players, 'morale');
    const awayMorale = avgStat(rawAwayClub.players, 'morale');
    const homeForm = avgStat(rawHomeClub.players, 'form');
    const awayForm = avgStat(rawAwayClub.players, 'form');

    // Strength summary (after all modifiers)
    const hTotalStr = homeStr.attack + homeStr.midfield + homeStr.defense + homeStr.goalkeeping;
    const aTotalStr = awayStr.attack + awayStr.midfield + awayStr.defense + awayStr.goalkeeping;

    // --- Build analysis paragraphs ---

    // 1. Result summary
    if (penaltyWin) {
        lines.push(`A tightly contested knockout tie that couldn't be settled in regular play. ${hName} and ${aName} were locked at ${homeScore}-${awayScore} after ${extraTime ? '120' : '90'} minutes, and the match was ultimately decided on penalties (${penaltyHome}-${penaltyAway}) in favor of ${winnerName}.`);
    } else if (isDraw) {
        if (ovrDiff >= 5) {
            lines.push(`A hard-fought draw between two unevenly matched sides. ${strongerName} (OVR ${strongerOvr}) will feel disappointed not to have taken all three points against ${weakerName} (OVR ${weakerOvr}), who showed resilience throughout the match.`);
        } else if (totalGoals === 0) {
            lines.push(`A cagey, tactical affair that ended goalless. Both teams cancelled each other out and neither could create enough quality chances to break the deadlock.`);
        } else if (totalGoals >= 4) {
            lines.push(`An entertaining ${homeScore}-${awayScore} draw with goals flowing at both ends. Neither defense could hold firm, but both attacks were equally clinical.`);
        } else {
            lines.push(`A fair result as the match ended ${homeScore}-${awayScore}. Both teams were closely matched and neither deserved to lose.`);
        }
    } else if (upset) {
        const bigUpset = ovrDiff >= 8;
        if (bigUpset) {
            lines.push(`A stunning upset! ${winnerName} (OVR ${homeWon ? homeAvgOvr : awayAvgOvr}) pulled off a remarkable victory against the much stronger ${loserName} (OVR ${homeWon ? awayAvgOvr : homeAvgOvr}). On paper, this result defied all expectations.`);
        } else {
            lines.push(`${winnerName} produced a surprise result, overcoming the higher-rated ${loserName}. Football is unpredictable, and today the underdog came out on top.`);
        }
    } else if (strongerWon && ovrDiff >= 5) {
        const margin = Math.abs(homeScore - awayScore);
        if (margin >= 3) {
            lines.push(`${winnerName} dominated this match from start to finish, winning ${homeScore}-${awayScore}. The quality gap between the two squads was clear throughout.`);
        } else {
            lines.push(`${winnerName} secured a professional ${homeScore}-${awayScore} victory, using their superior squad quality to control the game.`);
        }
    } else {
        lines.push(`${winnerName} claimed a ${homeScore}-${awayScore} ${homeWon ? 'home' : 'away'} victory in a competitive match.`);
    }

    // 2. Morale/Form impact — both draws and decisive results
    if (isDraw || penaltyWin) {
        // Analyze both teams independently for draws / penalty wins
        for (const [name, morale, form] of [[hName, homeMorale, homeForm], [aName, awayMorale, awayForm]]) {
            if (morale < 35) {
                lines.push(`${name}'s squad morale was critically low (${morale}/100) heading into this match. Players looked hesitant and lacked belief.`);
            } else if (morale < 45) {
                lines.push(`Low squad morale (${morale}/100) limited ${name}'s ability to impose themselves on the game.`);
            } else if (morale > 70) {
                lines.push(`${name} entered full of confidence (morale ${morale}/100), which translated into sharp, positive play.`);
            }
            if (form < 35) {
                lines.push(`${name}'s poor recent form (${form}/100) was visible, with players looking rusty and off the pace.`);
            } else if (form > 70) {
                lines.push(`${name}'s excellent form (${form}/100) showed, with the squad looking well-drilled and cohesive.`);
            }
        }
    } else {
        // Clear winner/loser
        const wMorale = homeWon ? homeMorale : awayMorale;
        const lMorale = homeWon ? awayMorale : homeMorale;
        const wForm = homeWon ? homeForm : awayForm;
        const lForm = homeWon ? awayForm : homeForm;

        if (lMorale < 35) {
            lines.push(`${loserName}'s squad morale was critically low (${lMorale}/100) heading into this match, and the lack of confidence showed in their performance. Players looked hesitant and struggled to create anything meaningful.`);
        } else if (lMorale < 45) {
            lines.push(`Low squad morale (${lMorale}/100) was a factor for ${loserName}, with several players appearing flat and disengaged throughout the match.`);
        }
        if (wMorale > 70) {
            lines.push(`${winnerName} entered the match brimming with confidence (morale ${wMorale}/100), and that positive energy translated into a sharp, decisive performance.`);
        }
        if (lForm < 35) {
            lines.push(`${loserName}'s players were in poor form (${lForm}/100), and the rustiness was evident in their passing and movement.`);
        }
        if (wForm > 70) {
            lines.push(`${winnerName}'s squad was in excellent form (${wForm}/100), with players looking sharp and well-drilled.`);
        }
    }

    // 3. Tactical & strength analysis
    const areas = ['attack', 'midfield', 'defense'];
    const hWins = areas.filter(a => homeStr[a] > awayStr[a]).length;
    const aWins = areas.filter(a => awayStr[a] > homeStr[a]).length;

    if (hWins === 3 || aWins === 3) {
        const domName = hWins === 3 ? hName : aName;
        const otherName = hWins === 3 ? aName : hName;
        if (isDraw) {
            lines.push(`${domName} held a statistical advantage in all three zones — attack, midfield, and defense — but couldn't convert that dominance into a winning goal. ${otherName} defended resiliently.`);
        } else {
            lines.push(`${domName} held a statistical advantage in all three zones — attack, midfield, and defense — giving them control over the flow of the match.`);
        }
    } else if (hWins >= 2 || aWins >= 2) {
        const domName = hWins >= 2 ? hName : aName;
        const weakArea = areas.find(a => (domName === hName ? homeStr[a] < awayStr[a] : awayStr[a] < homeStr[a]));
        lines.push(`${domName} was stronger in most areas of the pitch, though their ${weakArea} was outperformed by the opposition.`);
    } else {
        lines.push(`Both sides had balanced strengths across different areas of the pitch, making it a closely-fought tactical battle.`);
    }

    // 4. Key tactical choices that mattered
    const homeStyleLabel = homeClub.playStyle || 'balanced';
    const awayStyleLabel = awayClub.playStyle || 'balanced';
    const homeCounter = getStyleCounterBonus(homeStyleLabel, awayStyleLabel);
    const awayCounter = getStyleCounterBonus(awayStyleLabel, homeStyleLabel);

    if (homeCounter > 0) {
        lines.push(`${hName}'s ${homeStyleLabel} approach was an effective counter to ${aName}'s ${awayStyleLabel} style, giving them a tactical edge in buildup play.`);
    }
    if (awayCounter > 0) {
        lines.push(`${aName}'s ${awayStyleLabel} approach exploited weaknesses in ${hName}'s ${homeStyleLabel} setup.`);
    }

    // 5. Missing starters impact
    const homeMissing = (rawHomeClub.players || []).filter(p => (p.injuredMatches || 0) > 0 || (p.suspendedMatches || 0) > 0);
    const awayMissing = (rawAwayClub.players || []).filter(p => (p.injuredMatches || 0) > 0 || (p.suspendedMatches || 0) > 0);
    const homeKeyAbsences = homeMissing.filter(p => (p.overall || 0) >= 75);
    const awayKeyAbsences = awayMissing.filter(p => (p.overall || 0) >= 75);

    if (homeKeyAbsences.length >= 2) {
        lines.push(`${hName} were missing ${homeKeyAbsences.length} key players through injury or suspension, which significantly weakened their lineup.`);
    } else if (homeKeyAbsences.length === 1) {
        lines.push(`The absence of ${homeKeyAbsences[0].firstName} ${homeKeyAbsences[0].lastName} (OVR ${homeKeyAbsences[0].overall}) was felt for ${hName}.`);
    }
    if (awayKeyAbsences.length >= 2) {
        lines.push(`${aName} were without ${awayKeyAbsences.length} key players, making this fixture even harder.`);
    } else if (awayKeyAbsences.length === 1) {
        lines.push(`${aName} sorely missed ${awayKeyAbsences[0].firstName} ${awayKeyAbsences[0].lastName} (OVR ${awayKeyAbsences[0].overall}).`);
    }

    // 6. Scoreline context — skipped for draws (already covered in section 1)
    if (!isDraw && !penaltyWin) {
        if (totalGoals >= 5) {
            lines.push(`A high-scoring thriller with ${totalGoals} goals. Defensive frailties on both sides made for an entertaining spectacle.`);
        } else if (totalGoals === 1) {
            lines.push(`A tight, low-scoring affair decided by a single goal. Defensive discipline was the story of the match.`);
        }
    }

    // 7. Home advantage note (not for penalty wins — already described)
    if (!penaltyWin) {
        if (homeWon && !isDraw) {
            lines.push(`Playing at home provided an additional boost to ${hName}, who used the familiar surroundings to their advantage.`);
        } else if (!homeWon && !isDraw) {
            lines.push(`${aName} managed to overcome the away disadvantage and claimed an impressive road victory.`);
        }
    }

    return lines;
}

// ==================== SIMULATE A SINGLE MATCH ====================

// Extract match calculation logic (pure, no DB ops)
function _calcMatchResult(scheduled) {
    const rawHomeClub = scheduled.homeClub;
    const rawAwayClub = scheduled.awayClub;

    const homeSquad = buildMatchSquad(rawHomeClub);
    const awaySquad = buildMatchSquad(rawAwayClub);

    const homeClub = {
        ...rawHomeClub,
        players: homeSquad.starters,
        matchStarters: homeSquad.starters,
        matchBench: homeSquad.bench,
    };
    const awayClub = {
        ...rawAwayClub,
        players: awaySquad.starters,
        matchStarters: awaySquad.starters,
        matchBench: awaySquad.bench,
    };

    const homeEffective = applyMoraleAndForm(homeClub.players);
    const awayEffective = applyMoraleAndForm(awayClub.players);
    const homeStr = getTeamStrength(homeEffective, homeClub.formation);
    const awayStr = getTeamStrength(awayEffective, awayClub.formation);

    const homeStyle = PLAY_STYLE_BONUS[homeClub.playStyle] || PLAY_STYLE_BONUS['balanced'];
    const awayStyle = PLAY_STYLE_BONUS[awayClub.playStyle] || PLAY_STYLE_BONUS['balanced'];
    homeStr.attack *= homeStyle.attack; homeStr.midfield *= homeStyle.midfield; homeStr.defense *= homeStyle.defense;
    awayStr.attack *= awayStyle.attack; awayStr.midfield *= awayStyle.midfield; awayStr.defense *= awayStyle.defense;

    homeStr.attack *= (1 + getStyleCounterBonus(homeClub.playStyle || 'balanced', awayClub.playStyle || 'balanced'));
    awayStr.attack *= (1 + getStyleCounterBonus(awayClub.playStyle || 'balanced', homeClub.playStyle || 'balanced'));

    const homePress = PRESSING_MOD[homeClub.pressing] || PRESSING_MOD['medium'];
    const awayPress = PRESSING_MOD[awayClub.pressing] || PRESSING_MOD['medium'];
    awayStr.midfield *= (1 + homePress.oppMidfield); homeStr.midfield *= (1 + awayPress.oppMidfield);

    homeStr.defense *= (TACKLING_MOD[homeClub.tackling] || TACKLING_MOD['normal']).defenseBonus;
    awayStr.defense *= (TACKLING_MOD[awayClub.tackling] || TACKLING_MOD['normal']).defenseBonus;

    if (homeClub.captainId && homeClub.players.some(p => p.id === homeClub.captainId)) {
        homeStr.attack *= 1.03; homeStr.midfield *= 1.03; homeStr.defense *= 1.03;
    }
    if (awayClub.captainId && awayClub.players.some(p => p.id === awayClub.captainId)) {
        awayStr.attack *= 1.03; awayStr.midfield *= 1.03; awayStr.defense *= 1.03;
    }

    if (homeClub.offsideTrap) awayStr.attack *= 0.97;
    if (awayClub.offsideTrap) homeStr.attack *= 0.97;

    const homeAtkStyle = ATTACK_STYLE_BONUS[homeClub.attackStyle] || ATTACK_STYLE_BONUS['direct'];
    const awayAtkStyle = ATTACK_STYLE_BONUS[awayClub.attackStyle] || ATTACK_STYLE_BONUS['direct'];
    homeStr.attack *= homeAtkStyle.attack; homeStr.midfield *= homeAtkStyle.midfield;
    awayStr.attack *= awayAtkStyle.attack; awayStr.midfield *= awayAtkStyle.midfield;

    const homeDefLine = DEF_LINE_MOD[homeClub.defensiveLine] || DEF_LINE_MOD['medium'];
    const awayDefLine = DEF_LINE_MOD[awayClub.defensiveLine] || DEF_LINE_MOD['medium'];
    homeStr.defense *= homeDefLine.defenseBonus;
    awayStr.defense *= awayDefLine.defenseBonus;

    const homeAtkZone = ATTACK_ZONE_BONUS[homeClub.attackZone] || ATTACK_ZONE_BONUS['balanced'];
    const awayAtkZone = ATTACK_ZONE_BONUS[awayClub.attackZone] || ATTACK_ZONE_BONUS['balanced'];
    homeStr.attack *= homeAtkZone.attack;
    awayStr.attack *= awayAtkZone.attack;

    if (homeClub.shootOnSight) { homeStr.attack *= 1.12; homeStr.midfield *= 0.92; }
    if (awayClub.shootOnSight) { awayStr.attack *= 1.12; awayStr.midfield *= 0.92; }

    // Home advantage: +3% attack, +2% midfield for home team
    homeStr.attack *= 1.03;
    homeStr.midfield *= 1.02;

    // Soft diminishing returns on tactic stacking (no hard cap)
    const softCap = (val, base) => {
        if (base <= 0) return val;
        const ratio = val / base;
        // Compress towards 1.0: bonuses/penalties get weaker as they stack
        const compressed = ratio > 1 ? 1 + Math.log(ratio) * 0.7 : 1 - Math.log(1 / ratio) * 0.7;
        return base * compressed;
    };
    const homeBase = getTeamStrength(homeEffective, homeClub.formation);
    const awayBase = getTeamStrength(awayEffective, awayClub.formation);
    homeStr.attack = softCap(homeStr.attack, homeBase.attack);
    homeStr.midfield = softCap(homeStr.midfield, homeBase.midfield);
    homeStr.defense = softCap(homeStr.defense, homeBase.defense);
    awayStr.attack = softCap(awayStr.attack, awayBase.attack);
    awayStr.midfield = softCap(awayStr.midfield, awayBase.midfield);
    awayStr.defense = softCap(awayStr.defense, awayBase.defense);

    let homeScore = simulateGoals(homeStr.attack + homeStr.midfield * 0.25, awayStr.defense + awayStr.midfield * 0.2, awayStr.goalkeeping);
    let awayScore = simulateGoals(awayStr.attack + awayStr.midfield * 0.25, homeStr.defense + homeStr.midfield * 0.2, homeStr.goalkeeping);

    // Late-game comeback momentum: losing team by 1 has ~12% chance of a late equalizer
    if (Math.abs(homeScore - awayScore) === 1) {
        const losingTeamAtk = homeScore < awayScore
            ? homeStr.attack + homeStr.midfield * 0.3
            : awayStr.attack + awayStr.midfield * 0.3;
        const winningTeamDef = homeScore < awayScore
            ? awayStr.defense
            : homeStr.defense;
        const comebackChance = losingTeamAtk > winningTeamDef ? 0.14 : 0.08;
        if (Math.random() < comebackChance) {
            if (homeScore < awayScore) homeScore++;
            else awayScore++;
        }
    }

    const tacticsContext = {
        homeTackling: homeClub.tackling || 'normal', awayTackling: awayClub.tackling || 'normal',
        homeOffsideTrap: homeClub.offsideTrap || false, awayOffsideTrap: awayClub.offsideTrap || false,
        homePressing: homeClub.pressing || 'medium', awayPressing: awayClub.pressing || 'medium',
        homePenaltyTaker: homeClub.penaltyTakerId, awayPenaltyTaker: awayClub.penaltyTakerId,
        homeShootOnSight: homeClub.shootOnSight || false, awayShootOnSight: awayClub.shootOnSight || false,
        homeStr, awayStr,
        preAssignedReferee: scheduled.refereeJson ? JSON.parse(scheduled.refereeJson) : null
    };
    const report = generateMatchReport(homeClub, awayClub, homeScore, awayScore, tacticsContext);

    // For knockout stages, resolve draws with extra time + penalties
    const knockoutStages = ['RO32', 'RO16', 'QF', 'SF', 'FINAL', 'THIRD'];
    let finalHomeScore = homeScore;
    let finalAwayScore = awayScore;
    let extraTime = false;
    let penaltyHome = null;
    let penaltyAway = null;

    if (knockoutStages.includes(scheduled.stage) && homeScore === awayScore) {
        extraTime = true;
        // Extra time: realistic ~12% chance per team (real ET rarely sees goals)
        if (Math.random() < 0.12) finalHomeScore++;
        if (Math.random() < 0.12) finalAwayScore++;

        if (finalHomeScore !== homeScore || finalAwayScore !== awayScore) {
            // Add extra time goal events
            const etEvents = [];
            const homeExtraTimePool = report._eventPools?.home?.length ? report._eventPools.home : homeClub.players;
            const awayExtraTimePool = report._eventPools?.away?.length ? report._eventPools.away : awayClub.players;
            if (finalHomeScore > homeScore) {
                const scorer = pickScorer(homeExtraTimePool || []);
                const sName = scorer ? `${scorer.firstName} ${scorer.lastName}` : 'Unknown';
                etEvents.push({ minute: 105 + Math.floor(Math.random() * 25), type: 'GOAL', team: 'home', club: homeClub.name, player: sName, playerId: scorer?.id, commentary: `EXTRA TIME GOAL! ${sName} scores in extra time!` });
            }
            if (finalAwayScore > awayScore) {
                const scorer = pickScorer(awayExtraTimePool || []);
                const sName = scorer ? `${scorer.firstName} ${scorer.lastName}` : 'Unknown';
                etEvents.push({ minute: 105 + Math.floor(Math.random() * 25), type: 'GOAL', team: 'away', club: awayClub.name, player: sName, playerId: scorer?.id, commentary: `EXTRA TIME GOAL! ${sName} scores in extra time!` });
            }
            report.events.push(...etEvents);
            report.events.sort((a, b) => a.minute - b.minute);
        }

        report.extraTime = true;
        report.homeScore = finalHomeScore;
        report.awayScore = finalAwayScore;

        // If still tied, penalty shootout
        if (finalHomeScore === finalAwayScore) {
            const homePenPool = report._eventPools?.home?.length ? report._eventPools.home : homeClub.players;
            const awayPenPool = report._eventPools?.away?.length ? report._eventPools.away : awayClub.players;
            const pen = simulatePenalties(homePenPool || [], awayPenPool || []);
            penaltyHome = pen.home;
            penaltyAway = pen.away;
            report.penaltyHome = penaltyHome;
            report.penaltyAway = penaltyAway;
            report.events.push({
                minute: 120, type: 'PENALTY_SHOOTOUT', team: null, club: null,
                player: `Penalties: ${penaltyHome} - ${penaltyAway}`,
                commentary: `It goes to penalties! ${penaltyHome > penaltyAway ? homeClub.name : awayClub.name} wins ${penaltyHome}-${penaltyAway} on penalties!`
            });
        }
    }

    delete report._eventPools;

    // Generate post-match analysis based on actual match context
    report.analysis = generatePostMatchAnalysis({
        homeClub, awayClub, rawHomeClub, rawAwayClub,
        homeBase, awayBase, homeStr, awayStr,
        homeScore: finalHomeScore, awayScore: finalAwayScore,
        homeAvgOvr: report.homeAvgOvr, awayAvgOvr: report.awayAvgOvr,
        extraTime, penaltyHome, penaltyAway,
        homeSquad, awaySquad
    });

    return { homeScore: finalHomeScore, awayScore: finalAwayScore, report, extraTime, penaltyHome, penaltyAway };
}

function simulatePenalties(homePlayers, awayPlayers) {
    // Penalty success based on shooting stat: base 55% + shooting bonus up to ~92%
    const getPenChance = (players, index) => {
        if (!players || players.length === 0) return 0.75;
        const sorted = [...players].filter(p => p.position !== 'GK').sort((a, b) => (b.shooting || 50) - (a.shooting || 50));
        const taker = sorted[index % sorted.length] || players[0];
        const shooting = taker?.shooting || 50;
        return Math.min(0.92, 0.55 + (shooting / 200));
    };
    let home = 0, away = 0;
    for (let i = 0; i < 5; i++) {
        if (Math.random() < getPenChance(homePlayers, i)) home++;
        if (Math.random() < getPenChance(awayPlayers, i)) away++;
    }
    let round = 5;
    while (home === away) {
        const h = Math.random() < getPenChance(homePlayers, round) ? 1 : 0;
        const a = Math.random() < getPenChance(awayPlayers, round) ? 1 : 0;
        home += h;
        away += a;
        round++;
    }
    return { home, away };
}
async function preCalculateMatch(matchId) {
    const scheduled = await prisma.match.findUnique({
        where: { id: matchId },
        include: {
            homeClub: { include: { players: true } },
            awayClub: { include: { players: true } }
        }
    });
    if (!scheduled || scheduled.status !== 'LIVE') return null;
    if (scheduled.matchReport && scheduled.matchReport !== '{}') return null; // already done

    const { homeScore, awayScore, report, extraTime, penaltyHome, penaltyAway } = _calcMatchResult(scheduled);
    // Store full report but DO NOT set homeScore/awayScore in DB yet — prevents score leaking before match ends
    const updateData = { matchReport: JSON.stringify(report) };
    if (extraTime) updateData.extraTime = true;
    if (penaltyHome != null) updateData.penaltyHome = penaltyHome;
    if (penaltyAway != null) updateData.penaltyAway = penaltyAway;
    await prisma.match.update({ where: { id: matchId }, data: updateData });
    console.log(`Pre-calculated: ${report.homeClub} ${homeScore}-${awayScore} ${report.awayClub}`);
    return { homeScore, awayScore, report };
}

async function simulateScheduledMatch(matchId) {
    const scheduled = await prisma.match.findUnique({
        where: { id: matchId },
        include: {
            homeClub: { include: { players: true } },
            awayClub: { include: { players: true } }
        }
    });

    if (!scheduled || (scheduled.status !== 'SCHEDULED' && scheduled.status !== 'LIVE')) return null;

    const homeClub = scheduled.homeClub;
    const awayClub = scheduled.awayClub;

    // If pre-calculated (LIVE match with stored report), reuse it — skip recalculation
    let homeScore, awayScore, report, extraTime, penaltyHome, penaltyAway;
    if (scheduled.status === 'LIVE' && scheduled.matchReport && scheduled.matchReport !== '{}') {
        report = JSON.parse(scheduled.matchReport);
        homeScore = report.homeScore;
        awayScore = report.awayScore;
        extraTime = scheduled.extraTime || report.extraTime || false;
        penaltyHome = scheduled.penaltyHome ?? report.penaltyHome ?? null;
        penaltyAway = scheduled.penaltyAway ?? report.penaltyAway ?? null;
    } else {
        ({ homeScore, awayScore, report, extraTime, penaltyHome, penaltyAway } = _calcMatchResult(scheduled));
    }

    const updateData = {
        homeScore, awayScore, matchReport: JSON.stringify(report),
        status: 'PLAYED', playedAt: new Date()
    };
    if (extraTime) updateData.extraTime = true;
    if (penaltyHome != null) updateData.penaltyHome = penaltyHome;
    if (penaltyAway != null) updateData.penaltyAway = penaltyAway;

    const match = await prisma.match.update({ where: { id: matchId }, data: updateData });

    try { await notifyMatchResult(match, report); } catch (e) { console.error('Result notification error:', e); }

    const isTestMatch = !scheduled.leagueId && !scheduled.tournamentId;
    if (isTestMatch) { console.log('Skipped post-match stats for TEST:', matchId); return match; }

    try { await settleBets(matchId, homeScore, awayScore); } catch (e) { console.error('Bet settlement error:', e); }

    // Event-based XP rewards with age multiplier
    const xpMap = {};
    const allPlayers = [...(homeClub.players || []), ...(awayClub.players || [])];
    for (const p of allPlayers) { xpMap[p.id] = 2 + Math.floor(Math.random() * 2); }
    for (const evt of report.events) {
        if (!evt.playerId) continue;
        switch (evt.type) {
            case 'GOAL': xpMap[evt.playerId] = (xpMap[evt.playerId] || 0) + 5; break;
            case 'SAVE': xpMap[evt.playerId] = (xpMap[evt.playerId] || 0) + 3; break;
            case 'TACKLE': xpMap[evt.playerId] = (xpMap[evt.playerId] || 0) + 2; break;
            case 'YELLOW_CARD': case 'RED_CARD': case 'SECOND_YELLOW_RED': case 'FOUL': case 'OFFSIDE':
                xpMap[evt.playerId] = (xpMap[evt.playerId] || 0) + 1; break;
            case 'PENALTY_MISS': xpMap[evt.playerId] = (xpMap[evt.playerId] || 0) + 1; break;
        }
        if (evt.assistPlayerId) xpMap[evt.assistPlayerId] = (xpMap[evt.assistPlayerId] || 0) + 4;
    }
    const [homeStaff, awayStaff] = await Promise.all([
        prisma.clubStaff.findUnique({ where: { clubId: homeClub.id } }).catch(() => null),
        prisma.clubStaff.findUnique({ where: { clubId: awayClub.id } }).catch(() => null)
    ]);
    const fitnessClubs = new Set();
    if (staffTypeActive(homeStaff, 'fitnessCoach') && homeStaff?.fitnessCoachTier >= 1) fitnessClubs.add(homeClub.id);
    if (staffTypeActive(awayStaff, 'fitnessCoach') && awayStaff?.fitnessCoachTier >= 1) fitnessClubs.add(awayClub.id);

    const xpUpdates = Object.entries(xpMap).map(([playerId, xp]) => {
        const player = allPlayers.find(p => p.id === playerId);
        const fitnessMultiplier = fitnessClubs.has(player?.clubId) ? 1.2 : 1.0;
        const adjustedXp = Math.round(xp * getAgeXpMultiplier(player?.age || 25) * fitnessMultiplier);
        return prisma.player.update({ where: { id: playerId }, data: { xp: { increment: adjustedXp } } }).catch(() => { });
    });
    await Promise.all(xpUpdates);

    // Update morale based on result — scorers get extra boost, GK on losing team penalized more
    const baseMorale = homeScore > awayScore ? { home: 8, away: -6 } : homeScore < awayScore ? { home: -6, away: 8 } : { home: 2, away: 2 };
    await prisma.player.updateMany({ where: { clubId: homeClub.id }, data: { morale: { increment: baseMorale.home } } });
    await prisma.player.updateMany({ where: { clubId: awayClub.id }, data: { morale: { increment: baseMorale.away } } });
    // Scorers get extra morale boost
    const scorerIds = report.events.filter(e => e.type === 'GOAL' && e.playerId).map(e => e.playerId);
    if (scorerIds.length > 0) {
        await prisma.player.updateMany({ where: { id: { in: scorerIds } }, data: { morale: { increment: 5 } } });
    }
    // GK on losing team gets extra morale penalty
    const losingClubId = homeScore > awayScore ? awayClub.id : homeScore < awayScore ? homeClub.id : null;
    if (losingClubId) {
        await prisma.player.updateMany({ where: { clubId: losingClubId, position: 'GK' }, data: { morale: { increment: -4 } } });
    }
    await prisma.player.updateMany({ where: { morale: { gt: 100 } }, data: { morale: 100 } });
    await prisma.player.updateMany({ where: { morale: { lt: 0 } }, data: { morale: 0 } });

    // Score predictions
    const predictions = await prisma.matchPrediction.findMany({ where: { matchId } });
    for (const pred of predictions) {
        let pts = 0;
        if (pred.predHome === homeScore && pred.predAway === awayScore) pts = 3;
        else if ((pred.predHome > pred.predAway && homeScore > awayScore) || (pred.predHome < pred.predAway && homeScore < awayScore) || (pred.predHome === pred.predAway && homeScore === awayScore)) pts = 1;
        if (pts > 0) {
            await prisma.matchPrediction.update({ where: { id: pred.id }, data: { points: pts } });
            const userClub = await prisma.club.findFirst({ where: { userId: pred.userId } });
            if (userClub) await prisma.club.update({ where: { id: userClub.id }, data: { balance: { increment: pts * 5000 } } });
        }
    }

    // Stats (league only) + income (all matches)
    const baseIncome = 20000, winBonus = 30000;
    const isLeague = !!scheduled.leagueId;
    if (homeScore > awayScore) {
        await prisma.club.update({ where: { id: homeClub.id }, data: { ...(isLeague ? { wins: { increment: 1 }, points: { increment: 3 }, goalsFor: { increment: homeScore }, goalsAg: { increment: awayScore } } : {}), balance: { increment: baseIncome + winBonus } } });
        await prisma.club.update({ where: { id: awayClub.id }, data: { ...(isLeague ? { losses: { increment: 1 }, goalsFor: { increment: awayScore }, goalsAg: { increment: homeScore } } : {}), balance: { increment: baseIncome } } });
    } else if (homeScore < awayScore) {
        await prisma.club.update({ where: { id: awayClub.id }, data: { ...(isLeague ? { wins: { increment: 1 }, points: { increment: 3 }, goalsFor: { increment: awayScore }, goalsAg: { increment: homeScore } } : {}), balance: { increment: baseIncome + winBonus } } });
        await prisma.club.update({ where: { id: homeClub.id }, data: { ...(isLeague ? { losses: { increment: 1 }, goalsFor: { increment: homeScore }, goalsAg: { increment: awayScore } } : {}), balance: { increment: baseIncome } } });
    } else {
        await prisma.club.update({ where: { id: homeClub.id }, data: { ...(isLeague ? { draws: { increment: 1 }, points: { increment: 1 }, goalsFor: { increment: homeScore }, goalsAg: { increment: awayScore } } : {}), balance: { increment: baseIncome + 10000 } } });
        await prisma.club.update({ where: { id: awayClub.id }, data: { ...(isLeague ? { draws: { increment: 1 }, points: { increment: 1 }, goalsFor: { increment: awayScore }, goalsAg: { increment: homeScore } } : {}), balance: { increment: baseIncome + 10000 } } });
    }

    // Player condition tracking
    try {
        await prisma.$executeRawUnsafe(
            'UPDATE `Player` SET suspendedMatches = GREATEST(0, suspendedMatches - 1), injuredMatches = GREATEST(0, injuredMatches - 1) WHERE clubId IN (?, ?)',
            homeClub.id, awayClub.id
        );
        for (const evt of report.events) {
            if (!evt.playerId) continue;
            if (evt.type === 'RED_CARD') {
                const banRoll = Math.random();
                const banMatches = banRoll < 0.80 ? 1 : banRoll < 0.95 ? 2 : 3;
                await prisma.$executeRawUnsafe('UPDATE `Player` SET suspendedMatches = suspendedMatches + ? WHERE id = ?', banMatches, evt.playerId);
            }
            if (evt.type === 'SECOND_YELLOW_RED') {
                await prisma.$executeRawUnsafe(
                    'UPDATE `Player` SET yellowCards = yellowCards + 1, suspendedMatches = suspendedMatches + 1 WHERE id = ?',
                    evt.playerId
                );
            }
            if (evt.type === 'INJURY') {
                const injMatches = 1 + Math.floor(Math.random() * 2);
                await prisma.$executeRawUnsafe('UPDATE `Player` SET injuredMatches = injuredMatches + ? WHERE id = ?', injMatches, evt.playerId);
            }
            if (evt.type === 'YELLOW_CARD') {
                await prisma.$executeRawUnsafe(
                    'UPDATE `Player` SET yellowCards = yellowCards + 1, suspendedMatches = suspendedMatches + CASE WHEN (yellowCards + 1) % 4 = 0 THEN 1 ELSE 0 END WHERE id = ?',
                    evt.playerId
                );
            }
        }
    } catch (e) { console.error('Condition tracking error:', e); }

    return { match, report };
}

async function settleBets(matchId, homeScore, awayScore) {
    const result = homeScore > awayScore ? 'home' : homeScore < awayScore ? 'away' : 'draw';

    const selections = await prisma.betSelection.findMany({ where: { matchId, won: null } });
    if (selections.length === 0) return;

    const wonIds = selections.filter(s => s.prediction === result).map(s => s.id);
    const lostIds = selections.filter(s => s.prediction !== result).map(s => s.id);

    if (wonIds.length > 0) await prisma.betSelection.updateMany({ where: { id: { in: wonIds } }, data: { result, won: true } });
    if (lostIds.length > 0) await prisma.betSelection.updateMany({ where: { id: { in: lostIds } }, data: { result, won: false } });

    const affectedBetIds = [...new Set(selections.map(s => s.betId))];
    for (const betId of affectedBetIds) {
        const allSels = await prisma.betSelection.findMany({ where: { betId } });
        if (!allSels.every(s => s.won !== null)) continue;
        const betWon = allSels.every(s => s.won === true);
        const bet = await prisma.bet.update({
            where: { id: betId },
            data: { status: betWon ? 'WON' : 'LOST', settledAt: new Date() }
        });
        if (betWon) {
            const userClub = await prisma.club.findFirst({ where: { userId: bet.userId } });
            if (userClub) {
                await prisma.club.update({ where: { id: userClub.id }, data: { balance: { increment: bet.potentialWin } } });
            }
        }
    }
}

// ==================== MATCH DAY ====================

// Mark all SCHEDULED matches as LIVE (instant, no simulation)
async function startMatchDay() {
    const now = new Date();

    // Find all SCHEDULED matches whose time has arrived (scheduledAt <= now)
    const scheduled = await prisma.match.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: now } } });
    if (scheduled.length === 0) {
        console.log('No scheduled matches ready to start.');
        return { started: 0 };
    }

    await prisma.match.updateMany({
        where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
        data: { status: 'LIVE', liveAt: now }
    });
    // Pre-calculate results for all newly live matches (so live feed can stream events)
    for (const m of scheduled) {
        try { await preCalculateMatch(m.id); } catch (e) { console.error(`Pre-calc error ${m.id}:`, e); }
    }
    console.log(`Match day started: ${scheduled.length} matches now LIVE (pre-calculated)`);
    return { started: scheduled.length };
}

// Simulate all LIVE matches at once, then generate next fixtures
async function finishMatches(matchIds = null) {
    const where = matchIds?.length
        ? { status: 'LIVE', id: { in: matchIds } }
        : { status: 'LIVE' };
    const liveMatches = await prisma.match.findMany({ where });
    if (liveMatches.length === 0) {
        console.log('No live matches to finish.');
        return { finished: 0 };
    }

    let finished = 0;
    for (const m of liveMatches) {
        try {
            const result = await simulateScheduledMatch(m.id);
            if (result) {
                console.log(`Match finished: ${result.report.homeClub} ${result.report.homeScore}-${result.report.awayScore} ${result.report.awayClub}`);
                finished++;
            }
        } catch (err) {
            console.error(`Error simulating match ${m.id}:`, err);
        }
    }

    console.log(`All ${finished} matches completed.`);
    return { finished };
}

// Legacy compat: start + immediately finish
async function runDailyMatches() {
    await startMatchDay();
    const result = await finishMatches();
    return result;
}

async function updateAllPlayerForms() {
    const players = await prisma.player.findMany({ select: { id: true, clubId: true, form: true, morale: true } });

    const staffRecords = await prisma.clubStaff.findMany({
        where: { OR: [{ formCoachTier: { gt: 0 } }, { psychologistTier: { gt: 0 } }] }
    });
    const staffMap = {};
    staffRecords.forEach(s => { staffMap[s.clubId] = s; });

    const updates = players.map(p => {
        const drift = Math.floor(Math.random() * 15) - 7;
        const staff = staffMap[p.clubId];
        const formCoachActive = staffTypeActive(staff, 'formCoach');
        const psychActive = staffTypeActive(staff, 'psychologist');

        const formBonus = formCoachActive ? (staff?.formCoachTier >= 2 ? 7 : staff?.formCoachTier >= 1 ? 3 : 0) : 0;
        const formFloor = (formCoachActive && staff?.formCoachTier >= 2) ? 40 : 10;
        const newForm = Math.max(formFloor, Math.min(90, (p.form ?? 50) + drift + formBonus));

        const moraleBonus = psychActive ? (staff?.psychologistTier >= 2 ? 7 : staff?.psychologistTier >= 1 ? 3 : 0) : 0;
        const moraleFloor = (psychActive && staff?.psychologistTier >= 2) ? 40 : 0;
        const newMorale = moraleBonus > 0
            ? Math.max(moraleFloor, Math.min(100, (p.morale ?? 50) + moraleBonus))
            : (p.morale ?? 50);

        const updateData = { form: newForm };
        if (moraleBonus > 0) updateData.morale = newMorale;

        return prisma.player.update({ where: { id: p.id }, data: updateData });
    });
    for (let i = 0; i < updates.length; i += 50) {
        await Promise.all(updates.slice(i, i + 50));
    }
    console.log(`Updated form for ${players.length} players`);
}

module.exports = {
    simulateScheduledMatch,
    preCalculateMatch,
    generateFixtures,
    runDailyMatches,
    startMatchDay,
    finishMatches,
    assignMatchForClub,
    createBotClub,
    updateAllPlayerForms,
    settleBets,
    generateMatchReport,
    _calcMatchResult,
    pickReferee
};
