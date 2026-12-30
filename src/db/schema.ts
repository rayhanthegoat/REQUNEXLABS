import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('user'),
  avatarUrl: text('avatar_url'),
  avatarColor: text('avatar_color').notNull().default('#2f6bff'),
  bio: text('bio').notNull().default(''),
  cashBalance: numeric('cash_balance', { precision: 18, scale: 2 }).notNull().default('10000.00'),
  xp: integer('xp').notNull().default(0),
  level: integer('level').notNull().default(1),
  streakDays: integer('streak_days').notNull().default(0),
  lastLoginDate: text('last_login_date'),
  lastDailyRewardDate: text('last_daily_reward_date'),
  totalRealizedPnl: numeric('total_realized_pnl', { precision: 18, scale: 2 }).notNull().default('0.00'),
  isActive: boolean('is_active').notNull().default(true),
  isDemo: boolean('is_demo').notNull().default(false),
  soundEnabled: boolean('sound_enabled').notNull().default(false),
  themePreference: text('theme_preference').notNull().default('dark'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const assets = pgTable('assets', {
  id: serial('id').primaryKey(),
  symbol: text('symbol').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'stock' | 'crypto' | 'forex'
  currentPrice: numeric('current_price', { precision: 18, scale: 6 }).notNull(),
  openPrice: numeric('open_price', { precision: 18, scale: 6 }).notNull(),
  high24h: numeric('high_24h', { precision: 18, scale: 6 }).notNull(),
  low24h: numeric('low_24h', { precision: 18, scale: 6 }).notNull(),
  volatility: doublePrecision('volatility').notNull().default(0.015),
  description: text('description').notNull(),
  sector: text('sector').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  priceHistoryJson: text('price_history_json').notNull().default('[]'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const positions = pgTable(
  'positions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: integer('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull(),
    avgEntryPrice: numeric('avg_entry_price', { precision: 18, scale: 6 }).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('positions_user_asset_idx').on(table.userId, table.assetId)],
);

export const trades = pgTable('trades', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  assetId: integer('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(), // 'buy' | 'sell'
  quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull(),
  price: numeric('price', { precision: 18, scale: 6 }).notNull(),
  totalValue: numeric('total_value', { precision: 18, scale: 2 }).notNull(),
  fee: numeric('fee', { precision: 18, scale: 2 }).notNull().default('0.00'),
  realizedPnl: numeric('realized_pnl', { precision: 18, scale: 2 }).notNull().default('0.00'),
  xpAwarded: integer('xp_awarded').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const watchlist = pgTable(
  'watchlist',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: integer('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('watchlist_user_asset_idx').on(table.userId, table.assetId)],
);

export const missions = pgTable('missions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  kind: text('kind').notNull(), // 'daily' | 'weekly'
  targetType: text('target_type').notNull(), // 'trades_count' | 'buy_count' | 'sell_count' | 'categories_count' | 'login_streak' | 'profitable_sells'
  targetValue: integer('target_value').notNull(),
  xpReward: integer('xp_reward').notNull(),
  cashReward: numeric('cash_reward', { precision: 18, scale: 2 }).notNull().default('0.00'),
  isActive: boolean('is_active').notNull().default(true),
});

export const userMissionClaims = pgTable(
  'user_mission_claims',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    missionId: integer('mission_id')
      .references(() => missions.id, { onDelete: 'cascade' })
      .notNull(),
    periodKey: text('period_key').notNull(),
    claimedAt: timestamp('claimed_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_mission_claims_unique_idx').on(table.userId, table.missionId, table.periodKey),
  ],
);

export const achievements = pgTable('achievements', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  badgeIcon: text('badge_icon').notNull(),
  xpReward: integer('xp_reward').notNull(),
  criteriaType: text('criteria_type').notNull(),
  criteriaValue: integer('criteria_value').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const userAchievements = pgTable(
  'user_achievements',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    achievementId: integer('achievement_id')
      .references(() => achievements.id, { onDelete: 'cascade' })
      .notNull(),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_achievements_unique_idx').on(table.userId, table.achievementId),
  ],
);

export const rewardLogs = pgTable('reward_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  source: text('source').notNull(),
  description: text('description').notNull(),
  xpDelta: integer('xp_delta').notNull().default(0),
  cashDelta: numeric('cash_delta', { precision: 18, scale: 2 }).notNull().default('0.00'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gameSettings = pgTable('game_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  positions: many(positions),
  trades: many(trades),
  watchlist: many(watchlist),
  rewardLogs: many(rewardLogs),
  userAchievements: many(userAchievements),
  userMissionClaims: many(userMissionClaims),
}));

export const positionsRelations = relations(positions, ({ one }) => ({
  user: one(users, { fields: [positions.userId], references: [users.id] }),
  asset: one(assets, { fields: [positions.assetId], references: [assets.id] }),
}));

export const tradesRelations = relations(trades, ({ one }) => ({
  user: one(users, { fields: [trades.userId], references: [users.id] }),
  asset: one(assets, { fields: [trades.assetId], references: [assets.id] }),
}));
