import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  achievements,
  assets,
  gameSettings,
  missions,
  positions,
  rewardLogs,
  trades,
  userAchievements,
  users,
} from './schema.ts';
import {
  generateSeedHistory,
  SEED_ACHIEVEMENTS,
  SEED_ASSETS,
  SEED_DEMO_PLAYERS,
  SEED_MISSIONS,
  SEED_SETTINGS,
} from './seedData.ts';
import { computeLevelInfo } from '../lib/gameRules.ts';

let seedPromise: Promise<void> | null = null;
let seededFlag = false;

export async function runSeed(): Promise<void> {
  // 1. Settings
  for (const s of SEED_SETTINGS) {
    await db
      .insert(gameSettings)
      .values({ key: s.key, value: s.value })
      .onConflictDoNothing({ target: gameSettings.key });
  }

  // 2. Simulated Assets
  for (const a of SEED_ASSETS) {
    const history = generateSeedHistory(a.price, a.volatility, a.category, 48);
    const high24h = Math.max(...history.map((h) => h.high));
    const low24h = Math.min(...history.map((h) => h.low));
    const openPrice = history[0].open;
    await db
      .insert(assets)
      .values({
        symbol: a.symbol,
        name: a.name,
        category: a.category,
        currentPrice: String(a.price),
        openPrice: String(openPrice),
        high24h: String(high24h),
        low24h: String(low24h),
        volatility: a.volatility,
        description: a.description,
        sector: a.sector,
        isActive: true,
        priceHistoryJson: JSON.stringify(history),
      })
      .onConflictDoNothing({ target: assets.symbol });
  }

  // 3. Missions
  for (const m of SEED_MISSIONS) {
    await db
      .insert(missions)
      .values({
        code: m.code,
        title: m.title,
        description: m.description,
        kind: m.kind,
        targetType: m.targetType,
        targetValue: m.targetValue,
        xpReward: m.xpReward,
        cashReward: m.cashReward,
        isActive: true,
      })
      .onConflictDoNothing({ target: missions.code });
  }

  // 4. Achievements
  for (const ach of SEED_ACHIEVEMENTS) {
    await db
      .insert(achievements)
      .values({
        code: ach.code,
        title: ach.title,
        description: ach.description,
        badgeIcon: ach.badgeIcon,
        xpReward: ach.xpReward,
        criteriaType: ach.criteriaType,
        criteriaValue: ach.criteriaValue,
        isActive: true,
      })
      .onConflictDoNothing({ target: achievements.code });
  }

  // 5. Demo leaderboard players (no password hash — display/demo leaderboard rows)
  const allAssets = await db.select().from(assets);
  const allAchievements = await db.select().from(achievements);
  const rqn = allAssets.find((x) => x.symbol === 'RQN');
  const nxbt = allAssets.find((x) => x.symbol === 'NXBT');

  for (const p of SEED_DEMO_PLAYERS) {
    const levelInfo = computeLevelInfo(p.xp);
    const [inserted] = await db
      .insert(users)
      .values({
        uid: p.uid,
        email: p.email,
        username: p.username,
        role: 'user',
        avatarUrl: p.avatarUrl,
        avatarColor: p.avatarColor,
        bio: p.bio,
        cashBalance: p.cashBalance,
        xp: p.xp,
        level: levelInfo.level,
        streakDays: p.streakDays,
        totalRealizedPnl: p.totalRealizedPnl,
        isDemo: true,
        isActive: true,
      })
      .onConflictDoNothing({ target: users.uid })
      .returning();

    if (inserted && allAchievements.length > 0) {
      const unlockCount = Math.min(allAchievements.length, Math.max(1, Math.floor(p.level / 2)));
      for (let i = 0; i < unlockCount; i++) {
        await db
          .insert(userAchievements)
          .values({ userId: inserted.id, achievementId: allAchievements[i].id })
          .onConflictDoNothing();
      }
    }
  }

  // 6. Public Demo Trader account (one-click demo login, clearly labeled virtual account)
  const [demoUser] = await db
    .insert(users)
    .values({
      uid: 'demo-public-trader',
      email: 'demo@requnexlabs.com',
      username: 'DemoTrader',
      role: 'user',
      avatarUrl: '/src/assets/images/trader_avatar_1_1798617433693.jpg',
      avatarColor: '#2f6bff',
      bio: 'Public sandbox account with simulated funds for exploring REQUNEX Trading Simulator.',
      cashBalance: '8755.50',
      xp: 310,
      level: computeLevelInfo(310).level,
      streakDays: 2,
      totalRealizedPnl: '142.80',
      isDemo: true,
      isActive: true,
      soundEnabled: false,
      themePreference: 'dark',
    })
    .onConflictDoNothing({ target: users.uid })
    .returning();

  if (demoUser && rqn && nxbt) {
    // Give the demo trader a couple starter holdings & sample trades so dashboard feels rich on first click
    await db
      .insert(positions)
      .values([
        { userId: demoUser.id, assetId: rqn.id, quantity: '3.000000', avgEntryPrice: '241.500000' },
        { userId: demoUser.id, assetId: nxbt.id, quantity: '0.008000', avgEntryPrice: '63500.000000' },
      ])
      .onConflictDoNothing();

    const existingTrades = await db.select().from(trades).where(eq(trades.userId, demoUser.id)).limit(1);
    if (existingTrades.length === 0) {
      await db.insert(trades).values([
        {
          userId: demoUser.id,
          assetId: rqn.id,
          symbol: rqn.symbol,
          side: 'buy',
          quantity: '3.000000',
          price: '241.500000',
          totalValue: '724.50',
          fee: '0.72',
          realizedPnl: '0.00',
          xpAwarded: 30,
        },
        {
          userId: demoUser.id,
          assetId: nxbt.id,
          symbol: nxbt.symbol,
          side: 'buy',
          quantity: '0.008000',
          price: '63500.000000',
          totalValue: '508.00',
          fee: '0.51',
          realizedPnl: '0.00',
          xpAwarded: 30,
        },
      ]);

      await db.insert(rewardLogs).values([
        {
          userId: demoUser.id,
          source: 'daily_reward',
          description: 'Day 2 login streak bonus (demo sandbox)',
          xpDelta: 45,
          cashDelta: '125.00',
        },
        {
          userId: demoUser.id,
          source: 'mission',
          description: 'Completed Daily Market Check-In',
          xpDelta: 40,
          cashDelta: '50.00',
        },
      ]);
    }

    const firstAch = allAchievements.find((a) => a.code === 'first_trade');
    if (firstAch) {
      await db
        .insert(userAchievements)
        .values({ userId: demoUser.id, achievementId: firstAch.id })
        .onConflictDoNothing();
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (seededFlag) return;
  if (!seedPromise) {
    seedPromise = runSeed()
      .then(() => {
        seededFlag = true;
      })
      .catch((err) => {
        seedPromise = null;
        throw err;
      });
  }
  await seedPromise;
}

// Allow direct CLI execution via `npm run db:seed`
const isDirectRun = typeof process !== 'undefined' && process.argv[1]?.includes('seed.ts');
if (isDirectRun) {
  import('dotenv').then(async (dotenv) => {
    dotenv.config();
    try {
      await runSeed();
      console.log('Database seeded successfully.');
      process.exit(0);
    } catch (error) {
      console.error('Seed failed:', error);
      process.exit(1);
    }
  });
}
