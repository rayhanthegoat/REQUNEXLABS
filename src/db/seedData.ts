import { roundPrice } from '../lib/gameRules.ts';

export interface HistoryPoint {
  t: number;
  label: string;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

export function generateSeedHistory(basePrice: number, volatility: number, category: string, points = 48): HistoryPoint[] {
  const history: HistoryPoint[] = [];
  const now = Date.now();
  let cursor = basePrice * (0.94 + Math.random() * 0.08);
  const stepMs = 30 * 60 * 1000;

  for (let i = points - 1; i >= 0; i--) {
    const t = now - i * stepMs;
    const d = new Date(t);
    const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const open = cursor;
    const change = (Math.random() - 0.485) * volatility * 1.8;
    const targetDrift = (basePrice - cursor) / basePrice * 0.08;
    const close = roundPrice(Math.max(category === 'forex' ? 0.2 : 0.5, open * (1 + change + targetDrift)), category);
    const high = roundPrice(Math.max(open, close) * (1 + Math.random() * volatility * 0.6), category);
    const low = roundPrice(Math.min(open, close) * (1 - Math.random() * volatility * 0.6), category);
    const volume = Math.round((1200 + Math.random() * 4800) * (category === 'forex' ? 10 : 1));
    history.push({ t, label, price: close, open, high, low, volume });
    cursor = close;
  }

  // Ensure last point matches basePrice closely
  const last = history[history.length - 1];
  last.price = roundPrice(basePrice, category);
  last.high = Math.max(last.high, last.price);
  last.low = Math.min(last.low, last.price);
  return history;
}

export const SEED_ASSETS = [
  // Fictional Stock Market assets
  {
    symbol: 'RQN',
    name: 'Requnex Systems Corp',
    category: 'stock',
    price: 248.4,
    volatility: 0.018,
    sector: 'Quantum Computing',
    description: 'Fictional simulated equity representing enterprise simulation and distributed compute infrastructure.',
  },
  {
    symbol: 'ASTR',
    name: 'AstraCore Robotics',
    category: 'stock',
    price: 184.2,
    volatility: 0.022,
    sector: 'Automation',
    description: 'Fictional autonomous logistics and precision industrial systems equity for trading simulation.',
  },
  {
    symbol: 'VLTG',
    name: 'VoltGrid Energy',
    category: 'stock',
    price: 92.65,
    volatility: 0.016,
    sector: 'Clean Energy',
    description: 'Fictional grid-scale storage and smart energy distribution corporation.',
  },
  {
    symbol: 'KNTX',
    name: 'Kinetix Semiconductor',
    category: 'stock',
    price: 312.8,
    volatility: 0.024,
    sector: 'Hardware',
    description: 'Fictional next-gen silicon and photonics chip manufacturer for practice portfolios.',
  },
  // Fictional Cryptocurrency assets
  {
    symbol: 'NXBT',
    name: 'NexBit Token',
    category: 'crypto',
    price: 64280.0,
    volatility: 0.032,
    sector: 'Store of Value',
    description: 'Fictional simulated flagship digital asset used solely for virtual market education.',
  },
  {
    symbol: 'ETHR',
    name: 'Etheris Network',
    category: 'crypto',
    price: 3420.5,
    volatility: 0.036,
    sector: 'Smart Contracts',
    description: 'Fictional simulated programmable settlement network token.',
  },
  {
    symbol: 'SLVR',
    name: 'Solvara Chain',
    category: 'crypto',
    price: 146.75,
    volatility: 0.044,
    sector: 'High Throughput',
    description: 'Fictional high-speed digital ledger token for volatility practice.',
  },
  {
    symbol: 'ORBT',
    name: 'Orbit Protocol',
    category: 'crypto',
    price: 18.42,
    volatility: 0.048,
    sector: 'DeFi Infra',
    description: 'Fictional simulated interoperability protocol token.',
  },
  // Simulated Forex Pairs
  {
    symbol: 'EUR/USD',
    name: 'Euro / US Dollar',
    category: 'forex',
    price: 1.0842,
    volatility: 0.0045,
    sector: 'Major FX',
    description: 'Simulated currency pair tracking fictional EUR/USD exchange rate fluctuations.',
  },
  {
    symbol: 'GBP/USD',
    name: 'British Pound / US Dollar',
    category: 'forex',
    price: 1.2695,
    volatility: 0.0052,
    sector: 'Major FX',
    description: 'Simulated currency pair for practicing low-volatility FX sizing.',
  },
  {
    symbol: 'USD/JPY',
    name: 'US Dollar / Japanese Yen',
    category: 'forex',
    price: 151.34,
    volatility: 0.006,
    sector: 'Major FX',
    description: 'Simulated carry-style FX pair calibrated for demo execution drills.',
  },
  {
    symbol: 'AUD/USD',
    name: 'Australian Dollar / US Dollar',
    category: 'forex',
    price: 0.6628,
    volatility: 0.0058,
    sector: 'Commodity FX',
    description: 'Simulated commodity-linked FX pair for cross-asset diversification.',
  },
];

export const SEED_MISSIONS = [
  {
    code: 'daily_first_trade',
    title: 'Daily Market Check-In',
    description: 'Complete 1 simulated buy or sell order today.',
    kind: 'daily',
    targetType: 'trades_count',
    targetValue: 1,
    xpReward: 40,
    cashReward: '50.00',
  },
  {
    code: 'daily_three_trades',
    title: 'Active Practice Session',
    description: 'Execute 3 disciplined simulated orders in one day.',
    kind: 'daily',
    targetType: 'trades_count',
    targetValue: 3,
    xpReward: 85,
    cashReward: '125.00',
  },
  {
    code: 'daily_diversify',
    title: 'Cross-Market Explorer',
    description: 'Trade across at least 2 asset categories today (Stock, Crypto, or Forex).',
    kind: 'daily',
    targetType: 'categories_count',
    targetValue: 2,
    xpReward: 90,
    cashReward: '150.00',
  },
  {
    code: 'weekly_ten_trades',
    title: 'Consistent Strategist',
    description: 'Complete 10 simulated trades this week.',
    kind: 'weekly',
    targetType: 'trades_count',
    targetValue: 10,
    xpReward: 220,
    cashReward: '350.00',
  },
  {
    code: 'weekly_three_categories',
    title: 'Multi-Asset Architect',
    description: 'Execute trades in all 3 categories (Stock, Crypto, Forex) this week.',
    kind: 'weekly',
    targetType: 'categories_count',
    targetValue: 3,
    xpReward: 260,
    cashReward: '450.00',
  },
  {
    code: 'weekly_profit_close',
    title: 'Positive Close Discipline',
    description: 'Close 2 profitable simulated sell orders this week.',
    kind: 'weekly',
    targetType: 'profitable_sells',
    targetValue: 2,
    xpReward: 240,
    cashReward: '400.00',
  },
];

export const SEED_ACHIEVEMENTS = [
  {
    code: 'first_trade',
    title: 'First Execution',
    description: 'Place your very first simulated trade inside REQUNEX.',
    badgeIcon: 'compass',
    xpReward: 50,
    criteriaType: 'total_trades',
    criteriaValue: 1,
  },
  {
    code: 'ten_trades',
    title: 'Steady Operator',
    description: 'Complete 10 simulated trades.',
    badgeIcon: 'layers',
    xpReward: 120,
    criteriaType: 'total_trades',
    criteriaValue: 10,
  },
  {
    code: 'twentyfive_trades',
    title: 'Seasoned Strategist',
    description: 'Complete 25 simulated trades across virtual markets.',
    badgeIcon: 'award',
    xpReward: 240,
    criteriaType: 'total_trades',
    criteriaValue: 25,
  },
  {
    code: 'all_categories',
    title: 'Balanced Portfolio',
    description: 'Trade all 3 asset classes: Stocks, Crypto, and Forex.',
    badgeIcon: 'pie',
    xpReward: 150,
    criteriaType: 'unique_categories',
    criteriaValue: 3,
  },
  {
    code: 'first_profit',
    title: 'Green Close',
    description: 'Lock in your first profitable simulated sell order.',
    badgeIcon: 'trending',
    xpReward: 80,
    criteriaType: 'profitable_sells',
    criteriaValue: 1,
  },
  {
    code: 'profit_500',
    title: 'Risk-Managed Gain',
    description: 'Reach $500+ in cumulative realized virtual profit.',
    badgeIcon: 'shield',
    xpReward: 260,
    criteriaType: 'realized_pnl',
    criteriaValue: 500,
  },
  {
    code: 'streak_3',
    title: 'Three-Day Habit',
    description: 'Maintain a 3-day daily login streak.',
    badgeIcon: 'flame',
    xpReward: 110,
    criteriaType: 'streak_days',
    criteriaValue: 3,
  },
  {
    code: 'level_5',
    title: 'Professional Rank',
    description: 'Advance to Level 5 (Professional Trader).',
    badgeIcon: 'star',
    xpReward: 300,
    criteriaType: 'level',
    criteriaValue: 5,
  },
];

export const SEED_DEMO_PLAYERS = [
  {
    uid: 'demo-leaderboard-1',
    email: 'elena.demo@requnexlabs.com',
    username: 'ElenaQuant',
    avatarUrl: '/src/assets/images/trader_avatar_2_1798617435760.jpg',
    avatarColor: '#7c4dff',
    bio: 'Demo leaderboard profile focused on disciplined cross-asset allocation.',
    cashBalance: '11840.50',
    xp: 4120,
    level: 7,
    streakDays: 14,
    totalRealizedPnl: '2480.50',
  },
  {
    uid: 'demo-leaderboard-2',
    email: 'marcus.demo@requnexlabs.com',
    username: 'MarcusAxis',
    avatarUrl: '/src/assets/images/trader_avatar_1_1798617433693.jpg',
    avatarColor: '#2f6bff',
    bio: 'Demo trader specializing in simulated semiconductor and FX swings.',
    cashBalance: '10920.25',
    xp: 2940,
    level: 6,
    streakDays: 9,
    totalRealizedPnl: '1640.25',
  },
  {
    uid: 'demo-leaderboard-3',
    email: 'victor.demo@requnexlabs.com',
    username: 'VictorDelta',
    avatarUrl: '/src/assets/images/trader_avatar_3_1798617436430.jpg',
    avatarColor: '#0ea5e9',
    bio: 'Demo systems architect exploring long-horizon simulated portfolios.',
    cashBalance: '10460.00',
    xp: 1960,
    level: 5,
    streakDays: 6,
    totalRealizedPnl: '985.00',
  },
  {
    uid: 'demo-leaderboard-4',
    email: 'soren.demo@requnexlabs.com',
    username: 'SorenMacro',
    avatarUrl: null,
    avatarColor: '#6366f1',
    bio: 'Demo FX strategist balancing major pairs and energy equities.',
    cashBalance: '10115.40',
    xp: 1220,
    level: 4,
    streakDays: 4,
    totalRealizedPnl: '410.40',
  },
  {
    uid: 'demo-leaderboard-5',
    email: 'nadia.demo@requnexlabs.com',
    username: 'NadiaPulse',
    avatarUrl: null,
    avatarColor: '#8b5cf6',
    bio: 'Demo student trader learning order execution and risk sizing.',
    cashBalance: '9880.75',
    xp: 680,
    level: 3,
    streakDays: 3,
    totalRealizedPnl: '125.00',
  },
];

export const SEED_SETTINGS = [
  { key: 'starting_balance', value: '10000' },
  { key: 'trade_fee_rate', value: '0.001' },
  { key: 'daily_reward_base_cash', value: '100' },
  { key: 'daily_reward_base_xp', value: '35' },
  { key: 'daily_trade_xp_cap', value: '200' },
  { key: 'simulation_paused', value: 'false' },
  { key: 'maintenance_banner', value: '' },
];
