const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../db');
const { generateSquad } = require('../services/playerGenerator');
const { assignMatchForClub } = require('../services/matchEngine');
const { addClubToLeague } = require('../services/seasonScheduler');
const { sendResetEmail, sendVerificationEmail } = require('../services/mailer');
const authenticate = require('../middleware/authMiddleware');
const { loginLimiter, registerLimiter, verificationLimiter, passwordResetLimiter } = require('../middleware/rateLimit');
const { logSecurityEvent } = require('../services/securityEventLog');

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required.');
}

// Generate a short unique referral code
function generateReferralCode() {
    return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function buildSecurityEvent(req, identifier, details = null) {
    return {
        identifier,
        ip: req.ip,
        userAgent: req.get('user-agent') || null,
        details,
    };
}

// POST /api/auth/register
router.post('/register', registerLimiter, async (req, res) => {
    try {
        const { email, password, clubName, referralCode } = req.body;

        if (!email || !password || !clubName) {
            return res.status(400).json({ error: 'Please provide email, password, and club name.' });
        }

        // Check existing user
        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) return res.status(400).json({ error: 'Email already in use.' });

        // Check existing club name
        const existingClub = await prisma.club.findUnique({ where: { name: clubName } });
        if (existingClub) return res.status(400).json({ error: 'Club name is already taken.' });

        // Validate referral code if provided
        let referrer = null;
        if (referralCode) {
            referrer = await prisma.user.findUnique({ where: { referralCode }, include: { club: true } });
            // Silently ignore invalid codes — don't block registration
        }

        // Hash Password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Generate unique referral code for new user
        let newReferralCode;
        for (let i = 0; i < 10; i++) {
            newReferralCode = generateReferralCode();
            const exists = await prisma.user.findUnique({ where: { referralCode: newReferralCode } });
            if (!exists) break;
        }

        // Generate email verification token
        const verifyToken = crypto.randomBytes(32).toString('hex');
        const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        // Create User AND Club simultaneously inside a transaction
        const newUser = await prisma.user.create({
            data: {
                email,
                password: hashedPassword,
                verifyToken,
                verifyExpires,
                referralCode: newReferralCode,
                referredById: referrer?.id || null,
                club: {
                    create: {
                        name: clubName
                    }
                }
            },
            include: {
                club: true
            }
        });

        res.status(201).json({
            message: 'Registration successful! Check your email to verify your account.',
            user: {
                id: newUser.id,
                email: newUser.email,
                clubId: newUser.club.id,
                clubName: newUser.club.name
            }
        });

        // Send verification email (non-blocking)
        sendVerificationEmail(email, verifyToken).catch(err => console.error('Verification email error:', err));

        // Generate 16 random players for the new club (non-blocking)
        generateSquad(newUser.club.id)
            .then(async () => {
                await addClubToLeague(newUser.club.id);
                await assignMatchForClub(newUser.club.id);
            })
            .catch(err => console.error('Squad/match assignment failed:', err));

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Registration failed.' });
    }
});

// GET /api/auth/verify-email?token=xxx
router.get('/verify-email', verificationLimiter, async (req, res) => {
    try {
        const { token } = req.query;
        if (!token) {
            await logSecurityEvent({ eventType: 'verify-email-missing-token', ...buildSecurityEvent(req, null) });
            return res.status(400).json({ error: 'Token required.' });
        }

        const user = await prisma.user.findUnique({ where: { verifyToken: token } });
        if (!user || !user.verifyExpires || user.verifyExpires < new Date()) {
            await logSecurityEvent({ eventType: 'verify-email-invalid-token', ...buildSecurityEvent(req, token) });
            return res.status(400).json({ error: 'Invalid or expired verification token.' });
        }

        await prisma.user.update({
            where: { id: user.id },
            data: { emailVerified: true, verifyToken: null, verifyExpires: null }
        });

        // Referral bonus: give both clubs $500K now that email is verified
        if (user.referredById) {
            const referrer = await prisma.user.findUnique({
                where: { id: user.referredById },
                include: { club: true }
            });
            const newClub = await prisma.club.findUnique({ where: { userId: user.id } });
            if (referrer?.club && newClub) {
                await prisma.$transaction([
                    prisma.club.update({ where: { id: newClub.id }, data: { balance: { increment: 500000 } } }),
                    prisma.club.update({ where: { id: referrer.club.id }, data: { balance: { increment: 500000 } } }),
                ]);
                console.log(`Referral bonus applied on verify: ${referrer.email} invited ${user.email}`);
            }
        }

        res.json({ message: 'Email verified successfully! You can now log in.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Verification failed.' });
    }
});

// POST /api/auth/resend-verification (no auth required — user has no token yet)
router.post('/resend-verification', verificationLimiter, async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            await logSecurityEvent({ eventType: 'resend-verification-missing-email', ...buildSecurityEvent(req, null) });
            return res.status(400).json({ error: 'Email required.' });
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            await logSecurityEvent({ eventType: 'resend-verification-user-not-found', ...buildSecurityEvent(req, email) });
            return res.status(404).json({ error: 'User not found.' });
        }
        if (user.emailVerified) {
            await logSecurityEvent({ eventType: 'resend-verification-already-verified', ...buildSecurityEvent(req, email, { userId: user.id }) });
            return res.status(400).json({ error: 'Email is already verified.' });
        }

        const verifyToken = crypto.randomBytes(32).toString('hex');
        const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

        await prisma.user.update({
            where: { id: user.id },
            data: { verifyToken, verifyExpires }
        });

        await sendVerificationEmail(user.email, verifyToken);
        res.json({ message: 'Verification email sent.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to resend verification email.' });
    }
});

// POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;

        // Find user
        const user = await prisma.user.findUnique({
            where: { email },
            include: { club: true }
        });

        if (!user) {
            await logSecurityEvent({ eventType: 'login-user-not-found', ...buildSecurityEvent(req, email) });
            return res.status(400).json({ error: 'Invalid credentials.' });
        }

        // Check pass
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            await logSecurityEvent({ eventType: 'login-invalid-password', ...buildSecurityEvent(req, email, { userId: user.id }) });
            return res.status(400).json({ error: 'Invalid credentials.' });
        }

        // Require email verification
        if (!user.emailVerified) {
            await logSecurityEvent({ eventType: 'login-email-not-verified', ...buildSecurityEvent(req, email, { userId: user.id }) });
            return res.status(403).json({ error: 'EMAIL_NOT_VERIFIED', email: user.email });
        }

        // Record login time
        prisma.$executeRawUnsafe(
            'UPDATE `User` SET lastLoginAt = NOW() WHERE id = ?', user.id
        ).catch(() => { });

        // Generate Token
        const payload = {
            userId: user.id,
            clubId: user.club ? user.club.id : null,
            isAdmin: user.isAdmin
        };

        const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                email: user.email,
                clubId: user.club ? user.club.id : null,
                clubName: user.club ? user.club.name : null,
                isAdmin: user.isAdmin
            }
        });

        // Ensure the player has a match scheduled and is in the league (in background)
        if (user.club) {
            addClubToLeague(user.club.id).catch(err => console.error('League add error:', err));
            assignMatchForClub(user.club.id).catch(err => console.error('Login match assignment:', err));
        }

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Login failed.' });
    }
});

// POST /api/auth/change-password - Change password (authenticated)
router.post('/change-password', authenticate, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required.' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters.' });
        }

        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) return res.status(400).json({ error: 'Current password is incorrect.' });

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({ where: { id: req.user.userId }, data: { password: hashedPassword } });

        res.json({ message: 'Password changed successfully.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to change password.' });
    }
});

// POST /api/auth/forgot-password - Send reset email
router.post('/forgot-password', passwordResetLimiter, async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            await logSecurityEvent({ eventType: 'forgot-password-missing-email', ...buildSecurityEvent(req, null) });
            return res.status(400).json({ error: 'Email is required.' });
        }

        const user = await prisma.user.findUnique({ where: { email } });
        // Always return success to prevent email enumeration
        if (!user) {
            await logSecurityEvent({ eventType: 'forgot-password-user-not-found', ...buildSecurityEvent(req, email) });
            return res.json({ message: 'If that email exists, a reset link has been sent.' });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        await prisma.user.update({
            where: { id: user.id },
            data: { resetToken, resetExpires }
        });

        await sendResetEmail(email, resetToken);

        res.json({ message: 'If that email exists, a reset link has been sent.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to send reset email.' });
    }
});

// POST /api/auth/reset-password - Reset password with token
router.post('/reset-password', passwordResetLimiter, async (req, res) => {
    try {
        const { token, newPassword } = req.body;
        if (!token || !newPassword) {
            await logSecurityEvent({ eventType: 'reset-password-missing-fields', ...buildSecurityEvent(req, token || null) });
            return res.status(400).json({ error: 'Token and new password are required.' });
        }
        if (newPassword.length < 6) {
            await logSecurityEvent({ eventType: 'reset-password-weak-password', ...buildSecurityEvent(req, token) });
            return res.status(400).json({ error: 'Password must be at least 6 characters.' });
        }

        const user = await prisma.user.findUnique({ where: { resetToken: token } });
        if (!user || !user.resetExpires || user.resetExpires < new Date()) {
            await logSecurityEvent({ eventType: 'reset-password-invalid-token', ...buildSecurityEvent(req, token) });
            return res.status(400).json({ error: 'Invalid or expired reset token.' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await prisma.user.update({
            where: { id: user.id },
            data: { password: hashedPassword, resetToken: null, resetExpires: null }
        });

        res.json({ message: 'Password reset successfully. You can now log in.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to reset password.' });
    }
});

// GET /api/auth/me - Get current user info
router.get('/me', authenticate, async (req, res) => {
    try {
        let user = await prisma.user.findUnique({
            where: { id: req.user.userId },
            select: { id: true, email: true, isAdmin: true, createdAt: true, emailVerified: true, referralCode: true, club: { select: { id: true, name: true } } }
        });
        if (!user) return res.status(404).json({ error: 'User not found.' });
        // Auto-generate referral code for users who don't have one (admin/legacy users)
        if (!user.referralCode) {
            let newCode;
            for (let i = 0; i < 10; i++) {
                newCode = generateReferralCode();
                const exists = await prisma.user.findUnique({ where: { referralCode: newCode } });
                if (!exists) break;
            }
            await prisma.user.update({ where: { id: user.id }, data: { referralCode: newCode } });
            user = { ...user, referralCode: newCode };
        }
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Failed to fetch user info.', detail: error.message?.slice(0, 300) });
    }
});

module.exports = router;
