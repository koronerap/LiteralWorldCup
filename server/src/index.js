const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const prisma = require('./db');



const authRoutes = require('./routes/auth');
const clubRoutes = require('./routes/club');
const trainingRoutes = require('./routes/training');
const transferRoutes = require('./routes/transfer');
const matchRoutes = require('./routes/match');
const scoreboardRoutes = require('./routes/scoreboard');
const seasonRoutes = require('./routes/season');
const scoutRoutes = require('./routes/scout');
const favoriteRoutes = require('./routes/favorite');
const adminRoutes = require('./routes/admin');
const newsRoutes = require('./routes/news');
const staffRoutes = require('./routes/staff');
const bettingRoutes = require('./routes/betting');
const tournamentRoutes = require('./routes/tournament');
const { globalApiLimiter } = require('./middleware/rateLimit');
const { enforceIpBlock, getClientIp, isIpBlocked, registerAbuse } = require('./middleware/ipProtection');
const { runDailyMatches, generateFixtures, startMatchDay, finishMatches, updateAllPlayerForms } = require('./services/matchEngine');
const { startNewSeason, processSeasonDay, postMatchProcessing, getSeasonScheduleInfo, generateSwissRound, getSeasonDay, getNextLeagueMatchDay } = require('./services/seasonScheduler');

const app = express();
const server = http.createServer(app);
const SOCKET_WINDOW_MS = 60 * 1000;
const SOCKET_MAX_HANDSHAKES = 40;
const socketAttemptStore = new Map();

function registerSocketAttempt(ip) {
    const now = Date.now();
    const current = socketAttemptStore.get(ip);

    if (!current || current.expiresAt <= now) {
        socketAttemptStore.set(ip, { count: 1, expiresAt: now + SOCKET_WINDOW_MS });
        return true;
    }

    if (current.count >= SOCKET_MAX_HANDSHAKES) {
        return false;
    }

    current.count += 1;
    return true;
}

const io = new Server(server, {
    cors: { origin: process.env.CLIENT_URL || '*', credentials: true },
    allowRequest: (req, callback) => {
        const ip = getClientIp(req);
        void (async () => {
            if (await isIpBlocked(ip)) {
                callback('IP temporarily blocked due to abusive traffic.', false);
                return;
            }

            if (!registerSocketAttempt(ip)) {
                registerAbuse({
                    ip,
                    eventType: 'socket-handshake-flood',
                    userAgent: req.headers['user-agent'] || null,
                    details: {
                        path: req.url,
                        category: 'socket-handshake',
                        maxAttempts: SOCKET_MAX_HANDSHAKES,
                        windowMs: SOCKET_WINDOW_MS,
                    },
                    strikeThreshold: 2,
                    blockDurationMs: 10 * 60 * 1000,
                });
                callback('Too many socket connection attempts. Please slow down.', false);
                return;
            }

            callback(null, true);
        })().catch((error) => {
            console.error('Socket allowRequest error:', error);
            callback('Socket verification failed.', false);
        });
    }
});

server.requestTimeout = 15 * 1000;
server.headersTimeout = 16 * 1000;
server.keepAliveTimeout = 5 * 1000;

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Export io so routes can use it
app.set('io', io);

// ── Live match Socket.io broadcast ──────────────────────────────
// Broadcasts progressive events for all LIVE matches every 1 second over 10 minutes
let liveBroadcastInterval = null;
let matchWatchdogInterval = null;
const LIVE_DURATION_MS = 10 * 60 * 1000;
const LIVE_FINISH_GRACE_MS = 5000;

async function finishExpiredLiveMatches() {
    const expiredLiveMatches = await prisma.match.findMany({
        where: {
            status: 'LIVE',
            liveAt: { lte: new Date(Date.now() - LIVE_DURATION_MS - LIVE_FINISH_GRACE_MS) }
        },
        select: { id: true }
    });

    if (expiredLiveMatches.length === 0) return { finished: 0 };

    console.log(`Finishing ${expiredLiveMatches.length} expired LIVE matches...`);
    const result = await finishMatches(expiredLiveMatches.map(match => match.id));
    if (result.finished > 0) {
        io.emit('match-status-change', { type: 'finished' });
    }
    return result;
}

function startLiveBroadcast(socketIo) {
    if (liveBroadcastInterval) clearInterval(liveBroadcastInterval);
    console.log('Starting Socket.io live broadcast for all LIVE matches...');

    const TICK_INTERVAL = 1000;
    const startTime = Date.now();

    liveBroadcastInterval = setInterval(async () => {
        try {
            const liveMatches = await prisma.match.findMany({
                where: { status: 'LIVE' },
                select: {
                    id: true, liveAt: true, matchReport: true,
                    homeClub: { select: { id: true, name: true } },
                    awayClub: { select: { id: true, name: true } }
                }
            });

            if (liveMatches.length === 0) {
                clearInterval(liveBroadcastInterval);
                liveBroadcastInterval = null;
                console.log('No more live matches — broadcast stopped.');
                return;
            }

            for (const m of liveMatches) {
                if (!m.matchReport || m.matchReport === '{}') continue;
                let report;
                try { report = JSON.parse(m.matchReport); } catch { continue; }

                const elapsed = Date.now() - new Date(m.liveAt).getTime();
                const progress = Math.min(1, elapsed / LIVE_DURATION_MS);
                const totalGameSeconds = Math.min(90 * 60, Math.floor(progress * 90 * 60));
                const gameMinute = Math.floor(totalGameSeconds / 60);
                const gameSecond = totalGameSeconds % 60;
                const events = report.events || [];
                const visibleEvents = events.filter(e => e.minute <= gameMinute);
                const homeScore = visibleEvents.filter(e => e.type === 'GOAL' && e.team === 'home').length;
                const awayScore = visibleEvents.filter(e => e.type === 'GOAL' && e.team === 'away').length;

                socketIo.emit('live-match', {
                    matchId: m.id,
                    gameMinute,
                    gameSecond,
                    homeScore,
                    awayScore,
                    events: visibleEvents,
                    homeClub: m.homeClub,
                    awayClub: m.awayClub,
                    stats: report.stats,
                    activeBoosts: report.activeBoosts || {},
                    passiveBoosts: report.passiveBoosts || {},
                    finished: totalGameSeconds >= 90 * 60
                });
            }

            // Auto-stop after 11 minutes (safety margin)
            if (Date.now() - startTime > LIVE_DURATION_MS + 60000) {
                clearInterval(liveBroadcastInterval);
                liveBroadcastInterval = null;
                console.log('Live broadcast timed out — stopped.');
            }
        } catch (err) {
            console.error('Live broadcast error:', err);
        }
    }, TICK_INTERVAL);
}
app.set('startLiveBroadcast', () => startLiveBroadcast(io));

function startMatchWatchdog() {
    if (matchWatchdogInterval) clearInterval(matchWatchdogInterval);

    matchWatchdogInterval = setInterval(async () => {
        try {
            const expiredResult = await finishExpiredLiveMatches();
            if (expiredResult.finished > 0) {
                scheduleNextMatchCycle();
                return;
            }

            const dueScheduled = await prisma.match.count({
                where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } }
            });
            if (dueScheduled === 0) return;

            console.log(`Watchdog found ${dueScheduled} due scheduled matches. Starting them now...`);
            await updateAllPlayerForms();
            const result = await startMatchDay();
            if (result.started > 0) {
                io.emit('match-status-change', { type: 'started' });
                startLiveBroadcast(io);
                scheduleNextMatchCycle();
            }
        } catch (err) {
            console.error('Match watchdog error:', err);
        }
    }, 30000);
}

app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));
app.use(cors({
    origin: process.env.CLIENT_URL || '*',
    credentials: true
}));
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));
app.use('/api', enforceIpBlock);
app.use('/api', globalApiLimiter);

// Public status endpoint (used by frontend for maintenance check — must be before routes)
app.get('/api/status', (req, res) => {
    res.json({ maintenance: app.get('maintenanceMode') === true });
});

// Maintenance mode middleware — blocks non-admin API calls (except auth, status, public match watch)
app.use('/api', (req, res, next) => {
    if (!app.get('maintenanceMode')) return next();
    // Use originalUrl (always full path) to avoid Express path-stripping ambiguity
    const url = req.originalUrl;
    if (url === '/api/status' || url.startsWith('/api/auth/') || url.startsWith('/api/match/watch/')) return next();
    // Allow admins through — check JWT without failing if absent
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    if (token) {
        try {
            const jwt = require('jsonwebtoken');
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            if (decoded.isAdmin) return next();
        } catch { /* invalid token — block */ }
    }
    res.status(503).json({ error: 'maintenance' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/club', clubRoutes);
app.use('/api/training', trainingRoutes);
app.use('/api/transfer', transferRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/scoreboard', scoreboardRoutes);
app.use('/api/season', seasonRoutes);
app.use('/api/scout', scoutRoutes);
app.use('/api/favorite', favoriteRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/news', newsRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/betting', bettingRoutes);
app.use('/api/tournament', tournamentRoutes);

app.get('/api', (req, res) => {
    res.json({ message: 'Literal World Cup API' });
});

// Health check with DB test
app.get('/api/health', async (req, res) => {
    const info = { status: 'checking' };
    try {
        const prisma = require('./db');
        await prisma.$connect();
        const userCount = await prisma.user.count();
        info.status = 'ok';
        info.db = 'connected';
        info.users = userCount;
        // Check critical columns exist
        try { await prisma.$queryRawUnsafe("SELECT `emailVerified` FROM `User` LIMIT 1"); info.userCols = 'ok'; } catch (e) { info.userCols = e.message?.slice(0, 200); }
        try { await prisma.$queryRawUnsafe("SELECT `playStyle` FROM `Club` LIMIT 1"); info.clubCols = 'ok'; } catch (e) { info.clubCols = e.message?.slice(0, 200); }
        try { await prisma.$queryRawUnsafe("SELECT `morale` FROM `Player` LIMIT 1"); info.playerCols = 'ok'; } catch (e) { info.playerCols = e.message?.slice(0, 200); }
        try { await prisma.$queryRawUnsafe("SELECT `status` FROM `Match` LIMIT 1"); info.matchCols = 'ok'; } catch (e) { info.matchCols = e.message?.slice(0, 200); }
        try { await prisma.$queryRawUnsafe("SELECT 1 FROM `News` LIMIT 1"); info.newsTable = 'ok'; } catch (e) { info.newsTable = e.message?.slice(0, 200); }
        try { await prisma.$queryRawUnsafe("SELECT 1 FROM `FavoriteClub` LIMIT 1"); info.favTable = 'ok'; } catch (e) { info.favTable = e.message?.slice(0, 200); }
    } catch (err) {
        info.status = 'error';
        info.db = 'failed';
        info.error = err.message;
    }
    res.json(info);
});

// POST test (no DB)
app.post('/api/test-post', (req, res) => {
    res.json({ received: req.body, timestamp: Date.now() });
});

// ── Season-aware match scheduler ────────────────────────────────
// Manages the 4-week season cycle:
// Weeks 1-3 Mon-Fri: League matches | Sat-Sun: Weekend Cups
// Week 4: Major tournament

let matchCycleTimeout = null;

async function scheduleNextMatchCycle() {
    try {
        // Ensure there's an active season
        let season = await prisma.season.findFirst({ where: { active: true } });
        if (!season) {
            console.log('No active season. Starting new season...');
            season = await startNewSeason();
        }

        // Process today's season events (start cups, Major, etc.)
        const dayResult = await processSeasonDay(season);
        if (dayResult === 'SEASON_END') {
            console.log('Season ended. Starting new season...');
            season = await startNewSeason();
            // Immediately generate day 1 for the new season (don't wait for next poll)
            try { await processSeasonDay(season); } catch (e) { console.error('New season day-1 error:', e); }
        }

        // Proactively generate tomorrow's league round so we can set the timer now
        // instead of waiting in a polling loop until UTC midnight
        const todayDay = getSeasonDay(season);
        const nextLeagueDay = getNextLeagueMatchDay(new Date(season.startedAt), todayDay);
        if (nextLeagueDay) {
            try { await generateSwissRound(season, nextLeagueDay); } catch (e) { /* non-fatal, will retry next cycle */ }
        }

        // Finish any stale LIVE matches (server restart recovery)
        const liveCount = await prisma.match.count({ where: { status: 'LIVE' } });
        if (liveCount > 0) {
            const oldestLive = await prisma.match.findFirst({
                where: { status: 'LIVE' }, orderBy: { liveAt: 'asc' }, select: { liveAt: true }
            });
            if (oldestLive && Date.now() - new Date(oldestLive.liveAt).getTime() > 11 * 60 * 1000) {
                console.log('Finishing stale LIVE matches from previous run...');
                try {
                    await finishExpiredLiveMatches();
                } catch (err) {
                    console.error('Error finishing stale matches:', err);
                }
            } else {
                // Still live, wait for them to finish
                const remaining = 11 * 60 * 1000 - (Date.now() - new Date(oldestLive.liveAt).getTime());
                console.log(`LIVE matches in progress, finishing in ${Math.ceil(remaining / 1000)}s...`);
                if (matchCycleTimeout) clearTimeout(matchCycleTimeout);
                matchCycleTimeout = setTimeout(async () => {
                    try {
                        await finishExpiredLiveMatches();
                    } catch (err) {
                        console.error('Error finishing live matches:', err);
                    }
                    scheduleNextMatchCycle();
                }, Math.max(1000, remaining + 5000));
                return;
            }
        }

        // Find next scheduled match
        const nextMatch = await prisma.match.findFirst({
            where: { status: 'SCHEDULED' },
            orderBy: { scheduledAt: 'asc' },
            select: { scheduledAt: true }
        });

        if (!nextMatch) {
            console.log('No scheduled matches. Checking again in 5 minutes...');
            if (matchCycleTimeout) clearTimeout(matchCycleTimeout);
            matchCycleTimeout = setTimeout(scheduleNextMatchCycle, 5 * 60 * 1000);
            return;
        }

        const msUntilStart = Math.max(0, new Date(nextMatch.scheduledAt).getTime() - Date.now());
        const hoursUntil = (msUntilStart / 3600000).toFixed(1);
        console.log(`Next match in ${hoursUntil}h (${new Date(nextMatch.scheduledAt).toISOString()})`);

        if (matchCycleTimeout) clearTimeout(matchCycleTimeout);
        matchCycleTimeout = setTimeout(async () => {
            console.log('Starting match day...');
            try {
                // Update forms before matches
                await updateAllPlayerForms();

                const result = await startMatchDay();
                if (result.started > 0) {
                    io.emit('match-status-change', { type: 'started' });
                    startLiveBroadcast(io);
                    setTimeout(async () => {
                        console.log('Finishing matches...');
                        try {
                            const expiredResult = await finishExpiredLiveMatches();
                            if (expiredResult.finished === 0) await finishMatches();
                            io.emit('match-status-change', { type: 'finished' });
                        } catch (err) {
                            console.error('Match finish error:', err);
                        }
                        try {
                            await postMatchProcessing();
                        } catch (err) {
                            console.error('Post-match processing error:', err);
                        }
                        scheduleNextMatchCycle();
                    }, 10 * 60 * 1000 + 5000);
                } else {
                    // startMatchDay returned 0 — brief delay then retry
                    setTimeout(scheduleNextMatchCycle, 1000);
                }
            } catch (err) {
                console.error('Match day start error:', err);
                setTimeout(scheduleNextMatchCycle, 60000);
            }
        }, msUntilStart);
    } catch (err) {
        console.error('Schedule cycle error:', err);
        matchCycleTimeout = setTimeout(scheduleNextMatchCycle, 60 * 60 * 1000);
    }
}

// Expose for admin routes to re-trigger after manual actions
app.set('scheduleNextMatchCycle', scheduleNextMatchCycle);

// Manual trigger for testing (legacy - use /api/admin routes instead)
app.post('/api/admin/run-matches', async (req, res) => {
    try {
        const matches = await runDailyMatches();
        res.json({ message: `${matches.length} matches simulated.`, matches });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to run matches.' });
    }
});

app.post('/api/admin/generate-fixtures', async (req, res) => {
    try {
        const fixtures = await generateFixtures();
        res.json({ message: `${fixtures.length} fixtures generated.`, fixtures });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to generate fixtures.' });
    }
});

const PORT = process.env.PORT || 5000;

// Serve frontend build in production
const clientBuildPath = path.join(__dirname, '../../client/dist');
app.use(express.static(clientBuildPath));
app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientBuildPath, 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
});

// Apply any missing DB schema changes using raw SQL (safe on restricted hosts where schema-engine binary is blocked)
// This is the ONLY mechanism that updates the DB schema on Hostinger — prisma db push is never called.
async function syncSchema() {
    const prisma = require('./db');
    const run = async (sql) => {
        try { await prisma.$executeRawUnsafe(sql); } catch (e) {
            // Ignore ALL "already exists" type errors; warn on others
            const msg = (e?.message || '') + (e?.meta?.message || '');
            if (msg.includes('1060') || msg.includes('1050') || msg.includes('1061') || msg.includes('already exists') || msg.includes('Duplicate')) return;
            console.warn('syncSchema:', msg.slice(0, 200));
        }
    };

    // ── User columns ──
    await run("ALTER TABLE `User` ADD COLUMN `isAdmin` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `User` ADD COLUMN `lastLoginAt` datetime(3) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `resetToken` varchar(191) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `resetExpires` datetime(3) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `emailVerified` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `User` ADD COLUMN `verifyToken` varchar(191) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `verifyExpires` datetime(3) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `referralCode` varchar(191) NULL");
    await run("ALTER TABLE `User` ADD COLUMN `referredById` varchar(191) NULL");

    // ── Club columns ──
    await run("ALTER TABLE `Club` ADD COLUMN `lastDailyRewardAt` datetime(3) NULL");
    await run("ALTER TABLE `Club` ADD COLUMN `dailyRewardStreak` int NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `lastRewardSeasonId` varchar(191) NULL");
    await run("CREATE UNIQUE INDEX `User_resetToken_key` ON `User`(`resetToken`)");
    await run("CREATE UNIQUE INDEX `User_verifyToken_key` ON `User`(`verifyToken`)");
    await run("CREATE UNIQUE INDEX `User_referralCode_key` ON `User`(`referralCode`)");

    // ── Club columns ──
    await run("ALTER TABLE `Club` ADD COLUMN `goalsFor` int NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `goalsAg` int NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `formation` varchar(191) NOT NULL DEFAULT '4-4-2'");
    await run("ALTER TABLE `Club` ADD COLUMN `playStyle` varchar(191) NOT NULL DEFAULT 'balanced'");
    await run("ALTER TABLE `Club` ADD COLUMN `pressing` varchar(191) NOT NULL DEFAULT 'medium'");
    await run("ALTER TABLE `Club` ADD COLUMN `tackling` varchar(191) NOT NULL DEFAULT 'normal'");
    await run("ALTER TABLE `Club` ADD COLUMN `offsideTrap` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `captainId` varchar(191) NULL");
    await run("ALTER TABLE `Club` ADD COLUMN `penaltyTakerId` varchar(191) NULL");
    await run("ALTER TABLE `Club` ADD COLUMN `freeKickTakerId` varchar(191) NULL");
    await run("ALTER TABLE `Club` ADD COLUMN `shootOnSight` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `attackStyle` varchar(191) NOT NULL DEFAULT 'direct'");
    await run("ALTER TABLE `Club` ADD COLUMN `defensiveLine` varchar(191) NOT NULL DEFAULT 'medium'");
    await run("ALTER TABLE `Club` ADD COLUMN `attackZone` varchar(191) NOT NULL DEFAULT 'balanced'");
    await run("ALTER TABLE `Club` ADD COLUMN `lineupJson` text NULL");
    await run("ALTER TABLE `Club` ADD COLUMN `isBot` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Club` ADD COLUMN `lastNameChangeAt` datetime(3) NULL");
    // Make userId optional + unique (for bot clubs)
    await run("ALTER TABLE `Club` MODIFY COLUMN `userId` varchar(191) NULL");
    await run("CREATE UNIQUE INDEX `Club_userId_key` ON `Club`(`userId`)");

    // ── Player columns ──
    await run("ALTER TABLE `Player` ADD COLUMN `morale` int NOT NULL DEFAULT 50");
    await run("ALTER TABLE `Player` ADD COLUMN `form` int NOT NULL DEFAULT 50");
    await run("ALTER TABLE `Player` ADD COLUMN `yellowCards` int NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Player` ADD COLUMN `suspendedMatches` int NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Player` ADD COLUMN `injuredMatches` int NOT NULL DEFAULT 0");

    // ── Match columns ──
    await run("ALTER TABLE `Match` ADD COLUMN `status` varchar(191) NOT NULL DEFAULT 'PLAYED'");
    await run("ALTER TABLE `Match` ADD COLUMN `scheduledAt` datetime(3) NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `liveAt` datetime(3) NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `refereeJson` text NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `statsProcessed` tinyint(1) NOT NULL DEFAULT 0");
    // Mark all existing PLAYED matches as already processed (avoid re-counting on first run)
    await run("UPDATE `Match` SET `statsProcessed` = 1 WHERE `status` = 'PLAYED'");

    // ── Tables ──
    await run(`CREATE TABLE IF NOT EXISTS \`TransferListing\` (
        \`id\` varchar(191) NOT NULL,
        \`playerId\` varchar(191) NOT NULL,
        \`sellerClubId\` varchar(191) NOT NULL,
        \`askingPrice\` int NOT NULL,
        \`listedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`status\` varchar(191) NOT NULL DEFAULT 'ACTIVE',
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`TransferListing_playerId_fkey\` FOREIGN KEY (\`playerId\`) REFERENCES \`Player\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`ScoutOffer\` (
        \`id\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`payloadJson\` text NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`expiresAt\` datetime(3) NOT NULL,
        \`usedAt\` datetime(3) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`ScoutOffer_clubId_expiresAt_idx\` (\`clubId\`, \`expiresAt\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`Season\` (
        \`id\` varchar(191) NOT NULL,
        \`number\` int NOT NULL,
        \`startedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`endedAt\` datetime(3) NULL,
        \`active\` tinyint(1) NOT NULL DEFAULT 1,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`Season_number_key\` (\`number\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`SeasonRecord\` (
        \`id\` varchar(191) NOT NULL,
        \`seasonId\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`clubName\` varchar(191) NOT NULL,
        \`points\` int NOT NULL DEFAULT 0,
        \`wins\` int NOT NULL DEFAULT 0,
        \`draws\` int NOT NULL DEFAULT 0,
        \`losses\` int NOT NULL DEFAULT 0,
        \`goalsFor\` int NOT NULL DEFAULT 0,
        \`goalsAg\` int NOT NULL DEFAULT 0,
        \`rank\` int NOT NULL DEFAULT 0,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`SeasonRecord_seasonId_clubId_key\` (\`seasonId\`, \`clubId\`),
        CONSTRAINT \`SeasonRecord_seasonId_fkey\` FOREIGN KEY (\`seasonId\`) REFERENCES \`Season\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`FavoriteClub\` (
        \`id\` varchar(191) NOT NULL,
        \`userId\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`FavoriteClub_userId_clubId_key\` (\`userId\`, \`clubId\`),
        CONSTRAINT \`FavoriteClub_userId_fkey\` FOREIGN KEY (\`userId\`) REFERENCES \`User\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`FavoriteClub_clubId_fkey\` FOREIGN KEY (\`clubId\`) REFERENCES \`Club\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`News\` (
        \`id\` varchar(191) NOT NULL,
        \`type\` varchar(191) NOT NULL DEFAULT 'SYSTEM',
        \`title\` varchar(191) NOT NULL,
        \`body\` text NOT NULL,
        \`targetUserId\` varchar(191) NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`NewsRead\` (
        \`id\` varchar(191) NOT NULL,
        \`newsId\` varchar(191) NOT NULL,
        \`userId\` varchar(191) NOT NULL,
        \`readAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`NewsRead_newsId_userId_key\` (\`newsId\`, \`userId\`),
        CONSTRAINT \`NewsRead_newsId_fkey\` FOREIGN KEY (\`newsId\`) REFERENCES \`News\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`ClubNameHistory\` (
        \`id\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`oldName\` varchar(191) NOT NULL,
        \`changedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`ClubNameHistory_clubId_idx\` (\`clubId\`),
        CONSTRAINT \`ClubNameHistory_clubId_fkey\` FOREIGN KEY (\`clubId\`) REFERENCES \`Club\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`MatchPrediction\` (
        \`id\` varchar(191) NOT NULL,
        \`userId\` varchar(191) NOT NULL,
        \`matchId\` varchar(191) NOT NULL,
        \`predHome\` int NOT NULL,
        \`predAway\` int NOT NULL,
        \`points\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`MatchPrediction_userId_matchId_key\` (\`userId\`, \`matchId\`),
        CONSTRAINT \`MatchPrediction_matchId_fkey\` FOREIGN KEY (\`matchId\`) REFERENCES \`Match\` (\`id\`) ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`ClubStaff\` (
        \`id\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`agentTier\` int NOT NULL DEFAULT 0,
        \`formCoachTier\` int NOT NULL DEFAULT 0,
        \`psychologistTier\` int NOT NULL DEFAULT 0,
        \`assistantManagerTier\` int NOT NULL DEFAULT 0,
        \`fitnessCoachTier\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`ClubStaff_clubId_key\` (\`clubId\`),
        CONSTRAINT \`ClubStaff_clubId_fkey\` FOREIGN KEY (\`clubId\`) REFERENCES \`Club\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `lockedUntil` datetime(3) NULL");
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `agentExpiresAt` datetime(3) NULL");
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `formCoachExpiresAt` datetime(3) NULL");
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `psychologistExpiresAt` datetime(3) NULL");
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `assistantManagerExpiresAt` datetime(3) NULL");
    await run("ALTER TABLE `ClubStaff` ADD COLUMN `fitnessCoachExpiresAt` datetime(3) NULL");

    await run(`CREATE TABLE IF NOT EXISTS \`TacticalSupport\` (
        \`id\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`matchId\` varchar(191) NOT NULL,
        \`tips\` text NOT NULL,
        \`purchasedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`matchEndsAt\` datetime(3) NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`TacticalSupport_clubId_matchId_key\` (\`clubId\`, \`matchId\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`AdminAuditLog\` (
        \`id\` varchar(191) NOT NULL,
        \`adminUserId\` varchar(191) NOT NULL,
        \`action\` varchar(191) NOT NULL,
        \`targetType\` varchar(191) NULL,
        \`targetId\` varchar(191) NULL,
        \`detailsJson\` text NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`AdminAuditLog_adminUserId_createdAt_idx\` (\`adminUserId\`, \`createdAt\`),
        KEY \`AdminAuditLog_action_createdAt_idx\` (\`action\`, \`createdAt\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`SecurityEventLog\` (
        \`id\` varchar(191) NOT NULL,
        \`eventType\` varchar(191) NOT NULL,
        \`identifier\` varchar(191) NULL,
        \`ip\` varchar(191) NULL,
        \`userAgent\` text NULL,
        \`detailsJson\` text NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`SecurityEventLog_eventType_createdAt_idx\` (\`eventType\`, \`createdAt\`),
        KEY \`SecurityEventLog_identifier_createdAt_idx\` (\`identifier\`, \`createdAt\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`IpBlock\` (
        \`id\` varchar(191) NOT NULL,
        \`ip\` varchar(191) NOT NULL,
        \`reason\` varchar(191) NULL,
        \`detailsJson\` text NULL,
        \`blockedUntil\` datetime(3) NOT NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`IpBlock_ip_key\` (\`ip\`),
        KEY \`IpBlock_blockedUntil_idx\` (\`blockedUntil\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`Bet\` (
        \`id\` varchar(191) NOT NULL,
        \`userId\` varchar(191) NOT NULL,
        \`stake\` int NOT NULL,
        \`totalOdds\` double NOT NULL,
        \`potentialWin\` int NOT NULL,
        \`status\` varchar(191) NOT NULL DEFAULT 'PENDING',
        \`settledAt\` datetime(3) NULL,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`Bet_userId_fkey\` FOREIGN KEY (\`userId\`) REFERENCES \`User\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await run(`CREATE TABLE IF NOT EXISTS \`BetSelection\` (
        \`id\` varchar(191) NOT NULL,
        \`betId\` varchar(191) NOT NULL,
        \`matchId\` varchar(191) NOT NULL,
        \`homeClubName\` varchar(191) NOT NULL,
        \`awayClubName\` varchar(191) NOT NULL,
        \`prediction\` varchar(191) NOT NULL,
        \`odds\` double NOT NULL,
        \`result\` varchar(191) NULL,
        \`won\` tinyint(1) NULL,
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`BetSelection_betId_fkey\` FOREIGN KEY (\`betId\`) REFERENCES \`Bet\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`BetSelection_matchId_fkey\` FOREIGN KEY (\`matchId\`) REFERENCES \`Match\` (\`id\`) ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // ── Match columns for tournament system ──
    await run("ALTER TABLE `Match` ADD COLUMN `leagueId` varchar(191) NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `tournamentId` varchar(191) NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `stage` varchar(191) NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `matchDay` int NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `extraTime` tinyint(1) NOT NULL DEFAULT 0");
    await run("ALTER TABLE `Match` ADD COLUMN `penaltyHome` int NULL");
    await run("ALTER TABLE `Match` ADD COLUMN `penaltyAway` int NULL");

    // ── Season columns for champion ──
    await run("ALTER TABLE `Season` ADD COLUMN `championClubId` varchar(191) NULL");
    await run("ALTER TABLE `Season` ADD COLUMN `championClubName` varchar(191) NULL");

    // ── SeasonRecord columns ──
    await run("ALTER TABLE `SeasonRecord` ADD COLUMN `leagueName` varchar(191) NULL");

    // ── League table ──
    await run(`CREATE TABLE IF NOT EXISTS \`League\` (
        \`id\` varchar(191) NOT NULL,
        \`seasonId\` varchar(191) NOT NULL,
        \`name\` varchar(191) NOT NULL,
        \`tier\` int NOT NULL DEFAULT 1,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`League_seasonId_fkey\` FOREIGN KEY (\`seasonId\`) REFERENCES \`Season\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // ── LeagueClub table ──
    await run(`CREATE TABLE IF NOT EXISTS \`LeagueClub\` (
        \`id\` varchar(191) NOT NULL,
        \`leagueId\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`points\` int NOT NULL DEFAULT 0,
        \`wins\` int NOT NULL DEFAULT 0,
        \`draws\` int NOT NULL DEFAULT 0,
        \`losses\` int NOT NULL DEFAULT 0,
        \`goalsFor\` int NOT NULL DEFAULT 0,
        \`goalsAg\` int NOT NULL DEFAULT 0,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`LeagueClub_leagueId_clubId_key\` (\`leagueId\`, \`clubId\`),
        CONSTRAINT \`LeagueClub_leagueId_fkey\` FOREIGN KEY (\`leagueId\`) REFERENCES \`League\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`LeagueClub_clubId_fkey\` FOREIGN KEY (\`clubId\`) REFERENCES \`Club\` (\`id\`) ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // ── Tournament table ──
    await run(`CREATE TABLE IF NOT EXISTS \`Tournament\` (
        \`id\` varchar(191) NOT NULL,
        \`seasonId\` varchar(191) NOT NULL,
        \`name\` varchar(191) NOT NULL,
        \`type\` varchar(191) NOT NULL,
        \`week\` int NOT NULL DEFAULT 1,
        \`status\` varchar(191) NOT NULL DEFAULT 'UPCOMING',
        \`winnerId\` varchar(191) NULL,
        \`winnerName\` varchar(191) NULL,
        \`prizePool\` int NOT NULL DEFAULT 0,
        \`createdAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`Tournament_seasonId_fkey\` FOREIGN KEY (\`seasonId\`) REFERENCES \`Season\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // ── TournamentParticipant table ──
    await run(`CREATE TABLE IF NOT EXISTS \`TournamentParticipant\` (
        \`id\` varchar(191) NOT NULL,
        \`tournamentId\` varchar(191) NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`clubName\` varchar(191) NOT NULL,
        \`groupLetter\` varchar(10) NULL,
        \`groupPoints\` int NOT NULL DEFAULT 0,
        \`groupWins\` int NOT NULL DEFAULT 0,
        \`groupDraws\` int NOT NULL DEFAULT 0,
        \`groupLosses\` int NOT NULL DEFAULT 0,
        \`groupGF\` int NOT NULL DEFAULT 0,
        \`groupGA\` int NOT NULL DEFAULT 0,
        \`eliminated\` tinyint(1) NOT NULL DEFAULT 0,
        \`finalRank\` int NULL,
        \`seed\` int NOT NULL DEFAULT 0,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`TournamentParticipant_tournamentId_clubId_key\` (\`tournamentId\`, \`clubId\`),
        CONSTRAINT \`TournamentParticipant_tournamentId_fkey\` FOREIGN KEY (\`tournamentId\`) REFERENCES \`Tournament\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`TournamentParticipant_clubId_fkey\` FOREIGN KEY (\`clubId\`) REFERENCES \`Club\` (\`id\`) ON UPDATE CASCADE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    // ── HallOfFame table ──
    await run(`CREATE TABLE IF NOT EXISTS \`HallOfFame\` (
        \`id\` varchar(191) NOT NULL,
        \`seasonId\` varchar(191) NOT NULL,
        \`seasonNumber\` int NOT NULL,
        \`clubId\` varchar(191) NOT NULL,
        \`clubName\` varchar(191) NOT NULL,
        \`tournamentType\` varchar(191) NOT NULL,
        \`tournamentName\` varchar(191) NOT NULL,
        \`reward\` int NOT NULL DEFAULT 0,
        \`achievedAt\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    console.log('Schema sync complete');
}

// Start server: sync schema FIRST, then listen
(async () => {
    // Sync missing DB schema before accepting any connections
    try { await syncSchema(); } catch (e) { console.error('Schema sync error:', e.message); }

    server.listen(PORT, async () => {
        console.log(`Server running on port ${PORT}`);
        // Start dynamic match scheduling cycle
        try {
            await scheduleNextMatchCycle();
            startMatchWatchdog();
        } catch (error) {
            console.error('Startup match cycle error:', error);
        }
    });
})();
