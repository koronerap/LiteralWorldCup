const fs = require('fs');

const schema = `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

model User {
  id        String   @id @default(uuid())
  email     String   @unique
  password  String
  createdAt DateTime @default(now())

  club      Club?
}

model Club {
  id        String   @id @default(uuid())
  name      String   @unique
  balance   Int      @default(1000000)
  points    Int      @default(0)
  wins      Int      @default(0)
  draws     Int      @default(0)
  losses    Int      @default(0)

  userId    String   @unique
  user      User     @relation(fields: [userId], references: [id])

  players   Player[]

  homeMatches Match[] @relation("HomeMatches")
  awayMatches Match[] @relation("AwayMatches")
}

model Player {
  id          String   @id @default(uuid())
  firstName   String
  lastName    String
  nationality String
  age         Int
  position    String

  strength    Int      @default(50)
  speed       Int      @default(50)
  shooting    Int      @default(50)
  passing     Int      @default(50)
  defending   Int      @default(50)
  goalkeeping Int      @default(50)

  overall     Int      @default(50)
  xp          Int      @default(0)

  clubId      String?
  club        Club?    @relation(fields: [clubId], references: [id])

  transferListings TransferListing[]
}

model Match {
  id          String   @id @default(uuid())
  homeClubId  String
  awayClubId  String

  homeScore   Int      @default(0)
  awayScore   Int      @default(0)
  matchReport String

  playedAt    DateTime @default(now())

  homeClub    Club     @relation("HomeMatches", fields: [homeClubId], references: [id])
  awayClub    Club     @relation("AwayMatches", fields: [awayClubId], references: [id])
}

model TransferListing {
  id          String   @id @default(uuid())
  playerId    String
  sellerClubId String

  askingPrice Int
  listedAt    DateTime @default(now())
  status      String   @default("ACTIVE")

  player      Player   @relation(fields: [playerId], references: [id])
}
`;

fs.writeFileSync('prisma/schema.prisma', schema, 'utf8');
console.log('schema.prisma written as pure UTF-8 (no BOM)');
