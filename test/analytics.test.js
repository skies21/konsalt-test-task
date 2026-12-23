import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, comparisonPeriod, relativeChange, summarize } from '../docs/analytics.js';
import { coverage, operations } from '../docs/demo-data.js';

const operation = {
  day: '2025-04-02', market: 'ozon', sku: 'A', sold: 5, returned: 1,
  gross: 50_000, refunds: 10_000, cost: 14_000, commission: 6_000, logistics: 4_000, ads: 3_000,
};

test('вычитает возвраты из продаж один раз и считает прибыль в копейках', () => {
  const result = summarize([operation]);
  assert.equal(result.revenue, 40_000);
  assert.equal(result.profit, 13_000);
  assert.equal(result.margin, 0.325);
  assert.equal(result.units, 4);
});

test('считает общую маржу от общей выручки и допускает отрицательную прибыль', () => {
  const costly = { ...operation, gross: 20_000, refunds: 0, ads: 5_000 };
  assert.equal(summarize([costly]).profit, -9_000);
  assert.equal(summarize([operation, costly]).margin, 4_000 / 60_000);
  assert.equal(summarize([{ ...operation, refunds: 60_000 }]).margin, null);
  assert.equal(summarize([]).margin, null);
  assert.equal(relativeChange(10_000, -1), null);
});

test('применяет срез по площадке и датам, включая границы и дни без операций', () => {
  const rows = [
    { ...operation, day: '2025-04-01' },
    operation,
    { ...operation, day: '2025-04-04', sku: 'B' },
    { ...operation, market: 'wb' },
    { ...operation, day: '2025-04-05' },
  ];
  const report = buildReport(rows, { from: '2025-04-02', to: '2025-04-04', market: 'ozon' }, coverage);
  assert.equal(report.total.revenue, 80_000);
  assert.equal(report.baseline.revenue, 40_000);
  assert.deepEqual(report.trend.map(day => day.revenue), [40_000, 0, 40_000]);
  assert.deepEqual(report.products.map(product => product.sku), ['A', 'B']);
  assert.deepEqual(report.products[0].markets.map(item => item.market), ['ozon']);
});

test('берёт предыдущий интервал той же длины и скрывает неполное сравнение', () => {
  assert.deepEqual(comparisonPeriod('2024-03-01', '2024-03-02'), { from: '2024-02-28', to: '2024-02-29' });
  const report = buildReport(operations, { ...coverage, market: 'all' }, coverage);
  assert.equal(report.baseline, null);
  assert.equal(report.trend.length, 61);
});

test('сверяет общий итог с разбивкой по SKU, площадкам и дням', () => {
  const report = buildReport(operations, { from: '2025-04-01', to: '2025-04-30', market: 'all' }, coverage);
  assert.equal(report.total.revenue, 1_923_953_800);
  assert.equal(report.total.profit, 347_160_996);
  assert.equal(report.products.length, 8);
  assert.equal(report.products.filter(item => item.profit < 0).length, 2);
  assert.equal(report.trend.reduce((sum, day) => sum + day.profit, 0), report.total.profit);
  assert.equal(report.products.reduce((sum, item) => sum + item.profit, 0), report.total.profit);
  for (const product of report.products) {
    assert.equal(product.markets.reduce((sum, item) => sum + item.profit, 0), product.profit);
  }
});
