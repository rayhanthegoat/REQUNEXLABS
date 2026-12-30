export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  username: string;
  role: 'user' | 'admin';
  avatarUrl: string | null;
  avatarColor: string;
  bio: string;
  cashBalance: number;
  xp: number;
  level: number;
  streakDays: number;
  lastLoginDate: string | null;
  lastDailyRewardDate: string | null;
  totalRealizedPnl: number;
  isActive: boolean;
  isDemo: boolean;
  soundEnabled: boolean;
  themePreference: string;
  createdAt: string;
}

export interface LevelInfo {
  level: number;
  title: string;
  currentLevelMinXp: number;
  nextLevelMinXp: number | null;
  progressPercent: number;
  xpToNext: number;
}

export interface PricePoint {
  t: number;
  label: string;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

export interface MarketAsset {
  id: number;
  symbol: string;
  name: string;
  category: 'stock' | 'crypto' | 'forex';
  currentPrice: number;
  openPrice: number;
  high24h: number;
  low24h: number;
  changeAbs: number;
  changePct: number;
  volatility: number;
  sector: string;
  description: string;
  watched: boolean;
  history: PricePoint[];
  updatedAt: string;
}

export interface PortfolioPosition {
  id: number;
  assetId: number;
  symbol: string;
  name: string;
  category: 'stock' | 'crypto' | 'forex';
  sector: string;
  quantity: number;
  avgEntryPrice: number;
  currentPrice: number;
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
}

export interface PortfolioData {
  summary: {
    cashBalance: number;
    holdingsValue: number;
    totalValue: number;
    unrealizedPnl: number;
    totalReturn: number;
    totalReturnPct: number;
  };
  realizedPnl: number;
  positions: PortfolioPosition[];
  allocation: { name: string; value: number }[];
  levelInfo: LevelInfo;
  xp: number;
  streakDays: number;
  startingBalance: number;
}

export interface TradeRecord {
  id: number;
  assetId: number;
  symbol: string;
  assetName?: string;
  category?: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  totalValue: number;
  fee: number;
  realizedPnl: number;
  xpAwarded: number;
  createdAt: string;
}

export interface MissionItem {
  id: number;
  code: string;
  title: string;
  description: string;
  kind: 'daily' | 'weekly';
  targetType: string;
  targetValue: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  xpReward: number;
  cashReward: number;
  periodKey: string;
}

export interface AchievementItem {
  id: number;
  code: string;
  title: string;
  description: string;
  badgeIcon: string;
  xpReward: number;
  criteriaType: string;
  criteriaValue: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface RewardLogItem {
  id: number;
  source: string;
  description: string;
  xpDelta: number;
  cashDelta: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: number;
  username: string;
  avatarUrl: string | null;
  avatarColor: string;
  level: number;
  levelTitle: string;
  xp: number;
  portfolioValue: number;
  returnPct: number;
  badgeCount: number;
  isDemo: boolean;
}

export interface AdminStatus {
  envConfigured: boolean;
  claimed: boolean;
}
