const dayMs = 86_400_000;

export const amounts = {
  gross: 'Продажи до возвратов',
  refunds: 'Возвраты покупателям',
  cost: 'Себестоимость с учётом возвратов',
  commission: 'Комиссии с учётом корректировок',
  logistics: 'Логистика, включая обратную',
  ads: 'Реклама',
};

const fields = [...Object.keys(amounts), 'sold', 'returned'];

export function shiftDay(day, offset) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * dayMs).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return (Date.parse(to) - Date.parse(from)) / dayMs + 1;
}

export function comparisonPeriod(from, to) {
  return { from: shiftDay(from, -daysBetween(from, to)), to: shiftDay(from, -1) };
}

export function summarize(rows) {
  const total = Object.fromEntries(fields.map(field => [field, 0]));
  for (const row of rows) {
    for (const field of fields) total[field] += row[field];
  }
  const revenue = total.gross - total.refunds;
  const profit = revenue - total.cost - total.commission - total.logistics - total.ads;
  return {
    ...total,
    revenue,
    profit,
    margin: revenue > 0 ? profit / revenue : null,
    units: total.sold - total.returned,
  };
}

function groupBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  }
  return groups;
}

export function buildReport(rows, { from, to, market }, coverage) {
  const filtered = market === 'all' ? rows : rows.filter(row => row.market === market);
  const current = filtered.filter(row => row.day >= from && row.day <= to);
  const previous = comparisonPeriod(from, to);
  const comparable = previous.from >= coverage.from && previous.to <= coverage.to;
  const baseline = comparable
    ? summarize(filtered.filter(row => row.day >= previous.from && row.day <= previous.to))
    : null;
  const byDay = groupBy(current, 'day');
  const products = [...groupBy(current, 'sku')].map(([sku, items]) => ({
    sku,
    ...summarize(items),
    markets: [...groupBy(items, 'market')].map(([market, entries]) => ({
      market, ...summarize(entries),
    })),
  }));
  const trend = Array.from({ length: daysBetween(from, to) }, (_, index) => {
    const day = shiftDay(from, index);
    return { day, ...summarize(byDay.get(day) ?? []) };
  });
  return { total: summarize(current), baseline, previous, products, trend };
}

export function relativeChange(value, baseline) {
  return baseline > 0 ? (value - baseline) / baseline : null;
}
