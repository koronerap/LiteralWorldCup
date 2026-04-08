const { PrismaClient } = require('@prisma/client');

// VPS: larger connection pool, shorter timeouts
const baseUrl = process.env.DATABASE_URL || '';
const url = baseUrl.includes('?')
    ? baseUrl + '&connection_limit=5&connect_timeout=10&pool_timeout=10'
    : baseUrl + '?connection_limit=5&connect_timeout=10&pool_timeout=10';

const prisma = new PrismaClient({
    datasources: { db: { url } },
    log: ['warn', 'error'],
});

module.exports = prisma;