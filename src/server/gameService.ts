import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  achievements,
  assets,
  gameSettings,
  missions,
  positions,
  rewardLogs,
  trades,
  userAchievements,
  userMissionClaims,
  users,
  watchlist,
} from '../db/schema.ts';
import {
  computeLevelInfo,
  computePortfolioSummary,
  computePositionMetrics,
  DEFAULT_DAILY_TRADE_XP_CAP,
  DEFAULT_STARTING_BALANCE,
  DEFAULT_TRADE_FEE_RATE,
  getDateKey,
  getWeekKey,
  roundMoney,
  stepSimulatedPrice,
} from '../lib/gameRules.ts';
import type { HistoryPoint } from '../db/seedData.ts';

let lastTickMs = 0;

export async function getSettingsMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(gameSettings);
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (row.key !== 'admin_passcode_hash') {
      map[row.key] = row.value;
    }
  }
  return map;
}

export async function getNumericSetting(key: string, fallback: number): Promise<number> {
  const [row] = await db.select().from(gameSettings).where(eq(gameSettings.key, key)).limit(1);
  if (!row) return fallback;
  const parsed = Number(row.value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseHistory(raw: string): HistoryPoint[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Advances simulated market prices lazily at most once every 8 seconds when queried.
 * Avoids idle background polling load on Cloud SQL.
 */
export async function maybeTickSimulatedMarkets(): Promise<void> {
  const now = Date.now();
  if (now - lastTickMs < 8000) return;

  const [pausedRow] = await db
    .select()
    .from(gameSettings)
    .where(eq(gameSettings.key, 'simulation_paused'))
    .limit(1);
  if (pausedRow?.value === 'true') {
    lastTickMs = now;
    return;
  }

  lastTickMs = now;
  const activeAssets = await db.select().from(assets).where(eq(assets.isActive, true));
  const d = new Date(now);
  const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  for (const asset of activeAssets) {
    const current = Number(asset.currentPrice);
    const open = Number(asset.openPrice);
    const nextPrice = stepSimulatedPrice(current, open, asset.volatility, asset.category);
    const high24h = Math.max(Number(asset.high24h), nextPrice);
    const low24h = Math.min(Number(asset.low24h), nextPrice);
    const history = parseHistory(asset.priceHistoryJson);
    history.push({
      t: now,
      label,
      price: nextPrice,
      open: current,
      high: Math.max(current, nextPrice),
      low: Math.min(current, nextPrice),
      volume: Math.round((800 + Math.random() * 4200) * (asset.category === 'forex' ? 10 : 1)),
    });
    const trimmed = history.slice(-60);

    await db
      .update(assets)
      .set({
        currentPrice: String(nextPrice),
        high24h: String(high24h),
        low24h: String(low24h),
        priceHistoryJson: JSON.stringify(trimmed),
        updatedAt: new Date(now),
      })
      .where(eq(assets.id, asset.id));
  }
}

export async function getMarketSnapshot(userId?: number) {
  await maybeTickSimulatedMarkets();
  const rows = await db.select().from(assets).where(eq(assets.isActive, true)).orderBy(assets.category, assets.symbol);
  const watchIds = new Set<number>();
  if (userId) {
    const wl = await db.select().from(watchlist).where(eq(watchlist.userId, userId));
    for (const item of wl) watchIds.add(item.assetId);
  }

  return rows.map((row) => {
    const currentPrice = Number(row.currentPrice);
    const openPrice = Number(row.openPrice);
    const changeAbs = currentPrice - openPrice;
    const changePct = openPrice > 0 ? roundMoney((changeAbs / openPrice) * 100) : 0;
    const history = parseHistory(row.priceHistoryJson);
    return {
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      category: row.category as 'stock' | 'crypto' | 'forex',
      currentPrice,
      openPrice,
      high24h: Number(row.high24h),
      low24h: Number(row.low24h),
      changeAbs,
      changePct,
      volatility: row.volatility,
      sector: row.sector,
      description: row.description,
      watched: watchIds.has(row.id),
      history,
      updatedAt: row.updatedAt,
    };
  });
}

export async function getUserPortfolio(userId: number) {
  await maybeTickSimulatedMarkets();
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) throw new Error('User not found.');

  const startingBalance = await getNumericSetting('starting_balance', DEFAULT_STARTING_BALANCE);

  const posRows = await db
    .select({
      id: positions.id,
      assetId: positions.assetId,
      quantity: positions.quantity,
      avgEntryPrice: positions.avgEntryPrice,
      updatedAt: positions.updatedAt,
      symbol: assets.symbol,
      name: assets.name,
      category: assets.category,
      currentPrice: assets.currentPrice,
      openPrice: assets.openPrice,
      sector: assets.sector,
    })
    .from(positions)
    .innerJoin(assets, eq(positions.assetId, assets.id))
    .where(eq(positions.userId, userId));

  const enriched = posRows.map((p) => {
    const quantity = Number(p.quantity);
    const avgEntryPrice = Number(p.avgEntryPrice);
    const currentPrice = Number(p.currentPrice);
    const metrics = computePositionMetrics({ quantity, avgEntryPrice, currentPrice });
    return {
      id: p.id,
      assetId: p.assetId,
      symbol: p.symbol,
      name: p.name,
      category: p.category,
      sector: p.sector,
      quantity,
      avgEntryPrice,
      currentPrice,
      ...metrics,
    };
  });

  const summary = computePortfolioSummary(
    Number(userRow.cashBalance),
    enriched.map((p) => ({
      quantity: p.quantity,
      avgEntryPrice: p.avgEntryPrice,
      currentPrice: p.currentPrice,
    })),
    startingBalance,
  );

  // Category allocation breakdown
  const allocationMap: Record<string, number> = {
    Cash: summary.cashBalance,
    stock: 0,
    crypto: 0,
    forex: 0,
  };
  for (const pos of enriched) {
    allocationMap[pos.category] = roundMoney((allocationMap[pos.category] ?? 0) + pos.marketValue);
  }

  return {
    summary,
    realizedPnl: Number(userRow.totalRealizedPnl),
    positions: enriched,
    allocation: [
      { name: 'Cash', value: allocationMap['Cash'] },
      { name: 'Stocks', value: allocationMap['stock'] },
      { name: 'Crypto', value: allocationMap['crypto'] },
      { name: 'Forex', value: allocationMap['forex'] },
    ].filter((a) => a.value > 0),
    levelInfo: computeLevelInfo(userRow.xp),
    xp: userRow.xp,
    streakDays: userRow.streakDays,
    startingBalance,
  };
}

export async function getUserTradeStats(userId: number) {
  const todayKey = getDateKey();
  const weekStart = new Date();
  const day = weekStart.getUTCDay() || 7;
  weekStart.setUTCDate(weekStart.getUTCDate() - (day - 1));
  weekStart.setUTCHours(0, 0, 0, 0);

  const dayStart = new Date(`${todayKey}T00:00:00Z`);

  const allTrades = await db
    .select({
      side: trades.side,
      realizedPnl: trades.realizedPnl,
      xpAwarded: trades.xpAwarded,
      createdAt: trades.createdAt,
      category: assets.category,
    })
    .from(trades)
    .innerJoin(assets, eq(trades.assetId, assets.id))
    .where(eq(trades.userId, userId));

  let todayCount = 0;
  let todayXp = 0;
  const todayCats = new Set<string>();
  let weekCount = 0;
  let weekProfitableSells = 0;
  const weekCats = new Set<string>();
  const allCats = new Set<string>();
  let allProfitableSells = 0;

  for (const t of allTrades) {
    allCats.add(t.category);
    const pnl = Number(t.realizedPnl);
    if (t.side === 'sell' && pnl > 0) allProfitableSells++;

    if (t.createdAt >= dayStart) {
      todayCount++;
      todayXp += t.xpAwarded;
      todayCats.add(t.category);
    }
    if (t.createdAt >= weekStart) {
      weekCount++;
      weekCats.add(t.category);
      if (t.side === 'sell' && pnl > 0) weekProfitableSells++;
    }
  }

  return {
    totalTrades: allTrades.length,
    todayCount,
    todayXp,
    todayCategoriesCount: todayCats.size,
    weekCount,
    weekCategoriesCount: weekCats.size,
    weekProfitableSells,
    allCategoriesCount: allCats.size,
    allProfitableSells,
  };
}

export async function getMissionProgressList(userId: number) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) return [];

  const allMissions = await db.select().from(missions).where(eq(missions.isActive, true)).orderBy(missions.kind, missions.id);
  const claims = await db.select().from(userMissionClaims).where(eq(userMissionClaims.userId, userId));
  const stats = await getUserTradeStats(userId);
  const todayKey = getDateKey();
  const weekKey = getWeekKey();

  return allMissions.map((m) => {
    const periodKey = m.kind === 'weekly' ? weekKey : todayKey;
    const claimed = claims.some((c) => c.missionId === m.id && c.periodKey === periodKey);

    let progress = 0;
    if (m.targetType === 'trades_count') {
      progress = m.kind === 'weekly' ? stats.weekCount : stats.todayCount;
    } else if (m.targetType === 'categories_count') {
      progress = m.kind === 'weekly' ? stats.weekCategoriesCount : stats.todayCategoriesCount;
    } else if (m.targetType === 'profitable_sells') {
      progress = m.kind === 'weekly' ? stats.weekProfitableSells : stats.allProfitableSells;
    } else if (m.targetType === 'login_streak') {
      progress = userRow.streakDays;
    }

    const completed = progress >= m.targetValue;
    return {
      id: m.id,
      code: m.code,
      title: m.title,
      description: m.description,
      kind: m.kind as 'daily' | 'weekly',
      targetType: m.targetType,
      targetValue: m.targetValue,
      progress: Math.min(progress, m.targetValue),
      completed,
      claimed,
      xpReward: m.xpReward,
      cashReward: Number(m.cashReward),
      periodKey,
    };
  });
}

export async function evaluateAndUnlockAchievements(userId: number) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) return [];

  const stats = await getUserTradeStats(userId);
  const allAch = await db.select().from(achievements).where(eq(achievements.isActive, true));
  const unlockedRows = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
  const unlockedSet = new Set(unlockedRows.map((u) => u.achievementId));

  const newlyUnlocked: { title: string; xpReward: number }[] = [];
  let bonusXp = 0;

  for (const ach of allAch) {
    if (unlockedSet.has(ach.id)) continue;
    let qualifies = false;
    if (ach.criteriaType === 'total_trades') qualifies = stats.totalTrades >= ach.criteriaValue;
    else if (ach.criteriaType === 'unique_categories') qualifies = stats.allCategoriesCount >= ach.criteriaValue;
    else if (ach.criteriaType === 'profitable_sells') qualifies = stats.allProfitableSells >= ach.criteriaValue;
    else if (ach.criteriaType === 'realized_pnl') qualifies = Number(userRow.totalRealizedPnl) >= ach.criteriaValue;
    else if (ach.criteriaType === 'streak_days') qualifies = userRow.streakDays >= ach.criteriaValue;
    else if (ach.criteriaType === 'level') qualifies = userRow.level >= ach.criteriaValue;

    if (qualifies) {
      await db
        .insert(userAchievements)
        .values({ userId, achievementId: ach.id })
        .onConflictDoNothing();
      await db.insert(rewardLogs).values({
        userId,
        source: 'achievement',
        description: `Unlocked achievement: ${ach.title}`,
        xpDelta: ach.xpReward,
        cashDelta: '0.00',
      });
      bonusXp += ach.xpReward;
      newlyUnlocked.push({ title: ach.title, xpReward: ach.xpReward });
    }
  }

  if (bonusXp > 0) {
    const newXp = userRow.xp + bonusXp;
    const newLevel = computeLevelInfo(newXp).level;
    await db
      .update(users)
      .set({ xp: newXp, level: newLevel, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }

  return newlyUnlocked;
}

export async function getLeaderboard() {
  const userRows = await db
    .select({
      id: users.id,
      username: users.username,
      avatarUrl: users.avatarUrl,
      avatarColor: users.avatarColor,
      cashBalance: users.cashBalance,
      xp: users.xp,
      level: users.level,
      totalRealizedPnl: users.totalRealizedPnl,
      isDemo: users.isDemo,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.isActive, true));

  const posRows = await db
    .select({
      userId: positions.userId,
      quantity: positions.quantity,
      currentPrice: assets.currentPrice,
    })
    .from(positions)
    .innerJoin(assets, eq(positions.assetId, assets.id));

  const achCounts = await db
    .select({
      userId: userAchievements.userId,
      count: sql<number>`count(*)::int`,
    })
    .from(userAchievements)
    .groupBy(userAchievements.userId);

  const holdingsByUser = new Map<number, number>();
  for (const p of posRows) {
    const val = Number(p.quantity) * Number(p.currentPrice);
    holdingsByUser.set(p.userId, (holdingsByUser.get(p.userId) ?? 0) + val);
  }
  const achMap = new Map<number, number>();
  for (const a of achCounts) {
    achMap.set(a.userId, a.count);
  }

  const startingBalance = await getNumericSetting('starting_balance', DEFAULT_STARTING_BALANCE);

  const entries = userRows
    .map((u) => {
      const portfolioValue = roundMoney(Number(u.cashBalance) + (holdingsByUser.get(u.id) ?? 0));
      const returnPct = startingBalance > 0 ? roundMoney(((portfolioValue - startingBalance) / startingBalance) * 100) : 0;
      const lvl = computeLevelInfo(u.xp);
      return {
        id: u.id,
        username: u.username,
        avatarUrl: u.avatarUrl,
        avatarColor: u.avatarColor,
        level: lvl.level,
        levelTitle: lvl.title,
        xp: u.xp,
        portfolioValue,
        returnPct,
        badgeCount: achMap.get(u.id) ?? 0,
        isDemo: u.isDemo,
      };
    })
    .sort((a, b) => b.xp - a.xp || b.portfolioValue - a.portfolioValue)
    .map((row, idx) => ({ rank: idx + 1, ...row }));

  return entries;
}

export async function getTradeConfig() {
  const [feeRate, dailyCap, startingBalance] = await Promise.all([
    getNumericSetting('trade_fee_rate', DEFAULT_TRADE_FEE_RATE),
    getNumericSetting('daily_trade_xp_cap', DEFAULT_DAILY_TRADE_XP_CAP),
    getNumericSetting('starting_balance', DEFAULT_STARTING_BALANCE),
  ]);
  return { feeRate, dailyCap, startingBalance };
}

export async function getUserXpToday(userId: number): Promise<number> {
  const dayStart = new Date(`${getDateKey()}T00:00:00Z`);
  const rows = await db
    .select({ xp: trades.xpAwarded })
    .from(trades)
    .where(and(eq(trades.userId, userId), gte(trades.createdAt, dayStart)));
  return rows.reduce((sum, r) => sum + r.xp, 0);
}

export async function getAdminOverview() {
  const [userCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const [tradeCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(trades);
  const [assetCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(assets);
  const [missionCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(missions);
  const [achCountRow] = await db.select({ count: sql<number>`count(*)::int` }).from(achievements);
  const recentTrades = await db
    .select({
      id: trades.id,
      username: users.username,
      symbol: trades.symbol,
      side: trades.side,
      quantity: trades.quantity,
      price: trades.price,
      totalValue: trades.totalValue,
      realizedPnl: trades.realizedPnl,
      createdAt: trades.createdAt,
    })
    .from(trades)
    .innerJoin(users, eq(trades.userId, users.id))
    .orderBy(desc(trades.createdAt))
    .limit(15);

  return {
    stats: {
      totalUsers: userCountRow?.count ?? 0,
      totalTrades: tradeCountRow?.count ?? 0,
      totalAssets: assetCountRow?.count ?? 0,
      totalMissions: missionCountRow?.count ?? 0,
      totalAchievements: achCountRow?.count ?? 0,
    },
    recentTrades: recentTrades.map((t) => ({
      ...t,
      quantity: Number(t.quantity),
      price: Number(t.price),
      totalValue: Number(t.totalValue),
      realizedPnl: Number(t.realizedPnl),
    })),
  };
}
