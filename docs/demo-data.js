import { daysBetween, shiftDay } from './analytics.js';

export const coverage = { from: '2025-03-01', to: '2025-04-30' };
export const markets = { ozon: 'Ozon', wb: 'Wildberries' };
export const catalog = [
  { sku: 'EXP-101', name: 'Органайзер для хранения', category: 'Хранение', tone: 'sage', price: 1890, unitCost: 630, volume: 39, adRate: 0.06, returnRate: 0.07 },
  { sku: 'EXP-102', name: 'Термокружка 500 мл', category: 'Посуда', tone: 'sand', price: 1490, unitCost: 570, volume: 53, adRate: 0.08, returnRate: 0.05 },
  { sku: 'EXP-103', name: 'Плед фактурный', category: 'Текстиль', tone: 'plum', price: 2490, unitCost: 1110, volume: 24, adRate: 0.09, returnRate: 0.12 },
  { sku: 'EXP-104', name: 'Набор контейнеров', category: 'Посуда', tone: 'blue', price: 1290, unitCost: 480, volume: 34, adRate: 0.08, returnRate: 0.06 },
  { sku: 'EXP-105', name: 'Корзина складная', category: 'Хранение', tone: 'sand', price: 990, unitCost: 430, volume: 21, adRate: 0.11, returnRate: 0.08 },
  { sku: 'EXP-106', name: 'Чехол для хранения', category: 'Хранение', tone: 'sage', price: 790, unitCost: 360, volume: 31, adRate: 0.25, returnRate: 0.21 },
  { sku: 'EXP-107', name: 'Коврик для ванной', category: 'Текстиль', tone: 'blue', price: 1190, unitCost: 590, volume: 18, adRate: 0.22, returnRate: 0.17 },
  { sku: 'EXP-108', name: 'Бутылка для воды', category: 'Посуда', tone: 'plum', price: 1090, unitCost: 410, volume: 28, adRate: 0.08, returnRate: 0.05 },
];

export const operations = Array.from({ length: daysBetween(coverage.from, coverage.to) }, (_, index) => {
  const day = shiftDay(coverage.from, index);
  return catalog.flatMap((product, productIndex) => Object.keys(markets).map((market, marketIndex) => {
    const weekday = new Date(day).getUTCDay();
    const season = 0.84 + index * 0.0058;
    const wave = 1 + 0.12 * Math.sin(index * 0.81 + productIndex * 0.5)
      + 0.13 * Math.sin(index * 0.39) + ([0, 6].includes(weekday) ? 0.18 : 0);
    const sold = Math.round(product.volume * season * wave * (marketIndex ? 0.74 : 1));
    const returned = Math.round(sold * product.returnRate * (marketIndex ? 1.16 : 0.9));
    const price = Math.round(product.price * (marketIndex ? 0.96 : 1)) * 100;
    const gross = sold * price;
    const refunds = returned * price;
    return {
      day, sku: product.sku, market, sold, returned, gross, refunds,
      cost: (sold - returned) * product.unitCost * 100,
      commission: Math.round((gross - refunds) * (marketIndex ? 0.225 : 0.19)),
      logistics: (sold * (marketIndex ? 107 : 125) + returned * 82) * 100,
      ads: Math.round(gross * (product.adRate + (marketIndex ? 0.016 : 0))),
    };
  }));
}).flat();
