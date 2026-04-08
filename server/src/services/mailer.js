const nodemailer = require('nodemailer');

function getTransporter() {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error('SMTP not configured: SMTP_USER and SMTP_PASS must be set in .env');
    }
    const port = parseInt(process.env.SMTP_PORT || '465');
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.example.com',
        port,
        secure: port === 465, // true for 465 (SSL), false for 587 (STARTTLS)
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });
}

async function sendResetEmail(toEmail, resetToken) {
    const transporter = getTransporter();
    const baseUrl = process.env.APP_URL || 'http://localhost:5000';
    const resetLink = `${baseUrl}/reset-password?token=${resetToken}`;

    await transporter.sendMail({
        from: `"Literal World Cup" <${process.env.SMTP_USER}>`,
        to: toEmail,
        subject: 'Password Reset - Literal World Cup',
        html: `
            <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 500px; margin: 0 auto; background: #0f172a; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
                <div style="background: linear-gradient(135deg, #15803d, #166534); padding: 32px; text-align: center;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 24px;">⚽ Literal World Cup</h1>
                    <p style="color: #bbf7d0; margin: 8px 0 0; font-size: 14px;">Password Reset Request</p>
                </div>
                <div style="padding: 32px;">
                    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin: 0 0 20px;">
                        Hey Manager! We received a request to reset your password. Click the button below to set a new one:
                    </p>
                    <div style="text-align: center; margin: 28px 0;">
                        <a href="${resetLink}" style="display: inline-block; background: linear-gradient(135deg, #15803d, #166534); color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: bold; font-size: 15px;">
                            Reset Password
                        </a>
                    </div>
                    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin: 0 0 8px;">
                        This link will expire in <strong style="color: #fbbf24;">1 hour</strong>.
                    </p>
                    <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 20px 0 0; padding-top: 16px; border-top: 1px solid #1e293b;">
                        If you didn't request this, you can safely ignore this email. Your password won't change.
                    </p>
                </div>
            </div>
        `
    });
}

async function sendVerificationEmail(toEmail, verifyToken) {
    const transporter = getTransporter();
    const baseUrl = process.env.APP_URL || 'http://localhost:5000';
    const verifyLink = `${baseUrl}/verify-email?token=${verifyToken}`;

    await transporter.sendMail({
        from: `"Literal World Cup" <${process.env.SMTP_USER}>`,
        to: toEmail,
        subject: 'Verify Your Email - Literal World Cup',
        html: `
            <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 500px; margin: 0 auto; background: #0f172a; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
                <div style="background: linear-gradient(135deg, #15803d, #166534); padding: 32px; text-align: center;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 24px;">⚽ Literal World Cup</h1>
                    <p style="color: #bbf7d0; margin: 8px 0 0; font-size: 14px;">Email Verification</p>
                </div>
                <div style="padding: 32px;">
                    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin: 0 0 20px;">
                        Welcome, Manager! Please verify your email address to complete your registration.
                    </p>
                    <div style="text-align: center; margin: 28px 0;">
                        <a href="${verifyLink}" style="display: inline-block; background: linear-gradient(135deg, #15803d, #166534); color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: bold; font-size: 15px;">
                            Verify Email
                        </a>
                    </div>
                    <p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin: 0 0 8px;">
                        This link will expire in <strong style="color: #fbbf24;">24 hours</strong>.
                    </p>
                    <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin: 20px 0 0; padding-top: 16px; border-top: 1px solid #1e293b;">
                        If you didn't create this account, you can safely ignore this email.
                    </p>
                </div>
            </div>
        `
    });
}

module.exports = { sendResetEmail, sendVerificationEmail };
