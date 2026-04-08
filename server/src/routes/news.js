const express = require('express');
const router = express.Router();
const prisma = require('../db');
const authenticate = require('../middleware/authMiddleware');
const adminOnly = require('../middleware/adminMiddleware');
const { logAdminAction } = require('../services/adminAuditLog');

// GET /api/news - List news for current user (global + targeted to them)
router.get('/', authenticate, async (req, res) => {
    try {
        const news = await prisma.news.findMany({
            where: {
                OR: [
                    { targetUserId: null },
                    { targetUserId: req.user.userId }
                ]
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: {
                reads: {
                    where: { userId: req.user.userId },
                    select: { id: true }
                }
            }
        });

        const items = news.map(n => ({
            id: n.id,
            type: n.type,
            title: n.title,
            body: n.body,
            targetUserId: n.targetUserId,
            createdAt: n.createdAt,
            read: n.reads.length > 0
        }));

        res.json(items);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch news.' });
    }
});

// GET /api/news/unread-count - Count of unread news
router.get('/unread-count', authenticate, async (req, res) => {
    try {
        const total = await prisma.news.count({
            where: {
                OR: [
                    { targetUserId: null },
                    { targetUserId: req.user.userId }
                ]
            }
        });
        const readCount = await prisma.newsRead.count({
            where: {
                userId: req.user.userId,
                news: {
                    OR: [
                        { targetUserId: null },
                        { targetUserId: req.user.userId }
                    ]
                }
            }
        });
        res.json({ unread: total - readCount });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch unread count.', detail: error.message?.slice(0, 300) });
    }
});

// POST /api/news/mark-read - Mark news as read
router.post('/mark-read', authenticate, async (req, res) => {
    try {
        const { newsIds } = req.body;
        if (!newsIds || !Array.isArray(newsIds) || newsIds.length === 0) {
            return res.status(400).json({ error: 'newsIds array required.' });
        }

        // Verify these news items are visible to the user
        const validNews = await prisma.news.findMany({
            where: {
                id: { in: newsIds },
                OR: [
                    { targetUserId: null },
                    { targetUserId: req.user.userId }
                ]
            },
            select: { id: true }
        });

        const creates = validNews.map(n => ({
            newsId: n.id,
            userId: req.user.userId
        }));

        if (creates.length > 0) {
            await prisma.$transaction(
                creates.map(c =>
                    prisma.newsRead.upsert({
                        where: { newsId_userId: { newsId: c.newsId, userId: c.userId } },
                        create: c,
                        update: {}
                    })
                )
            );
        }

        res.json({ marked: creates.length });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to mark as read.' });
    }
});

// POST /api/news/admin/send - Admin sends news (global or targeted)
router.post('/admin/send', authenticate, adminOnly, async (req, res) => {
    try {
        const { title, body, targetUserId } = req.body;
        if (!title || !body) {
            return res.status(400).json({ error: 'Title and body required.' });
        }

        const news = await prisma.news.create({
            data: {
                type: 'ADMIN',
                title,
                body,
                targetUserId: targetUserId || null
            }
        });

        await logAdminAction({
            adminUserId: req.user.userId,
            action: 'send-news',
            targetType: 'news',
            targetId: news.id,
            details: {
                targetUserId: targetUserId || null,
                titleLength: title.length,
                bodyLength: body.length,
            }
        });

        res.json({ message: 'News sent.', news });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to send news.' });
    }
});

module.exports = router;
