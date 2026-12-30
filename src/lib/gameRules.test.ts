import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBuyOrder,
  computeDailyReward,
  computeLevelInfo,
  computeNextStreak,
  computePortfolioSummary,
  computePositionMetrics,
  computeSellOrder,
  computeTradeXp,
  stepSimulatedPrice,
} from './gameRules';

test('level progression maps XP thresholds across all 10 levels', () => {
  const lvl1 = computeLevelInfo(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.title, 'Beginner Trader');
  assert.equal(lvl1.progressPercent, 0);

  const lvl2 = computeLevelInfo(250);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.title, 'Market Explorer');

  const mid = computeLevelInfo(425);
  assert.equal(mid.level, 2);
  assert.equal(mid.progressPercent, 50);

  const max = computeLevelInfo(12000);
  assert.equal(max.level, 10);
  assert.equal(max.title, 'Trading Champion');
  assert.equal(max.progressPercent, 100);
  assert.equal(max.nextLevelMinXp, null);
});

test('buy order computes fees, balance deduction, and weighted average entry', () => {
  const first = computeBuyOrder({
    cashBalance: 10000,
    price: 100,
    quantity: 10,
    existingQuantity: 0,
    existingAvgEntry: 0,
    feeRate: 0.001,
  });
  assert.equal(first.grossValue, 1000);
  assert.equal(first.fee, 1);
  assert.equal(first.totalCost, 1001);
  assert.equal(first.newCashBalance, 8999);
  assert.equal(first.newAvgEntry, 100);

  const second = computeBuyOrder({
    cashBalance: first.newCashBalance,
    price: 120,
    quantity: 10,
    existingQuantity: first.newQuantity,
    existingAvgEntry: first.newAvgEntry,
    feeRate: 0.001,
  });
  assert.equal(second.newQuantity, 20);
  assert.equal(second.newAvgEntry, 110);
});

test('buy order rejects insufficient balance or invalid quantities', () => {
  assert.throws(
    () =>
      computeBuyOrder({
        cashBalance: 100,
        price: 50,
        quantity: 5,
        existingQuantity: 0,
        existingAvgEntry: 0,
      }),
    /Insufficient virtual balance/,
  );

  assert.throws(
    () =>
      computeBuyOrder({
        cashBalance: 1000,
        price: 100,
        quantity: 0,
        existingQuantity: 0,
        existingAvgEntry: 0,
      }),
    /greater than zero/,
  );
});

test('sell order computes net proceeds, fee, and realized PnL accurately', () => {
  const res = computeSellOrder({
    cashBalance: 5000,
    price: 150,
    quantity: 10,
    existingQuantity: 10,
    existingAvgEntry: 100,
    feeRate: 0.001,
  });
  assert.equal(res.grossProceeds, 1500);
  assert.equal(res.fee, 1.5);
  assert.equal(res.netProceeds, 1498.5);
  assert.equal(res.realizedPnl, 498.5);
  assert.equal(res.remainingQuantity, 0);
  assert.equal(res.newCashBalance, 6498.5);
});

test('sell order rejects overselling holdings', () => {
  assert.throws(
    () =>
      computeSellOrder({
        cashBalance: 1000,
        price: 100,
        quantity: 5,
        existingQuantity: 2,
        existingAvgEntry: 90,
      }),
    /Insufficient asset holdings/,
  );
});

test('portfolio summary aggregates cash, positions, and unrealized return', () => {
  const posMetrics = computePositionMetrics({
    quantity: 5,
    avgEntryPrice: 100,
    currentPrice: 112,
  });
  assert.equal(posMetrics.marketValue, 560);
  assert.equal(posMetrics.unrealizedPnl, 60);
  assert.equal(posMetrics.unrealizedPnlPct, 12);

  const summary = computePortfolioSummary(
    9500,
    [{ quantity: 5, avgEntryPrice: 100, currentPrice: 112 }],
    10000,
  );
  assert.equal(summary.holdingsValue, 560);
  assert.equal(summary.totalValue, 10060);
  assert.equal(summary.totalReturn, 60);
  assert.equal(summary.totalReturnPct, 0.6);
});

test('trade XP respects daily cap and rewards disciplined sizing', () => {
  const disciplined = computeTradeXp({
    side: 'buy',
    orderValue: 500,
    xpEarnedToday: 0,
    dailyCap: 200,
    portfolioValue: 10000,
  });
  assert.equal(disciplined, 30);

  const capped = computeTradeXp({
    side: 'sell',
    orderValue: 500,
    xpEarnedToday: 195,
    dailyCap: 200,
    portfolioValue: 10000,
    realizedPnl: 50,
  });
  assert.equal(capped, 5);
});

test('streak and daily reward calculations work cleanly across days', () => {
  assert.equal(computeNextStreak(null, 0, '2026-12-29'), 1);
  assert.equal(computeNextStreak('2026-12-29', 3, '2026-12-29'), 3);
  assert.equal(computeNextStreak('2026-12-28', 3, '2026-12-29'), 4);
  assert.equal(computeNextStreak('2026-12-25', 5, '2026-12-29'), 1);

  const rewardDay1 = computeDailyReward(1);
  assert.equal(rewardDay1.cashBonus, 100);
  assert.equal(rewardDay1.xpBonus, 35);

  const rewardDay7 = computeDailyReward(9); // capped at 7x bonus tier
  assert.equal(rewardDay7.cashBonus, 250);
  assert.equal(rewardDay7.xpBonus, 95);
});

test('simulated price stepper respects mean-reverting bounds', () => {
  const up = stepSimulatedPrice(100, 100, 0.02, 'stock', 0.99);
  const down = stepSimulatedPrice(100, 100, 0.02, 'stock', 0.01);
  assert.ok(up > 100 && up <= 165);
  assert.ok(down < 100 && down >= 55);

  const forex = stepSimulatedPrice(1.0842, 1.084, 0.004, 'forex', 0.65);
  assert.ok(forex > 0.5 && forex < 2);
});
