export interface LevelDefinition {
  level: number;
  title: string;
  minXp: number;
}

export const LEVEL_DEFINITIONS: LevelDefinition[] = [
  { level: 1, title: 'Beginner Trader', minXp: 0 },
  { level: 2, title: 'Market Explorer', minXp: 250 },
  { level: 3, title: 'Junior Trader', minXp: 600 },
  { level: 4, title: 'Skilled Trader', minXp: 1100 },
  { level: 5, title: 'Professional Trader', minXp: 1800 },
  { level: 6, title: 'Market Expert', minXp: 2700 },
  { level: 7, title: 'Trading Master', minXp: 3900 },
  { level: 8, title: 'Elite Trader', minXp: 5400 },
  { level: 9, title: 'Legendary Trader', minXp: 7200 },
  { level: 10, title: 'Trading Champion', minXp: 9500 },
];

export const DEFAULT_STARTING_BALANCE = 10000;
export const DEFAULT_TRADE_FEE_RATE = 0.001; // 0.10% simulated commission
export const DEFAULT_DAILY_TRADE_XP_CAP = 200;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;
}

export function roundPrice(value: number, category?: string): number {
  const decimals = category === 'forex' ? 4 : value < 1 ? 5 : 2;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function computeLevelInfo(xp: number): {
  level: number;
  title: string;
  currentLevelMinXp: number;
  nextLevelMinXp: number | null;
  progressPercent: number;
  xpToNext: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = LEVEL_DEFINITIONS[0];
  let next: LevelDefinition | null = LEVEL_DEFINITIONS[1];

  for (let i = 0; i < LEVEL_DEFINITIONS.length; i++) {
    if (safeXp >= LEVEL_DEFINITIONS[i].minXp) {
      current = LEVEL_DEFINITIONS[i];
      next = LEVEL_DEFINITIONS[i + 1] ?? null;
    }
  }

  if (!next) {
    return {
      level: current.level,
      title: current.title,
      currentLevelMinXp: current.minXp,
      nextLevelMinXp: null,
      progressPercent: 100,
      xpToNext: 0,
    };
  }

  const span = next.minXp - current.minXp;
  const gained = safeXp - current.minXp;
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    level: current.level,
    title: current.title,
    currentLevelMinXp: current.minXp,
    nextLevelMinXp: next.minXp,
    progressPercent,
    xpToNext: Math.max(0, next.minXp - safeXp),
  };
}

export interface BuyCalculationInput {
  cashBalance: number;
  price: number;
  quantity: number;
  existingQuantity: number;
  existingAvgEntry: number;
  feeRate?: number;
}

export interface BuyCalculationResult {
  totalCost: number;
  grossValue: number;
  fee: number;
  newCashBalance: number;
  newQuantity: number;
  newAvgEntry: number;
}

export function computeBuyOrder(input: BuyCalculationInput): BuyCalculationResult {
  const feeRate = input.feeRate ?? DEFAULT_TRADE_FEE_RATE;
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new Error('Asset price must be positive.');
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  const grossValue = roundMoney(input.price * input.quantity);
  if (grossValue < 1) {
    throw new Error('Minimum simulated order size is $1.00.');
  }
  const fee = roundMoney(grossValue * feeRate);
  const totalCost = roundMoney(grossValue + fee);

  if (totalCost > roundMoney(input.cashBalance)) {
    throw new Error('Insufficient virtual balance for this trade.');
  }

  const newQuantity = roundQuantity(input.existingQuantity + input.quantity);
  const priorBasis = input.existingQuantity * input.existingAvgEntry;
  const newAvgEntry = newQuantity > 0 ? roundQuantity((priorBasis + grossValue) / newQuantity) : input.price;

  return {
    grossValue,
    fee,
    totalCost,
    newCashBalance: roundMoney(input.cashBalance - totalCost),
    newQuantity,
    newAvgEntry,
  };
}

export interface SellCalculationInput {
  cashBalance: number;
  price: number;
  quantity: number;
  existingQuantity: number;
  existingAvgEntry: number;
  feeRate?: number;
}

export interface SellCalculationResult {
  grossProceeds: number;
  fee: number;
  netProceeds: number;
  realizedPnl: number;
  newCashBalance: number;
  remainingQuantity: number;
}

export function computeSellOrder(input: SellCalculationInput): SellCalculationResult {
  const feeRate = input.feeRate ?? DEFAULT_TRADE_FEE_RATE;
  if (!Number.isFinite(input.price) || input.price <= 0) {
    throw new Error('Asset price must be positive.');
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  if (input.quantity > input.existingQuantity + 1e-9) {
    throw new Error('Insufficient asset holdings to sell this quantity.');
  }

  const actualQty = Math.min(input.quantity, input.existingQuantity);
  const grossProceeds = roundMoney(input.price * actualQty);
  const fee = roundMoney(grossProceeds * feeRate);
  const netProceeds = roundMoney(grossProceeds - fee);
  const costBasis = roundMoney(input.existingAvgEntry * actualQty);
  const realizedPnl = roundMoney(netProceeds - costBasis);
  const remainingQuantity = roundQuantity(Math.max(0, input.existingQuantity - actualQty));

  return {
    grossProceeds,
    fee,
    netProceeds,
    realizedPnl,
    newCashBalance: roundMoney(input.cashBalance + netProceeds),
    remainingQuantity: remainingQuantity < 0.000001 ? 0 : remainingQuantity,
  };
}

export interface PositionSnapshot {
  quantity: number;
  avgEntryPrice: number;
  currentPrice: number;
}

export function computePositionMetrics(pos: PositionSnapshot): {
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
} {
  const marketValue = roundMoney(pos.quantity * pos.currentPrice);
  const costBasis = roundMoney(pos.quantity * pos.avgEntryPrice);
  const unrealizedPnl = roundMoney(marketValue - costBasis);
  const unrealizedPnlPct = costBasis > 0 ? roundMoney((unrealizedPnl / costBasis) * 100) : 0;
  return { marketValue, costBasis, unrealizedPnl, unrealizedPnlPct };
}

export function computePortfolioSummary(
  cashBalance: number,
  positions: PositionSnapshot[],
  startingBalance = DEFAULT_STARTING_BALANCE,
): {
  cashBalance: number;
  holdingsValue: number;
  totalValue: number;
  unrealizedPnl: number;
  totalReturn: number;
  totalReturnPct: number;
} {
  let holdingsValue = 0;
  let unrealizedPnl = 0;
  for (const pos of positions) {
    const metrics = computePositionMetrics(pos);
    holdingsValue += metrics.marketValue;
    unrealizedPnl += metrics.unrealizedPnl;
  }
  holdingsValue = roundMoney(holdingsValue);
  unrealizedPnl = roundMoney(unrealizedPnl);
  const totalValue = roundMoney(cashBalance + holdingsValue);
  const totalReturn = roundMoney(totalValue - startingBalance);
  const totalReturnPct = startingBalance > 0 ? roundMoney((totalReturn / startingBalance) * 100) : 0;

  return {
    cashBalance: roundMoney(cashBalance),
    holdingsValue,
    totalValue,
    unrealizedPnl,
    totalReturn,
    totalReturnPct,
  };
}

/**
 * Balanced XP award for virtual trading.
 * Rewards steady practice & learning without rewarding reckless position spamming.
 */
export function computeTradeXp(params: {
  side: 'buy' | 'sell';
  orderValue: number;
  xpEarnedToday: number;
  dailyCap?: number;
  portfolioValue: number;
  realizedPnl?: number;
}): number {
  const cap = params.dailyCap ?? DEFAULT_DAILY_TRADE_XP_CAP;
  const remaining = Math.max(0, cap - params.xpEarnedToday);
  if (remaining <= 0) return 0;

  // Base participation XP for thoughtful orders (>= $25)
  let xp = params.orderValue >= 25 ? 20 : 8;

  // Disciplined sizing bonus: allocating <= 35% of portfolio on a single order encourages diversification
  if (params.portfolioValue > 0 && params.orderValue / params.portfolioValue <= 0.35 && params.orderValue >= 50) {
    xp += 10;
  }

  // Modest reflection bonus for closing a winning position
  if (params.side === 'sell' && (params.realizedPnl ?? 0) > 0) {
    xp += 10;
  }

  return Math.min(remaining, xp);
}

export function getDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getWeekKey(date = new Date()): string {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeNextStreak(lastLoginDate: string | null, currentStreak: number, todayKey: string): number {
  if (!lastLoginDate) return 1;
  if (lastLoginDate === todayKey) return Math.max(1, currentStreak);

  const last = new Date(`${lastLoginDate}T00:00:00Z`).getTime();
  const today = new Date(`${todayKey}T00:00:00Z`).getTime();
  const diffDays = Math.round((today - last) / 86400000);

  if (diffDays === 1) return Math.max(1, currentStreak) + 1;
  return 1;
}

export function computeDailyReward(streakDays: number, baseCash = 100, baseXp = 35): {
  cashBonus: number;
  xpBonus: number;
} {
  const streakMultiplier = Math.min(7, Math.max(1, streakDays));
  return {
    cashBonus: roundMoney(baseCash + (streakMultiplier - 1) * 25),
    xpBonus: baseXp + (streakMultiplier - 1) * 10,
  };
}

export function stepSimulatedPrice(
  currentPrice: number,
  openPrice: number,
  volatility: number,
  category: string,
  randomValue = Math.random(),
): number {
  // Mean-reverting bounded random walk keeps simulated markets realistic and stable
  const drift = (openPrice - currentPrice) / Math.max(openPrice, 0.0001) * 0.025;
  const shock = (randomValue - 0.5) * 2 * volatility;
  const rawNext = currentPrice * (1 + drift + shock);
  const floor = openPrice * 0.55;
  const ceiling = openPrice * 1.65;
  const bounded = Math.min(ceiling, Math.max(floor, rawNext));
  return roundPrice(Math.max(category === 'forex' ? 0.1 : 0.05, bounded), category);
}
