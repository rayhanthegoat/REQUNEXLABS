import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  achievements,
  assets,
  gameSettings,
  missions,
  passwordResets,
  positions,
  rewardLogs,
  trades,
  userAchievements,
  userMissionClaims,
  users,
  watchlist,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import { generateSeedHistory } from './src/db/seedData.ts';
import {
  computeBuyOrder,
  computeDailyReward,
  computeLevelInfo,
  computeNextStreak,
  computeSellOrder,
  computeTradeXp,
  getDateKey,
  roundMoney,
} from './src/lib/gameRules.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  clearSessionCookie,
  getAdminPasscodeStatus,
  hashPassword,
  hashResetToken,
  requireAdmin,
  requireAuth,
  resolveAuthUser,
  setSessionCookie,
  signSessionToken,
  toSafeUser,
  verifyPassword,
  type AuthRequest,
} from './src/server/auth.ts';
import {
  evaluateAndUnlockAchievements,
  getAdminOverview,
  getLeaderboard,
  getMarketSnapshot,
  getMissionProgressList,
  getNumericSetting,
  getSettingsMap,
  getTradeConfig,
  getUserPortfolio,
  getUserXpToday,
} from './src/server/gameService.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Health endpoint (does not probe DB)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'requnex-trading-simulator' });
});

// Lazy DB seeding middleware for API routes
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path === '/downloads/project-zip') {
    next();
    return;
  }
  try {
    await ensureSeeded();
    next();
  } catch (error) {
    console.error('Database initialization failed:', error);
    res.status(503).json({ error: 'Database is currently unavailable. Please try again shortly.' });
  }
});

// Download project ZIP safely with strict path boundary check
app.get('/api/downloads/project-zip', (_req, res) => {
  const baseDir = path.resolve(process.cwd());
  const zipPath = path.resolve(baseDir, 'REQUNEXLABS-Trading-Simulator-Demo.zip');
  if (!zipPath.startsWith(baseDir + path.sep) || !fs.existsSync(zipPath)) {
    res.status(404).json({ error: 'Project archive is not built yet.' });
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="REQUNEXLABS-Trading-Simulator-Demo.zip"');
  res.sendFile(zipPath);
});

// ------------------ AUTH ROUTES ------------------

const registerSchema = z.object({
  email: z.string().trim().email().max(180),
  username: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, underscores, dots, and hyphens.'),
  password: z.string().min(8).max(128),
  remember: z.boolean().optional(),
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { username, password, remember } = parsed.data;

    const existingEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existingEmail.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const existingUsername = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (existingUsername.length > 0) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const startingBalance = await getNumericSetting('starting_balance', 10000);
    const todayKey = getDateKey();
    const colors = ['#2f6bff', '#7c4dff', '#0ea5e9', '#10b981', '#6366f1'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    const [created] = await db
      .insert(users)
      .values({
        uid: `local:${crypto.randomUUID()}`,
        email,
        username,
        passwordHash: hashPassword(password),
        role: 'user',
        avatarColor,
        cashBalance: String(roundMoney(startingBalance)),
        xp: 0,
        level: 1,
        streakDays: 1,
        lastLoginDate: todayKey,
        isDemo: false,
        isActive: true,
        soundEnabled: false,
        themePreference: 'dark',
      })
      .returning();

    const token = signSessionToken(created.id, created.role, Boolean(remember));
    setSessionCookie(res, token, Boolean(remember));
    res.status(201).json({ token, user: toSafeUser(created) });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Could not create account.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  remember: z.boolean().optional(),
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const [userRow] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!userRow || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!userRow.isActive) {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }

    const todayKey = getDateKey();
    const nextStreak = computeNextStreak(userRow.lastLoginDate, userRow.streakDays, todayKey);
    const [updated] = await db
      .update(users)
      .set({ streakDays: nextStreak, lastLoginDate: todayKey, updatedAt: new Date() })
      .where(eq(users.id, userRow.id))
      .returning();

    const token = signSessionToken(updated.id, updated.role, Boolean(parsed.data.remember));
    setSessionCookie(res, token, Boolean(parsed.data.remember));
    res.json({ token, user: toSafeUser(updated) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

// Real Google Sign-In via Firebase ID Token
app.post('/api/auth/google', async (req, res) => {
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Missing Google sign-in token.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email ?? '').toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Google account did not supply an email address.' });
      return;
    }

    const configuredAdminEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase() || '';
    const isAutoAdmin = Boolean(configuredAdminEmail && email === configuredAdminEmail);
    const todayKey = getDateKey();

    let [existing] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (!existing) {
      [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    }

    if (existing) {
      if (!existing.isActive) {
        res.status(403).json({ error: 'This account has been suspended.' });
        return;
      }
      const nextStreak = computeNextStreak(existing.lastLoginDate, existing.streakDays, todayKey);
      const [updated] = await db
        .update(users)
        .set({
          uid: decoded.uid,
          role: isAutoAdmin ? 'admin' : existing.role,
          avatarUrl: existing.avatarUrl || decoded.picture || null,
          streakDays: nextStreak,
          lastLoginDate: todayKey,
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing.id))
        .returning();

      const token = signSessionToken(updated.id, updated.role, true);
      setSessionCookie(res, token, true);
      res.json({ token, user: toSafeUser(updated) });
      return;
    }

    const baseName = (decoded.name || email.split('@')[0] || 'Trader')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 16) || 'Trader';
    const uniqueUsername = `${baseName}_${Math.floor(100 + Math.random() * 900)}`;
    const startingBalance = await getNumericSetting('starting_balance', 10000);

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        username: uniqueUsername,
        role: isAutoAdmin ? 'admin' : 'user',
        avatarUrl: decoded.picture || null,
        avatarColor: '#2f6bff',
        cashBalance: String(roundMoney(startingBalance)),
        xp: 0,
        level: 1,
        streakDays: 1,
        lastLoginDate: todayKey,
        isDemo: false,
        isActive: true,
      })
      .returning();

    const token = signSessionToken(created.id, created.role, true);
    setSessionCookie(res, token, true);
    res.status(201).json({ token, user: toSafeUser(created) });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(401).json({ error: 'Unable to verify Google sign-in token.' });
  }
});

// Clearly-labeled public demo sandbox login
app.post('/api/auth/demo-login', async (_req, res) => {
  try {
    const [demoUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, 'demo-public-trader'))
      .limit(1);
    if (!demoUser) {
      res.status(404).json({ error: 'Demo sandbox account is not initialized.' });
      return;
    }
    const todayKey = getDateKey();
    const nextStreak = computeNextStreak(demoUser.lastLoginDate, demoUser.streakDays, todayKey);
    const [updated] = await db
      .update(users)
      .set({ streakDays: nextStreak, lastLoginDate: todayKey, updatedAt: new Date() })
      .where(eq(users.id, demoUser.id))
      .returning();

    const token = signSessionToken(updated.id, updated.role, false);
    setSessionCookie(res, token, false);
    res.json({ token, user: toSafeUser(updated) });
  } catch (error) {
    console.error('Demo login error:', error);
    res.status(500).json({ error: 'Failed to launch demo sandbox.' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const { user } = await resolveAuthUser(req);
    const adminStatus = await getAdminPasscodeStatus();
    if (!user) {
      res.json({ user: null, adminStatus });
      return;
    }
    res.json({ user, levelInfo: computeLevelInfo(user.xp), adminStatus });
  } catch (error) {
    console.error('Session check error:', error);
    res.status(500).json({ error: 'Unable to load session.' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const parsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const [userRow] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (userRow && userRow.passwordHash) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = hashResetToken(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await db.insert(passwordResets).values({ userId: userRow.id, tokenHash, expiresAt });
    }
    const smtpConfigured = Boolean(process.env['SMTP_HOST']?.trim());
    res.json({
      ok: true,
      smtpConfigured,
      message: smtpConfigured
        ? 'If an email/password account matches, a reset link has been queued for delivery.'
        : 'Reset request logged securely. In this demo environment, outbound email delivery requires configuring SMTP credentials documented in .env.example.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Could not process reset request.' });
  }
});

// First-run admin claim / passcode elevation (never hardcoded passwords)
app.post('/api/auth/admin-access', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = z.object({ passcode: z.string().min(8).max(128) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Passcode must be at least 8 characters.' });
      return;
    }
    const passcode = parsed.data.passcode;
    const envPasscode = process.env['ADMIN_PASSCODE']?.trim();

    if (envPasscode) {
      const providedBuf = Buffer.from(passcode);
      const expectedBuf = Buffer.from(envPasscode);
      if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
        res.status(403).json({ error: 'Incorrect administrator passcode.' });
        return;
      }
    } else {
      const [existingClaim] = await db
        .select()
        .from(gameSettings)
        .where(eq(gameSettings.key, 'admin_passcode_hash'))
        .limit(1);

      if (!existingClaim) {
        // Atomic first-run claim lock
        const claimedHash = hashPassword(passcode);
        const inserted = await db
          .insert(gameSettings)
          .values({ key: 'admin_passcode_hash', value: claimedHash })
          .onConflictDoNothing({ target: gameSettings.key })
          .returning();
        if (inserted.length === 0) {
          res.status(409).json({ error: 'Admin passcode was already claimed. Enter the claimed passcode.' });
          return;
        }
      } else if (!verifyPassword(passcode, existingClaim.value)) {
        res.status(403).json({ error: 'Incorrect administrator passcode.' });
        return;
      }
    }

    const [updated] = await db
      .update(users)
      .set({ role: 'admin', updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    const token = signSessionToken(updated.id, updated.role, true);
    setSessionCookie(res, token, true);
    res.json({ token, user: toSafeUser(updated) });
  } catch (error) {
    console.error('Admin access error:', error);
    res.status(500).json({ error: 'Unable to update administrator access.' });
  }
});

// ------------------ PROFILE & PREFERENCES ------------------

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      username: z
        .string()
        .trim()
        .min(3)
        .max(24)
        .regex(/^[a-zA-Z0-9_.-]+$/)
        .optional(),
      bio: z.string().trim().max(240).optional(),
      avatarUrl: z
        .string()
        .trim()
        .max(300)
        .nullable()
        .optional()
        .refine(
          (val) =>
            !val ||
            val.startsWith('/src/assets/images/') ||
            val.startsWith('https://') ||
            val.startsWith('http://'),
          'Avatar URL must be a valid http(s) or local asset path.',
        ),
      avatarColor: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
      return;
    }

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.username && parsed.data.username !== req.authUser!.username) {
      const taken = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, parsed.data.username))
        .limit(1);
      if (taken.length > 0) {
        res.status(409).json({ error: 'That username is already in use.' });
        return;
      }
      updates.username = parsed.data.username;
    }
    if (parsed.data.bio !== undefined) updates.bio = parsed.data.bio;
    if (parsed.data.avatarUrl !== undefined) updates.avatarUrl = parsed.data.avatarUrl;
    if (parsed.data.avatarColor !== undefined) updates.avatarColor = parsed.data.avatarColor;

    const [updated] = await db.update(users).set(updates).where(eq(users.id, req.authUser!.id)).returning();
    res.json({ user: toSafeUser(updated) });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

app.patch('/api/settings/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      soundEnabled: z.boolean().optional(),
      themePreference: z.enum(['dark', 'light']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preferences.' });
      return;
    }
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.soundEnabled !== undefined) updates.soundEnabled = parsed.data.soundEnabled;
    if (parsed.data.themePreference !== undefined) updates.themePreference = parsed.data.themePreference;

    const [updated] = await db.update(users).set(updates).where(eq(users.id, req.authUser!.id)).returning();
    res.json({ user: toSafeUser(updated) });
  } catch (error) {
    console.error('Preferences error:', error);
    res.status(500).json({ error: 'Could not save preferences.' });
  }
});

// ------------------ MARKET ROUTES ------------------

app.get('/api/market', async (req, res) => {
  try {
    const { user } = await resolveAuthUser(req);
    const items = await getMarketSnapshot(user?.id);
    const settings = await getSettingsMap();
    res.json({
      assets: items,
      simulatedNotice: 'Simulated market prices for virtual trading education only.',
      tradeFeeRate: Number(settings['trade_fee_rate'] ?? 0.001),
      maintenanceBanner: settings['maintenance_banner'] ?? '',
    });
  } catch (error) {
    console.error('Market error:', error);
    res.status(500).json({ error: 'Failed to load simulated market data.' });
  }
});

app.post('/api/watchlist/:assetId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assetId = Number(req.params.assetId);
    if (!Number.isInteger(assetId) || assetId <= 0) {
      res.status(400).json({ error: 'Invalid asset ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(watchlist)
      .where(and(eq(watchlist.userId, req.authUser!.id), eq(watchlist.assetId, assetId)))
      .limit(1);

    if (existing.length > 0) {
      await db.delete(watchlist).where(eq(watchlist.id, existing[0].id));
      res.json({ watched: false });
      return;
    }
    await db.insert(watchlist).values({ userId: req.authUser!.id, assetId });
    res.json({ watched: true });
  } catch (error) {
    console.error('Watchlist error:', error);
    res.status(500).json({ error: 'Could not update watchlist.' });
  }
});

// ------------------ TRADING & PORTFOLIO ------------------

app.get('/api/portfolio', requireAuth, async (req: AuthRequest, res) => {
  try {
    const data = await getUserPortfolio(req.authUser!.id);
    res.json(data);
  } catch (error) {
    console.error('Portfolio error:', error);
    res.status(500).json({ error: 'Could not load portfolio.' });
  }
});

app.get('/api/trades', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: trades.id,
        assetId: trades.assetId,
        symbol: trades.symbol,
        side: trades.side,
        quantity: trades.quantity,
        price: trades.price,
        totalValue: trades.totalValue,
        fee: trades.fee,
        realizedPnl: trades.realizedPnl,
        xpAwarded: trades.xpAwarded,
        createdAt: trades.createdAt,
        assetName: assets.name,
        category: assets.category,
      })
      .from(trades)
      .innerJoin(assets, eq(trades.assetId, assets.id))
      .where(eq(trades.userId, req.authUser!.id))
      .orderBy(desc(trades.createdAt))
      .limit(150);

    res.json({
      trades: rows.map((r) => ({
        ...r,
        quantity: Number(r.quantity),
        price: Number(r.price),
        totalValue: Number(r.totalValue),
        fee: Number(r.fee),
        realizedPnl: Number(r.realizedPnl),
      })),
    });
  } catch (error) {
    console.error('Trades list error:', error);
    res.status(500).json({ error: 'Could not load trading history.' });
  }
});

const tradeOrderSchema = z.object({
  assetId: z.number().int().positive(),
  side: z.enum(['buy', 'sell']),
  quantity: z.number().positive().max(1_000_000),
});

app.post('/api/trades', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = tradeOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trade order payload.' });
      return;
    }

    const userId = req.authUser!.id;
    const { assetId, side, quantity } = parsed.data;
    const { feeRate, dailyCap, startingBalance } = await getTradeConfig();
    const xpToday = await getUserXpToday(userId);

    const txResult = await db.transaction(async (tx) => {
      // Lock user row to prevent concurrent balance manipulation
      const [userRow] = await tx
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .for('update');
      if (!userRow) throw new Error('Account not found.');

      const [assetRow] = await tx
        .select()
        .from(assets)
        .where(and(eq(assets.id, assetId), eq(assets.isActive, true)))
        .limit(1);
      if (!assetRow) throw new Error('Selected asset is unavailable.');

      const price = Number(assetRow.currentPrice);
      const cashBalance = Number(userRow.cashBalance);
      const priorLevel = computeLevelInfo(userRow.xp).level;

      const [posRow] = await tx
        .select()
        .from(positions)
        .where(and(eq(positions.userId, userId), eq(positions.assetId, assetId)))
        .for('update');

      const existingQty = posRow ? Number(posRow.quantity) : 0;
      const existingAvg = posRow ? Number(posRow.avgEntryPrice) : 0;

      // Approximate current portfolio value for balanced sizing XP check
      const userPositions = await tx
        .select({ quantity: positions.quantity, currentPrice: assets.currentPrice })
        .from(positions)
        .innerJoin(assets, eq(positions.assetId, assets.id))
        .where(eq(positions.userId, userId));
      const holdingsVal = userPositions.reduce((s, p) => s + Number(p.quantity) * Number(p.currentPrice), 0);
      const portfolioVal = Math.max(startingBalance * 0.25, cashBalance + holdingsVal);

      let newCashBalance = cashBalance;
      let totalValue = 0;
      let fee = 0;
      let realizedPnl = 0;
      let executedQty = quantity;

      if (side === 'buy') {
        const calc = computeBuyOrder({
          cashBalance,
          price,
          quantity,
          existingQuantity: existingQty,
          existingAvgEntry: existingAvg,
          feeRate,
        });
        newCashBalance = calc.newCashBalance;
        totalValue = calc.grossValue;
        fee = calc.fee;

        if (posRow) {
          await tx
            .update(positions)
            .set({
              quantity: String(calc.newQuantity),
              avgEntryPrice: String(calc.newAvgEntry),
              updatedAt: new Date(),
            })
            .where(eq(positions.id, posRow.id));
        } else {
          await tx.insert(positions).values({
            userId,
            assetId,
            quantity: String(calc.newQuantity),
            avgEntryPrice: String(calc.newAvgEntry),
          });
        }
      } else {
        const calc = computeSellOrder({
          cashBalance,
          price,
          quantity,
          existingQuantity: existingQty,
          existingAvgEntry: existingAvg,
          feeRate,
        });
        newCashBalance = calc.newCashBalance;
        totalValue = calc.grossProceeds;
        fee = calc.fee;
        realizedPnl = calc.realizedPnl;
        executedQty = Math.min(quantity, existingQty);

        if (calc.remainingQuantity <= 0 && posRow) {
          await tx.delete(positions).where(eq(positions.id, posRow.id));
        } else if (posRow) {
          await tx
            .update(positions)
            .set({ quantity: String(calc.remainingQuantity), updatedAt: new Date() })
            .where(eq(positions.id, posRow.id));
        }
      }

      const xpAwarded = computeTradeXp({
        side,
        orderValue: totalValue,
        xpEarnedToday: xpToday,
        dailyCap,
        portfolioValue: portfolioVal,
        realizedPnl,
      });

      const nextXp = userRow.xp + xpAwarded;
      const nextLevelInfo = computeLevelInfo(nextXp);
      const nextRealizedPnl = roundMoney(Number(userRow.totalRealizedPnl) + realizedPnl);

      const [updatedUser] = await tx
        .update(users)
        .set({
          cashBalance: String(newCashBalance),
          xp: nextXp,
          level: nextLevelInfo.level,
          totalRealizedPnl: String(nextRealizedPnl),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      const [tradeRow] = await tx
        .insert(trades)
        .values({
          userId,
          assetId,
          symbol: assetRow.symbol,
          side,
          quantity: String(executedQty),
          price: String(price),
          totalValue: String(totalValue),
          fee: String(fee),
          realizedPnl: String(realizedPnl),
          xpAwarded,
        })
        .returning();

      if (xpAwarded > 0) {
        await tx.insert(rewardLogs).values({
          userId,
          source: 'trade_xp',
          description: `${side === 'buy' ? 'Bought' : 'Sold'} ${assetRow.symbol} (simulated order)`,
          xpDelta: xpAwarded,
          cashDelta: '0.00',
        });
      }

      return {
        trade: {
          ...tradeRow,
          quantity: Number(tradeRow.quantity),
          price: Number(tradeRow.price),
          totalValue: Number(tradeRow.totalValue),
          fee: Number(tradeRow.fee),
          realizedPnl: Number(tradeRow.realizedPnl),
        },
        user: toSafeUser(updatedUser),
        leveledUp: nextLevelInfo.level > priorLevel,
        newLevel: nextLevelInfo.level,
        newLevelTitle: nextLevelInfo.title,
      };
    });

    const unlockedAchievements = await evaluateAndUnlockAchievements(userId);
    const portfolio = await getUserPortfolio(userId);
    const [freshUser] = await db.select().from(users).where(eq(users.id, userId)).limit(1);

    res.status(201).json({
      ...txResult,
      user: freshUser ? toSafeUser(freshUser) : txResult.user,
      unlockedAchievements,
      portfolio,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Trade execution failed.';
    if (
      msg.includes('Insufficient') ||
      msg.includes('Minimum') ||
      msg.includes('greater than zero') ||
      msg.includes('unavailable')
    ) {
      res.status(400).json({ error: msg });
      return;
    }
    console.error('Trade error:', error);
    res.status(500).json({ error: 'Unable to execute simulated trade right now.' });
  }
});

// ------------------ GAMIFICATION ROUTES ------------------

app.get('/api/missions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const list = await getMissionProgressList(req.authUser!.id);
    res.json({ missions: list });
  } catch (error) {
    console.error('Missions error:', error);
    res.status(500).json({ error: 'Failed to load missions.' });
  }
});

app.post('/api/missions/:id/claim', requireAuth, async (req: AuthRequest, res) => {
  try {
    const missionId = Number(req.params.id);
    if (!Number.isInteger(missionId) || missionId <= 0) {
      res.status(400).json({ error: 'Invalid mission ID.' });
      return;
    }
    const userId = req.authUser!.id;
    const list = await getMissionProgressList(userId);
    const target = list.find((m) => m.id === missionId);
    if (!target) {
      res.status(404).json({ error: 'Mission not found.' });
      return;
    }
    if (!target.completed) {
      res.status(400).json({ error: 'Complete this mission before claiming its reward.' });
      return;
    }
    if (target.claimed) {
      res.status(409).json({ error: 'Mission reward already claimed for this period.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(userMissionClaims)
        .values({ userId, missionId, periodKey: target.periodKey })
        .onConflictDoNothing()
        .returning();
      if (inserted.length === 0) throw new Error('ALREADY_CLAIMED');

      const [userRow] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
      const prevLevel = userRow.level;
      const nextXp = userRow.xp + target.xpReward;
      const nextLevel = computeLevelInfo(nextXp).level;
      const nextCash = roundMoney(Number(userRow.cashBalance) + target.cashReward);

      const [updated] = await tx
        .update(users)
        .set({ xp: nextXp, level: nextLevel, cashBalance: String(nextCash), updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();

      await tx.insert(rewardLogs).values({
        userId,
        source: 'mission',
        description: `Completed mission: ${target.title}`,
        xpDelta: target.xpReward,
        cashDelta: String(target.cashReward),
      });

      return { user: toSafeUser(updated), leveledUp: nextLevel > prevLevel };
    });

    const unlocked = await evaluateAndUnlockAchievements(userId);
    res.json({ ...result, unlockedAchievements: unlocked });
  } catch (error) {
    if (error instanceof Error && error.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Mission reward already claimed.' });
      return;
    }
    console.error('Claim mission error:', error);
    res.status(500).json({ error: 'Could not claim mission reward.' });
  }
});

app.post('/api/rewards/daily', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const todayKey = getDateKey();
    const baseCash = await getNumericSetting('daily_reward_base_cash', 100);
    const baseXp = await getNumericSetting('daily_reward_base_xp', 35);

    const result = await db.transaction(async (tx) => {
      const [userRow] = await tx.select().from(users).where(eq(users.id, userId)).for('update');
      if (userRow.lastDailyRewardDate === todayKey) {
        throw new Error('ALREADY_CLAIMED');
      }

      const nextStreak = computeNextStreak(userRow.lastLoginDate, userRow.streakDays, todayKey);
      const reward = computeDailyReward(nextStreak, baseCash, baseXp);
      const prevLevel = userRow.level;
      const nextXp = userRow.xp + reward.xpBonus;
      const nextLevel = computeLevelInfo(nextXp).level;
      const nextCash = roundMoney(Number(userRow.cashBalance) + reward.cashBonus);

      const [updated] = await tx
        .update(users)
        .set({
          cashBalance: String(nextCash),
          xp: nextXp,
          level: nextLevel,
          streakDays: nextStreak,
          lastLoginDate: todayKey,
          lastDailyRewardDate: todayKey,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      await tx.insert(rewardLogs).values({
        userId,
        source: 'daily_reward',
        description: `Day ${nextStreak} daily login bonus`,
        xpDelta: reward.xpBonus,
        cashDelta: String(reward.cashBonus),
      });

      return {
        user: toSafeUser(updated),
        reward,
        leveledUp: nextLevel > prevLevel,
      };
    });

    const unlocked = await evaluateAndUnlockAchievements(userId);
    res.json({ ...result, unlockedAchievements: unlocked });
  } catch (error) {
    if (error instanceof Error && error.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Daily login reward already claimed today.' });
      return;
    }
    console.error('Daily reward error:', error);
    res.status(500).json({ error: 'Could not claim daily reward.' });
  }
});

app.get('/api/achievements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const allAch = await db.select().from(achievements).where(eq(achievements.isActive, true)).orderBy(achievements.id);
    const unlocked = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
    const unlockMap = new Map(unlocked.map((u) => [u.achievementId, u.unlockedAt]));

    res.json({
      achievements: allAch.map((a) => ({
        ...a,
        unlocked: unlockMap.has(a.id),
        unlockedAt: unlockMap.get(a.id) ?? null,
      })),
    });
  } catch (error) {
    console.error('Achievements error:', error);
    res.status(500).json({ error: 'Failed to load achievements.' });
  }
});

app.get('/api/rewards/history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(rewardLogs)
      .where(eq(rewardLogs.userId, req.authUser!.id))
      .orderBy(desc(rewardLogs.createdAt))
      .limit(60);
    res.json({
      rewards: rows.map((r) => ({
        ...r,
        cashDelta: Number(r.cashDelta),
      })),
    });
  } catch (error) {
    console.error('Reward history error:', error);
    res.status(500).json({ error: 'Failed to load reward history.' });
  }
});

app.get('/api/leaderboard', async (_req, res) => {
  try {
    const rows = await getLeaderboard();
    res.json({ leaderboard: rows });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
});

// ------------------ ADMIN ROUTES (RBAC PROTECTED) ------------------

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  try {
    const [overview, settings] = await Promise.all([getAdminOverview(), getSettingsMap()]);
    res.json({ ...overview, settings });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    const rows = await db.select().from(users).orderBy(desc(users.createdAt));
    res.json({ users: rows.map(toSafeUser) });
  } catch (error) {
    console.error('Admin users error:', error);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

app.patch('/api/admin/users/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      role: z.enum(['user', 'admin']).optional(),
      isActive: z.boolean().optional(),
      cashBalance: z.number().min(0).max(1_000_000_000).optional(),
      xp: z.number().int().min(0).max(1_000_000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid user update request.' });
      return;
    }
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.role !== undefined) updates.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.cashBalance !== undefined) updates.cashBalance = String(roundMoney(parsed.data.cashBalance));
    if (parsed.data.xp !== undefined) {
      updates.xp = parsed.data.xp;
      updates.level = computeLevelInfo(parsed.data.xp).level;
    }
    const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: toSafeUser(updated) });
  } catch (error) {
    console.error('Admin user update error:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

app.post('/api/admin/assets', requireAdmin, async (req, res) => {
  try {
    const schema = z.object({
      symbol: z.string().trim().min(2).max(10).toUpperCase(),
      name: z.string().trim().min(2).max(60),
      category: z.enum(['stock', 'crypto', 'forex']),
      price: z.number().positive(),
      volatility: z.number().min(0.001).max(0.12),
      sector: z.string().trim().min(2).max(40),
      description: z.string().trim().min(4).max(240),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid asset payload.' });
      return;
    }
    const history = generateSeedHistory(parsed.data.price, parsed.data.volatility, parsed.data.category, 48);
    const [created] = await db
      .insert(assets)
      .values({
        symbol: parsed.data.symbol,
        name: parsed.data.name,
        category: parsed.data.category,
        currentPrice: String(parsed.data.price),
        openPrice: String(history[0].open),
        high24h: String(Math.max(...history.map((h) => h.high))),
        low24h: String(Math.min(...history.map((h) => h.low))),
        volatility: parsed.data.volatility,
        sector: parsed.data.sector,
        description: parsed.data.description,
        isActive: true,
        priceHistoryJson: JSON.stringify(history),
      })
      .returning();
    res.status(201).json({ asset: created });
  } catch (error) {
    console.error('Admin create asset error:', error);
    res.status(500).json({ error: 'Could not create asset (symbol may already exist).' });
  }
});

app.patch('/api/admin/assets/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      currentPrice: z.number().positive().optional(),
      volatility: z.number().min(0.001).max(0.15).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid asset update.' });
      return;
    }
    const updates: Partial<typeof assets.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.currentPrice !== undefined) updates.currentPrice = String(parsed.data.currentPrice);
    if (parsed.data.volatility !== undefined) updates.volatility = parsed.data.volatility;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    const [updated] = await db.update(assets).set(updates).where(eq(assets.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }
    res.json({ asset: updated });
  } catch (error) {
    console.error('Admin update asset error:', error);
    res.status(500).json({ error: 'Could not update asset.' });
  }
});

app.get('/api/admin/assets', requireAdmin, async (_req, res) => {
  const rows = await db.select().from(assets).orderBy(assets.category, assets.symbol);
  res.json({
    assets: rows.map((a) => ({
      id: a.id,
      symbol: a.symbol,
      name: a.name,
      category: a.category,
      currentPrice: Number(a.currentPrice),
      volatility: a.volatility,
      sector: a.sector,
      isActive: a.isActive,
    })),
  });
});

app.get('/api/admin/missions', requireAdmin, async (_req, res) => {
  const mRows = await db.select().from(missions).orderBy(missions.id);
  const aRows = await db.select().from(achievements).orderBy(achievements.id);
  res.json({
    missions: mRows.map((m) => ({ ...m, cashReward: Number(m.cashReward) })),
    achievements: aRows,
  });
});

app.patch('/api/admin/missions/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      xpReward: z.number().int().min(0).max(5000).optional(),
      cashReward: z.number().min(0).max(50000).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid mission update.' });
      return;
    }
    const updates: Partial<typeof missions.$inferInsert> = {};
    if (parsed.data.xpReward !== undefined) updates.xpReward = parsed.data.xpReward;
    if (parsed.data.cashReward !== undefined) updates.cashReward = String(roundMoney(parsed.data.cashReward));
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    const [updated] = await db.update(missions).set(updates).where(eq(missions.id, id)).returning();
    res.json({ mission: updated });
  } catch (error) {
    console.error('Admin mission update error:', error);
    res.status(500).json({ error: 'Could not update mission.' });
  }
});

app.patch('/api/admin/achievements/:id', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      xpReward: z.number().int().min(0).max(5000).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid achievement update.' });
      return;
    }
    const updates: Partial<typeof achievements.$inferInsert> = {};
    if (parsed.data.xpReward !== undefined) updates.xpReward = parsed.data.xpReward;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    const [updated] = await db.update(achievements).set(updates).where(eq(achievements.id, id)).returning();
    res.json({ achievement: updated });
  } catch (error) {
    console.error('Admin achievement update error:', error);
    res.status(500).json({ error: 'Could not update achievement.' });
  }
});

app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const allowedKeys = new Set([
      'starting_balance',
      'trade_fee_rate',
      'daily_reward_base_cash',
      'daily_reward_base_xp',
      'daily_trade_xp_cap',
      'simulation_paused',
      'maintenance_banner',
    ]);
    const body = req.body as Record<string, unknown>;
    for (const [k, v] of Object.entries(body)) {
      if (!allowedKeys.has(k)) continue;
      const strVal = String(v).slice(0, 200);
      await db
        .insert(gameSettings)
        .values({ key: k, value: strVal, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: gameSettings.key,
          set: { value: strVal, updatedAt: new Date() },
        });
    }
    res.json({ settings: await getSettingsMap() });
  } catch (error) {
    console.error('Admin settings error:', error);
    res.status(500).json({ error: 'Could not save settings.' });
  }
});

// Secure admin-only JSON database backup export (strips password hashes & secrets)
app.get('/api/admin/backup', requireAdmin, async (_req, res) => {
  try {
    const [
      allUsers,
      allAssets,
      allPositions,
      allTrades,
      allMissions,
      allAchievements,
      allUserAch,
      allRewards,
      allSettings,
    ] = await Promise.all([
      db.select().from(users),
      db.select().from(assets),
      db.select().from(positions),
      db.select().from(trades),
      db.select().from(missions),
      db.select().from(achievements),
      db.select().from(userAchievements),
      db.select().from(rewardLogs),
      db.select().from(gameSettings),
    ]);

    const backup = {
      exportedAt: new Date().toISOString(),
      platform: 'REQUNEX Trading Simulator',
      version: 1,
      tables: {
        users: allUsers.map((u) => ({ ...u, passwordHash: null })),
        assets: allAssets,
        positions: allPositions,
        trades: allTrades,
        missions: allMissions,
        achievements: allAchievements,
        userAchievements: allUserAch,
        rewardLogs: allRewards,
        gameSettings: allSettings.filter((s) => s.key !== 'admin_passcode_hash'),
      },
    };

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="requnex-backup-${stamp}.json"`);
    res.send(JSON.stringify(backup, null, 2));
  } catch (error) {
    console.error('Backup export error:', error);
    res.status(500).json({ error: 'Failed to generate database backup.' });
  }
});

// Validate & restore safe game settings / assets from an admin backup file
app.post('/api/admin/restore', requireAdmin, async (req, res) => {
  try {
    const settingsArr = req.body?.tables?.gameSettings;
    if (!Array.isArray(settingsArr)) {
      res.status(400).json({ error: 'Invalid backup format: missing tables.gameSettings array.' });
      return;
    }
    const allowedKeys = new Set([
      'starting_balance',
      'trade_fee_rate',
      'daily_reward_base_cash',
      'daily_reward_base_xp',
      'daily_trade_xp_cap',
      'simulation_paused',
      'maintenance_banner',
    ]);
    let restoredSettings = 0;
    for (const item of settingsArr) {
      if (item && typeof item.key === 'string' && allowedKeys.has(item.key)) {
        await db
          .insert(gameSettings)
          .values({ key: item.key, value: String(item.value ?? '').slice(0, 200), updatedAt: new Date() })
          .onConflictDoUpdate({
            target: gameSettings.key,
            set: { value: String(item.value ?? '').slice(0, 200), updatedAt: new Date() },
          });
        restoredSettings++;
      }
    }
    res.json({ ok: true, restoredSettings });
  } catch (error) {
    console.error('Restore error:', error);
    res.status(500).json({ error: 'Backup restore failed.' });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const port = Number(process.env['PORT'] ?? 3000);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`REQUNEX Trading Simulator server listening on http://localhost:${port}`);
  });
}

void startServer();
