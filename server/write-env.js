const fs = require('fs');
const crypto = require('crypto');

if (fs.existsSync('.env')) {
    console.log('.env already exists — skipping.');
    process.exit(0);
}

const jwtSecret = crypto.randomBytes(32).toString('hex');

fs.writeFileSync('.env', [
    '# Database — MySQL connection string',
    'DATABASE_URL="mysql://USER:PASSWORD@HOST:PORT/DATABASE"',
    '',
    '# JWT secret — auto-generated, change if needed',
    `JWT_SECRET=${jwtSecret}`,
    '',
    '# Server port',
    'PORT=5000',
    '',
    '# SMTP (optional — needed for password reset & email verification)',
    '# SMTP_HOST=smtp.example.com',
    '# SMTP_PORT=465',
    '# SMTP_USER=noreply@example.com',
    '# SMTP_PASS=your-app-password',
    '',
    '# Public URL (optional — used in email links)',
    '# APP_URL=https://yourdomain.com',
    '',
    '# Frontend origin (optional — CORS)',
    '# CLIENT_URL=https://yourdomain.com',
    ''
].join('\n'), 'utf8');

console.log('.env created with a random JWT_SECRET.');
