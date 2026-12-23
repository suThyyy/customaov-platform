import { z } from "zod";

import { IsoDateTimeSchema, UuidSchema } from "./common.js";

export const SyncStatusSchema = z.enum([
  "pending",
  "matched",
  "not_found",
  "needs_review",
  "error",
]);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const GameModeSchema = z.enum(["fun", "tryhard", "tournament", "unspecified"]);
export type GameMode = z.infer<typeof GameModeSchema>;

export const MatchLaneSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export type MatchLane = z.infer<typeof MatchLaneSchema>;

export const MatchSideSchema = z.enum(["a", "b"]);
export type MatchSide = z.infer<typeof MatchSideSchema>;

export const MatchColorSchema = z.enum(["blue", "red"]);
export type MatchColor = z.infer<typeof MatchColorSchema>;

export const GameLinkSchema = z.object({
  uid: z.string().regex(/^[0-9]+$/).nullable(),
  worldId: z.number().int().positive().nullable(),
  ingameName: z.string().min(1).max(40).nullable(),
  linkedAt: IsoDateTimeSchema.nullable(),
  changeAvailableAt: IsoDateTimeSchema.nullable(),
  verified: z.boolean(),
});
export type GameLink = z.infer<typeof GameLinkSchema>;

export const LinkGameUidBodySchema = z.object({
  worldId: z.number().int().positive(),
  uid: z.string().regex(/^[0-9]+$/),
  ingameName: z.string().trim().min(1).max(40).optional(),
});
export type LinkGameUidBody = z.infer<typeof LinkGameUidBodySchema>;

export const SyncGameBodySchema = z
  .object({
    matchId: z.string().min(1).optional(),
    blueTeam: MatchSideSchema.optional(),
  })
  .refine(
    (body) => (body.matchId === undefined) === (body.blueTeam === undefined),
    "matchId và blueTeam phải đi cùng nhau",
  );
export type SyncGameBody = z.infer<typeof SyncGameBodySchema>;

export const SyncGameResponseSchema = z.object({
  status: SyncStatusSchema,
  uidHits: z.number().int().min(0).max(10).nullable(),
  resultConflict: z.boolean(),
  attempts: z.number().int().min(0),
});
export type SyncGameResponse = z.infer<typeof SyncGameResponseSchema>;

export const MatchHistoryItemSchema = z.object({
  gameId: UuidSchema,
  seriesId: UuidSchema,
  gameNo: z.number().int().min(1),
  bestOf: z.number().int().min(1),
  mode: GameModeSchema,
  startedAt: IsoDateTimeSchema,
  confirmedAt: IsoDateTimeSchema.nullable(),
  hostWinner: MatchSideSchema.nullable(),
  syncStatus: SyncStatusSchema,
  uidHits: z.number().int().min(0).max(10).nullable(),
  resultConflict: z.boolean(),
  roomId: UuidSchema,
  roomName: z.string().min(1).nullable(),
  communityId: UuidSchema.nullable(),
  tournamentId: UuidSchema.nullable(),
  teamId: UuidSchema.nullable(),
  canViewDetail: z.boolean(),
});
export type MatchHistoryItem = z.infer<typeof MatchHistoryItemSchema>;

export const MatchPlayerEquipSchema = z.object({
  itemId: z.number().int(),
  count: z.number().int().min(1),
  name: z.string().nullable(),
});
export type MatchPlayerEquip = z.infer<typeof MatchPlayerEquipSchema>;

export const PlayerDetailSchema = z.object({
  uid: z.string().regex(/^[0-9]+$/).nullable(),
  worldId: z.number().int().positive().nullable(),
  displayName: z.string().min(1),
  side: MatchSideSchema,
  color: MatchColorSchema.nullable(),
  linkedUserId: UuidSchema.nullable(),
  heroId: z.number().int().nullable(),
  heroName: z.string().nullable(),
  skinId: z.number().int().nullable(),
  heroLevel: z.number().int().nullable(),
  playerLevel: z.number().int().nullable(),
  lane: MatchLaneSchema.nullable(),
  laneName: z.string().nullable(),
  assignedLane: z.string().nullable(),
  mainRole: z.string().nullable(),
  kill: z.number().int().min(0).nullable(),
  death: z.number().int().min(0).nullable(),
  assist: z.number().int().min(0).nullable(),
  gold: z.number().int().min(0).nullable(),
  damageToHero: z.number().int().min(0).nullable(),
  damageTakenFromHero: z.number().int().min(0).nullable(),
  damageToTurret: z.number().int().min(0).nullable(),
  mvp: z.string().nullable(),
  isMvp: z.boolean().nullable(),
  mvpScore: z.number().nullable(),
  mvpScoreRaw: z.number().int().nullable(),
  badges: z.array(z.string()),
  equips: z.array(MatchPlayerEquipSchema),
  rongyuFlag: z.number().int().nullable(),
  matched: z.boolean(),
});
export type PlayerDetail = z.infer<typeof PlayerDetailSchema>;

export const MatchDetailContextSchema = z.object({
  roomId: UuidSchema,
  seriesId: UuidSchema,
  gameNo: z.number().int().min(1),
  bestOf: z.number().int().min(1),
  mode: GameModeSchema,
  communityId: UuidSchema.nullable(),
  tournamentId: UuidSchema.nullable(),
  nodeId: z.string().nullable(),
  teamAId: UuidSchema.nullable(),
  teamBId: UuidSchema.nullable(),
  startedAt: IsoDateTimeSchema,
  confirmedAt: IsoDateTimeSchema.nullable(),
  hostWinner: MatchSideSchema.nullable(),
});
export type MatchDetailContext = z.infer<typeof MatchDetailContextSchema>;

export const MatchProviderInfoSchema = z.object({
  matchId: z.string().min(1),
  worldId: z.number().int().nullable(),
  deskId: z.number().int().nullable(),
  deskSeq: z.number().int().nullable(),
  gameType: z.number().int().nullable(),
  gameTypeName: z.string().nullable(),
  mapId: z.number().int().nullable(),
  mapType: z.number().int().nullable(),
  startTime: IsoDateTimeSchema,
  durationSec: z.number().int().min(0),
  winCamp: z.union([z.literal(1), z.literal(2)]),
  playerCount: z.number().int().nullable(),
  isBotMatch: z.boolean(),
  isAiMode: z.boolean(),
  isWarmBattle: z.boolean(),
});
export type MatchProviderInfo = z.infer<typeof MatchProviderInfoSchema>;

export const MatchDetailSchema = z.object({
  gameId: UuidSchema,
  context: MatchDetailContextSchema,
  provider: MatchProviderInfoSchema.nullable(),
  resultConflict: z.boolean(),
  players: z.array(PlayerDetailSchema),
});
export type MatchDetail = z.infer<typeof MatchDetailSchema>;

export const MatchHistoryQuerySchema = z.object({
  mode: z.union([GameModeSchema, z.array(GameModeSchema)]).optional(),
  from: IsoDateTimeSchema.optional(),
  to: IsoDateTimeSchema.optional(),
  last: z.coerce.number().int().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});
export type MatchHistoryQuery = z.infer<typeof MatchHistoryQuerySchema>;

const boolish = z
  .union([z.boolean(), z.enum(["true", "false"])])
  .transform((v) => v === true || v === "true");

export const ProfileStatsQuerySchema = z.object({
  modes: z.union([GameModeSchema, z.array(GameModeSchema)]).optional(),
  from: IsoDateTimeSchema.optional(),
  to: IsoDateTimeSchema.optional(),
  last: z.coerce
    .number()
    .int()
    .refine((v) => [5, 10, 20, 50, 100].includes(v), "last phải là 5, 10, 20, 50 hoặc 100")
    .optional(),
  communityId: UuidSchema.optional(),
  teamId: UuidSchema.optional(),
  tournamentId: UuidSchema.optional(),
  heroId: z.coerce.number().int().positive().optional(),
  lane: z.coerce
    .number()
    .int()
    .refine((v): v is MatchLane => [1, 2, 3, 4, 5].includes(v), "lane không hợp lệ")
    .optional(),
  bestOf: z.coerce
    .number()
    .int()
    .refine((v) => [1, 3, 5, 7].includes(v), "bestOf phải là 1, 3, 5 hoặc 7")
    .optional(),
  color: MatchColorSchema.optional(),
  won: boolish.optional(),
  mvp: boolish.optional(),
});
export type ProfileStatsQuery = z.infer<typeof ProfileStatsQuerySchema>;

const NullableNumber = z.number().nullable();

export const StatsOverviewSchema = z.object({
  kills: NullableNumber,
  deaths: NullableNumber,
  assists: NullableNumber,
  deathlessGames: NullableNumber,
  kda: NullableNumber,
  combatJoin: NullableNumber,
  killShare: NullableNumber,
  deathShare: NullableNumber,
  gpm: NullableNumber,
  dpm: NullableNumber,
  takenPm: NullableNumber,
  turretPm: NullableNumber,
  goldEfficiency: NullableNumber,
  goldShare: NullableNumber,
  damageShare: NullableNumber,
  takenShare: NullableNumber,
  turretShare: NullableNumber,
  avgScore: NullableNumber,
  maxScore: NullableNumber,
  minScore: NullableNumber,
  winMvp: NullableNumber,
  loseMvp: NullableNumber,
  avgDurationSec: NullableNumber,
  heroes: NullableNumber,
  topLane: MatchLaneSchema.nullable(),
});
export type StatsOverview = z.infer<typeof StatsOverviewSchema>;

export const StatsTrendPointSchema = z.object({
  gameNo: z.number().int().min(1),
  winRate: NullableNumber,
  kda: NullableNumber,
  score: NullableNumber,
  gpm: NullableNumber,
  dpm: NullableNumber,
});
export type StatsTrendPoint = z.infer<typeof StatsTrendPointSchema>;

export const StatsSliceSchema = z.object({
  gameCount: z.number().int().min(0),
  wins: NullableNumber,
  losses: NullableNumber,
  winRate: NullableNumber,
  kda: NullableNumber,
  avgScore: NullableNumber,
  gpm: NullableNumber,
  dpm: NullableNumber,
});
export type StatsSlice = z.infer<typeof StatsSliceSchema>;

export const ProfileStatsResponseSchema = z.object({
  gameCount: z.number().int().min(0),
  gamesWithStats: z.number().int().min(0),
  recordRate: NullableNumber,
  winRate: NullableNumber,
  resultCount: z.number().int().min(0),
  overview: StatsOverviewSchema,
  byMode: z.array(
    z.object({ mode: GameModeSchema, gameCount: z.number().int().min(0) }).passthrough(),
  ),
  byHero: z.array(
    z
      .object({
        heroId: z.number().int().nullable(),
        heroName: z.string().nullable(),
        lane: MatchLaneSchema.nullable(),
        gameCount: z.number().int().min(0),
      })
      .passthrough(),
  ),
  byLane: z.array(
    z.object({ lane: MatchLaneSchema.nullable(), gameCount: z.number().int().min(0) }).passthrough(),
  ),
  byTournament: z.array(
    z
      .object({ tournamentId: UuidSchema.nullable(), gameCount: z.number().int().min(0) })
      .passthrough(),
  ),
  form: z.object({
    previous: StatsSliceSchema,
    recent: StatsSliceSchema,
    currentStreak: z.number().int(),
    longestStreak: z.number().int().min(0),
    trend: z.array(StatsTrendPointSchema),
  }),
  teammates: z.array(
    z
      .object({
        userId: UuidSchema.nullable(),
        displayName: z.string().min(1),
        gameCount: z.number().int().min(0),
      })
      .passthrough(),
  ),
  opponents: z.array(
    z
      .object({
        userId: UuidSchema.nullable(),
        displayName: z.string().min(1),
        gameCount: z.number().int().min(0),
      })
      .passthrough(),
  ),
  records: z.array(z.object({ key: z.string().min(1), value: z.unknown() }).passthrough()),
});
export type ProfileStatsResponse = z.infer<typeof ProfileStatsResponseSchema>;
