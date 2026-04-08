# LiteralWorldCup — Copilot Instructions

## Language
- All UI text must be in English
- Changelog/update notes must be in English
- Game interface is English with optional Turkish locale

## Database
- **Database**: MySQL (NOT SQLite) — never use SQLite syntax (PRAGMA etc.)
- **DB schema changes**: On restricted hosts the Prisma schema engine may be blocked. Use `syncSchema()` in `server/src/index.js` (runs on app startup with raw SQL ALTER TABLE / CREATE TABLE) as a fallback.

## Build Flow
`npm install` → postinstall (`cd server && npm install && npx prisma generate`) → `npm run build` (`cd client && npm install --include=dev && npx vite build`) → `npm start` (`node server/src/index.js`)

## Tech Stack
- React (Vite) frontend, Express.js backend, Prisma ORM, MySQL
- Prisma connection: `connection_limit=5`, `connect_timeout=10`, `pool_timeout=10`
- JWT auth with 7-day expiry
- Frontend API timeout: 10s
