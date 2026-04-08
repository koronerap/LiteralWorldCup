# LiteralWorldCup ⚽

A browser-based MMO football manager game built almost entirely by an **AI coding agent** (GitHub Copilot) as an experiment to see how far AI-assisted development can go.

> **Note:** This project was developed as an AI agent experiment. The vast majority of the code — backend, frontend, match engine, scheduling logic, and UI — was written by GitHub Copilot with human direction and testing.

## Features

- **Club Management** — Create your club, set formations and tactics
- **Player System** — Procedurally generated players with nationality-accurate names, stats, and aging
- **Swiss-System League** — Daily league matches with intelligent pairing (no repeat fixtures)
- **Weekend Cups** — Weekly knockout tournaments (RO64 → Final) every Saturday–Sunday
- **Major Tournament** — End-of-season World Cup with group stage → knockout rounds
- **Transfer Market** — Buy and sell players with other managers
- **Training** — Improve player stats between matches
- **Scouting** — Discover and recruit new talent
- **Live Match Simulation** — Real-time match engine with minute-by-minute events
- **Betting System** — Place bets on upcoming matches
- **Season System** — 28-day seasons with automatic progression and rewards
- **Admin Panel** — Full admin dashboard for managing seasons, matches, and users

## Tech Stack

| Layer     | Technology                                       |
| --------- | ------------------------------------------------ |
| Frontend  | React 18 + Vite 6, Tailwind CSS, Framer Motion  |
| Backend   | Express.js 5 (Node.js)                           |
| Database  | MySQL + Prisma ORM                               |
| Auth      | JWT (7-day tokens)                                |
| Real-time | Socket.IO (live match broadcasts)                 |
| Email     | Nodemailer (SMTP)                                 |

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **MySQL** 8.0+ (or MariaDB 10.6+)
- **npm** 9+

## Quick Start (Local Development)

### 1. Clone the repository

```bash
git clone https://github.com/koronerap/LiteralWorldCup.git
cd LiteralWorldCup
```

### 2. Create the MySQL database

```sql
CREATE DATABASE literalworldcup CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'lwc'@'localhost' IDENTIFIED BY 'your-password';
GRANT ALL PRIVILEGES ON literalworldcup.* TO 'lwc'@'localhost';
FLUSH PRIVILEGES;
```

### 3. Configure environment variables

```bash
cd server
cp .env.example .env
```

Edit `server/.env` with your values:

```env
DATABASE_URL="mysql://lwc:your-password@localhost:3306/literalworldcup"
JWT_SECRET=<generate-a-random-string>
PORT=5000
```

Generate a secure JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Install dependencies

From the project root:

```bash
npm install
```

This triggers the `postinstall` script which also installs server dependencies and runs `prisma generate`.

### 5. Push the database schema

```bash
cd server
npx prisma db push
```

This creates all tables in your MySQL database based on the Prisma schema.

### 6. Build the frontend

```bash
cd ../client
npm install --include=dev
npx vite build
```

### 7. Start the server

From the project root:

```bash
npm start
```

The app is now running at **http://localhost:5000**.

- The first user to register should be promoted to admin via MySQL:
  ```sql
  UPDATE User SET isAdmin = 1 WHERE email = 'your@email.com';
  ```
- On first startup, the server auto-creates a season when no active season exists.

## Development Mode

Run the backend and frontend separately for hot-reload:

**Terminal 1 — Backend:**

```bash
cd server
npm run dev
```

> Requires `nodemon`: `npm install -g nodemon`

**Terminal 2 — Frontend:**

```bash
cd client
npm install --include=dev
npx vite
```

The Vite dev server runs on `http://localhost:5173` and proxies API calls to port 5000.

## Project Structure

```
LiteralWorldCup/
├── package.json                # Root — install, build, start scripts
├── client/                     # React frontend (Vite)
│   ├── src/
│   │   ├── pages/              # Route pages (Dashboard, Matches, Admin…)
│   │   ├── components/         # Shared components (Navbar, Layout, Modals)
│   │   ├── locales/            # i18n strings (en.js, tr.js)
│   │   ├── context/            # React contexts
│   │   └── api.js              # Axios API client
│   └── vite.config.js
├── server/                     # Express.js backend
│   ├── src/
│   │   ├── index.js            # App entry — Express, Socket.IO, match scheduler
│   │   ├── db.js               # Prisma client singleton
│   │   ├── routes/             # API route handlers
│   │   ├── middleware/         # Auth, rate limiting, IP protection
│   │   └── services/           # Core game logic
│   │       ├── matchEngine.js        # Match simulation engine
│   │       ├── seasonScheduler.js    # Season, league, cup, major scheduling
│   │       ├── playerGenerator.js    # Procedural player generation
│   │       └── mailer.js             # Email (password reset, verification)
│   ├── prisma/
│   │   └── schema.prisma       # Database schema
│   └── .env.example            # Environment variable template
```

## Environment Variables

| Variable       | Required | Description                                      |
| -------------- | -------- | ------------------------------------------------ |
| `DATABASE_URL` | Yes      | MySQL connection string                          |
| `JWT_SECRET`   | Yes      | Secret for signing JWT auth tokens               |
| `PORT`         | No       | Server port (default: `5000`)                    |
| `SMTP_HOST`    | No       | SMTP server hostname                             |
| `SMTP_PORT`    | No       | SMTP port (`465` for SSL, `587` for STARTTLS)    |
| `SMTP_USER`    | No       | SMTP username / email address                    |
| `SMTP_PASS`    | No       | SMTP password / app password                     |
| `APP_URL`      | No       | Public URL for email links                       |
| `CLIENT_URL`   | No       | Frontend origin for CORS                         |

> **Note:** Without SMTP configured, password reset and email verification will not work, but the game is fully playable.

## Deployment (VPS / Shared Hosting)

The project is designed for Node.js hosting. Build flow:

```
npm install → postinstall (server deps + prisma generate) → npm run build (Vite) → npm start
```

### Schema Migrations

On hosts where the Prisma schema engine binary is blocked (e.g., Hostinger), database schema changes are applied automatically at startup via `syncSchema()` in `server/src/index.js` using raw `ALTER TABLE` statements. You do **not** need to run `prisma db push` on the server after initial setup.

For the initial deployment, either:
- Run `npx prisma db push` locally against the production database, **or**
- Let `syncSchema()` build all tables from scratch on first startup.

## How the Game Works

### Season Cycle (28 days)

| Days  | Events                                         |
| ----- | ---------------------------------------------- |
| 1–21  | Daily league matches + Weekend cups (Sat–Sun)  |
| 22–28 | League continues + Major tournament             |
| 29+   | Season ends → new season starts automatically  |

- **League:** Swiss-system. Every day, clubs are paired based on current standings. No team plays the same opponent twice per season.
- **Weekend Cup:** Top 32 clubs by squad OVR enter a knockout bracket each Saturday.
- **Major:** Top 16 from the league + cup winners qualify for the end-of-season World Cup (group stage → knockouts).
- **Match Times:** League matches at random times 07:00–17:00 UTC. Cups and Major at 20:00 UTC.

### Match Engine

Matches are simulated server-side using player stats, formation, tactics, and RNG. Each match produces a full minute-by-minute report with goals, cards, substitutions, and key events. Matches go LIVE for ~10 minutes with real-time Socket.IO broadcasts before being finalized.

## Contributing

Contributions are welcome! Please open an issue first to discuss what you'd like to change.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

Licensed under the **Apache License 2.0** — see [LICENSE](LICENSE) for the full text.

### Attribution Requirement

If you fork, redistribute, or deploy a modified version of this project, you **must**:

1. Keep the [LICENSE](LICENSE) and [NOTICE](NOTICE) files intact
2. Include a visible link to the original repository: **https://github.com/koronerap/LiteralWorldCup**
3. State any changes you made

This is required by Section 4 of the Apache 2.0 License. See the [NOTICE](NOTICE) file for details.
