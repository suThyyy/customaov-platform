import assert from "node:assert/strict";
import test from "node:test";

import * as contracts from "../src/index.js";

const ID = "00000000-0000-4000-8000-000000000001";
const ID2 = "00000000-0000-4000-8000-000000000002";
const AT = "2026-11-15T12:00:00+07:00";

const gameLink = {
  uid: "123456789",
  worldId: 1011,
  ingameName: "PlayerOne",
  linkedAt: AT,
  changeAvailableAt: "2026-11-30T12:00:00+07:00",
  verified: false,
};

const historyItem = {
  gameId: ID,
  seriesId: ID2,
  gameNo: 1,
  bestOf: 3,
  mode: "fun" as const,
  startedAt: AT,
  confirmedAt: AT,
  hostWinner: "a" as const,
  syncStatus: "matched" as const,
  uidHits: 7,
  resultConflict: false,
  roomId: ID,
  roomName: "Phong test",
  communityId: null,
  tournamentId: null,
  teamId: null,
  canViewDetail: true,
};

const player = {
  uid: "123456789",
  worldId: 1011,
  displayName: "PlayerOne",
  side: "a" as const,
  color: "blue" as const,
  linkedUserId: ID,
  heroId: 1,
  heroName: "Valhein",
  skinId: null,
  heroLevel: 15,
  playerLevel: 30,
  lane: 2 as const,
  laneName: "AD",
  assignedLane: null,
  mainRole: null,
  kill: 5,
  death: 2,
  assist: 8,
  gold: 12000,
  damageToHero: 50000,
  damageTakenFromHero: 20000,
  damageToTurret: 8000,
  mvp: "WIN_MVP",
  isMvp: true,
  mvpScore: 9.5,
  mvpScoreRaw: 950,
  badges: ["MVP"],
  equips: [{ itemId: 101, count: 1, name: "Kiem" }],
  rongyuFlag: null,
  matched: true,
};

const detail = {
  gameId: ID,
  context: {
    roomId: ID,
    seriesId: ID2,
    gameNo: 1,
    bestOf: 3,
    mode: "fun" as const,
    communityId: null,
    tournamentId: null,
    nodeId: null,
    teamAId: null,
    teamBId: null,
    startedAt: AT,
    confirmedAt: AT,
    hostWinner: "a" as const,
  },
  provider: {
    matchId: "215133_1796501554",
    worldId: 1011,
    deskId: 215133,
    deskSeq: 99,
    gameType: 6,
    gameTypeName: "Đấu Tùy Chọn 5v5",
    mapId: 1,
    mapType: 1,
    startTime: AT,
    durationSec: 1200,
    winCamp: 1 as const,
    playerCount: 10,
    isBotMatch: false,
    isAiMode: false,
    isWarmBattle: false,
  },
  resultConflict: false,
  players: [player],
};

test("GameLink schema accepts linked and null states", () => {
  assert.equal(contracts.GameLinkSchema.safeParse(gameLink).success, true);
  assert.equal(
    contracts.GameLinkSchema.safeParse({
      uid: null,
      worldId: null,
      ingameName: null,
      linkedAt: null,
      changeAvailableAt: null,
      verified: false,
    }).success,
    true,
  );
  assert.equal(contracts.GameLinkSchema.safeParse({ ...gameLink, uid: "abc" }).success, false);
});

test("LinkGameUidBodySchema validates uid/worldId and trims ingameName", () => {
  const parsed = contracts.LinkGameUidBodySchema.parse({
    worldId: 1011,
    uid: "123456789087647456745",
    ingameName: "  Ten  ",
  });
  assert.equal(parsed.ingameName, "Ten");
  assert.equal(contracts.LinkGameUidBodySchema.safeParse({ worldId: 0, uid: "123" }).success, false);
  assert.equal(contracts.LinkGameUidBodySchema.safeParse({ worldId: 1011, uid: "12a" }).success, false);
});

test("SyncGameBodySchema requires matchId and blueTeam together", () => {
  assert.equal(contracts.SyncGameBodySchema.safeParse({}).success, true);
  assert.equal(
    contracts.SyncGameBodySchema.safeParse({ matchId: "m1", blueTeam: "a" }).success,
    true,
  );
  assert.equal(contracts.SyncGameBodySchema.safeParse({ matchId: "m1" }).success, false);
  assert.equal(contracts.SyncGameBodySchema.safeParse({ blueTeam: "b" }).success, false);
});

test("SyncGameResponseSchema covers statuses and conflict fields", () => {
  for (const status of ["pending", "matched", "not_found", "needs_review", "error"] as const) {
    assert.equal(
      contracts.SyncGameResponseSchema.safeParse({
        status,
        uidHits: status === "matched" ? 7 : null,
        resultConflict: false,
        attempts: 1,
      }).success,
      true,
    );
  }
  assert.equal(
    contracts.SyncGameResponseSchema.safeParse({
      status: "matched",
      uidHits: 11,
      resultConflict: false,
      attempts: 1,
    }).success,
    false,
  );
});

test("MatchHistoryItemSchema accepts v1 item shape", () => {
  assert.equal(contracts.MatchHistoryItemSchema.safeParse(historyItem).success, true);
  assert.equal(
    contracts.MatchHistoryItemSchema.safeParse({ ...historyItem, syncStatus: "oops" }).success,
    false,
  );
  assert.equal(
    contracts.MatchHistoryItemSchema.safeParse({ ...historyItem, mode: "unspecified" }).success,
    true,
  );
});

test("MatchDetailSchema accepts provider/missing stats and nullable provider", () => {
  assert.equal(contracts.MatchDetailSchema.safeParse(detail).success, true);
  assert.equal(
    contracts.MatchDetailSchema.safeParse({ ...detail, provider: null, players: [{ ...player, kill: null, death: null, assist: null, uid: null, worldId: null, linkedUserId: null, matched: false }] }).success,
    true,
  );
  assert.equal(
    contracts.MatchDetailSchema.safeParse({ ...detail, context: { ...detail.context, mode: "ranked" } }).success,
    false,
  );
});

test("MatchHistoryQuerySchema coerces pagination and accepts repeatable mode", () => {
  const parsed = contracts.MatchHistoryQuerySchema.parse({ page: "2", pageSize: "20", mode: "fun", last: "10" });
  assert.deepEqual([parsed.page, parsed.pageSize, parsed.mode, parsed.last], [2, 20, "fun", 10]);
  assert.equal(
    contracts.MatchHistoryQuerySchema.safeParse({ mode: ["fun", "tryhard"] }).success,
    true,
  );
});

test("ProfileStatsQuerySchema validates filters", () => {
  const parsed = contracts.ProfileStatsQuerySchema.parse({ last: "20", lane: "2", bestOf: "3", won: "true", mvp: "false" });
  assert.deepEqual([parsed.last, parsed.lane, parsed.bestOf, parsed.won, parsed.mvp], [20, 2, 3, true, false]);
  assert.equal(contracts.ProfileStatsQuerySchema.safeParse({ last: "15" }).success, false);
  assert.equal(contracts.ProfileStatsQuerySchema.safeParse({ lane: "6" }).success, false);
  assert.equal(contracts.ProfileStatsQuerySchema.safeParse({ bestOf: "2" }).success, false);
});

test("ProfileStatsResponseSchema accepts null metrics and passthrough slices", () => {
  const response = {
    gameCount: 2,
    gamesWithStats: 1,
    recordRate: 50,
    winRate: null,
    resultCount: 0,
    overview: {
      kills: 1, deaths: 1, assists: 1, deathlessGames: 0, kda: 2,
      combatJoin: null, killShare: null, deathShare: null, gpm: 600, dpm: 1200,
      takenPm: null, turretPm: null, goldEfficiency: null, goldShare: null, damageShare: null,
      takenShare: null, turretShare: null, avgScore: 7.5, maxScore: 8, minScore: 7,
      winMvp: 0, loseMvp: 0, avgDurationSec: 900, heroes: 2, topLane: 2,
    },
    byMode: [{ mode: "fun", gameCount: 2, winRate: 50 }],
    byHero: [{ heroId: 1, heroName: "Valhein", lane: 2, gameCount: 1, avgScore: 7.5 }],
    byLane: [{ lane: 2, gameCount: 1 }],
    byTournament: [{ tournamentId: null, gameCount: 2 }],
    form: {
      previous: { gameCount: 1, wins: 1, losses: 0, winRate: 100, kda: 3, avgScore: 8, gpm: 700, dpm: 1300 },
      recent: { gameCount: 1, wins: 0, losses: 1, winRate: 0, kda: 1, avgScore: 7, gpm: 500, dpm: 1100 },
      currentStreak: -1,
      longestStreak: 1,
      trend: [{ gameNo: 1, winRate: 100, kda: 3, score: 8, gpm: 700, dpm: 1300 }],
    },
    teammates: [{ userId: ID, displayName: "Ban", gameCount: 2, winRate: 50 }],
    opponents: [{ userId: ID2, displayName: "Doi thu", gameCount: 2, winRate: 50 }],
    records: [{ key: "max_kills", value: 10 }],
  };
  assert.equal(contracts.ProfileStatsResponseSchema.safeParse(response).success, true);
});
