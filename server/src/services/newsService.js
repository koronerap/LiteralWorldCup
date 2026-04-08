const prisma = require('../db');

async function createNews({ type, title, body, targetUserId }) {
    return prisma.news.create({
        data: { type, title, body, targetUserId: targetUserId || null }
    });
}

// Notify a user that their fixture is set
async function notifyFixture(match) {
    const home = await prisma.club.findUnique({ where: { id: match.homeClubId }, select: { name: true, userId: true } });
    const away = await prisma.club.findUnique({ where: { id: match.awayClubId }, select: { name: true, userId: true } });
    if (!home || !away) return;

    const time = match.scheduledAt ? new Date(match.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '20:00';
    const date = match.scheduledAt ? new Date(match.scheduledAt).toLocaleDateString() : 'today';

    // Notify home team owner (if real)
    if (home.userId) {
        await createNews({
            type: 'FIXTURE',
            title: '📅 New Match Scheduled',
            body: `Your team ${home.name} will play against ${away.name} on ${date} at ${time}.`,
            targetUserId: home.userId
        });
    }

    // Notify away team owner (if real)
    if (away.userId) {
        await createNews({
            type: 'FIXTURE',
            title: '📅 New Match Scheduled',
            body: `Your team ${away.name} will play against ${home.name} on ${date} at ${time}.`,
            targetUserId: away.userId
        });
    }
}

// Notify users about match results
async function notifyMatchResult(match, report) {
    const home = await prisma.club.findUnique({ where: { id: match.homeClubId }, select: { name: true, userId: true } });
    const away = await prisma.club.findUnique({ where: { id: match.awayClubId }, select: { name: true, userId: true } });
    if (!home || !away) return;

    const score = `${match.homeScore} - ${match.awayScore}`;
    let homeResult, awayResult;
    if (match.homeScore > match.awayScore) {
        homeResult = '🏆 Victory!';
        awayResult = '😞 Defeat';
    } else if (match.homeScore < match.awayScore) {
        homeResult = '😞 Defeat';
        awayResult = '🏆 Victory!';
    } else {
        homeResult = '🤝 Draw';
        awayResult = '🤝 Draw';
    }

    if (home.userId) {
        await createNews({
            type: 'RESULT',
            title: homeResult,
            body: `${home.name} ${score} ${away.name}`,
            targetUserId: home.userId
        });
    }

    if (away.userId) {
        await createNews({
            type: 'RESULT',
            title: awayResult,
            body: `${home.name} ${score} ${away.name}`,
            targetUserId: away.userId
        });
    }
}

module.exports = { createNews, notifyFixture, notifyMatchResult };
