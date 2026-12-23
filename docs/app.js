import { amounts, buildReport, daysBetween, relativeChange } from './analytics.js';
import { catalog, coverage, markets, operations } from './demo-data.js';

const $ = id => document.getElementById(id);
const integers = new Intl.NumberFormat('ru-RU');
const decimals = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const millions = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const shortDates = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const catalogBySku = new Map(catalog.map(product => [product.sku, product]));
const labels = {
  revenue: 'Выручка', profit: 'Маржинальная прибыль', margin: 'Маржа', units: 'Единицы нетто',
};
const state = {
  from: '2025-04-01', to: coverage.to, market: 'all', chart: 'revenue',
  sort: 'profit', direction: -1, point: null,
};
let report;

const money = value => rubles.format(value / 100);
const chipMoney = value => {
  const rub = value / 100;
  if (Math.abs(rub) >= 1_000_000) return `${millions.format(rub / 1_000_000)} млн ₽`;
  if (Math.abs(rub) >= 1_000) return `${decimals.format(rub / 1_000)} тыс. ₽`;
  return money(value);
};
const percent = value => value === null ? '—' : `${decimals.format(value * 100)}%`;
const shortDay = day => shortDates.format(new Date(day));
const fullDay = day => day.split('-').reverse().join('.');
const range = ({ from, to }) => `${fullDay(from)} — ${fullDay(to)}`;
const plural = (count, one, few, many) => ({ one, few, many })[pluralRules.select(count)];
const pluralRules = new Intl.PluralRules('ru-RU');

function node(tag, className = '', content = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== '') element.textContent = content;
  return element;
}

function renderMetrics() {
  const cards = Object.entries(labels).map(([field, label]) => {
    const value = report.total[field];
    const prior = report.baseline?.[field];
    const formatter = field === 'margin' ? percent : field === 'units' ? integers.format : chipMoney;
    const card = node('article', 'metric');
    const figure = node('p', 'metric-value', formatter(value));
    if (['revenue', 'profit'].includes(field)) figure.title = money(value);
    const footer = node('div', 'metric-foot');
    const change = field === 'margin'
      ? prior == null || value === null ? null : value - prior
      : relativeChange(value, prior);
    if (change === null) {
      footer.textContent = report.baseline ? 'Нет базы для сравнения' : 'Нет данных за прошлый период';
    } else {
      const rounded = Math.round(Math.abs(change) * 1000) / 10;
      const sign = rounded === 0 ? '' : change > 0 ? '+' : '−';
      const unit = field === 'margin' ? ' п. п.' : '%';
      const tone = rounded === 0 ? '' : change > 0 ? ' positive' : ' negative';
      footer.append(node('span', `change${tone}`, `${sign}${decimals.format(rounded)}${unit}`), 'к прошлому периоду');
      footer.title = range(report.previous);
    }
    card.append(node('h2', '', label), figure, footer);
    return card;
  });
  $('metrics').replaceChildren(...cards);
}

function renderRisks() {
  const losses = report.products.filter(item => item.profit < 0).sort((a, b) => a.profit - b.profit);
  $('risk-description').textContent = losses.length
    ? `${losses.length} из ${report.products.length} SKU в минусе`
    : 'В выбранном срезе';
  const cards = losses.slice(0, 3).map(item => {
    const button = node('button', 'risk-row');
    button.type = 'button';
    const title = node('span', '', catalogBySku.get(item.sku).name);
    title.append(node('small', '', item.sku));
    button.append(title, node('strong', '', chipMoney(item.profit)));
    button.addEventListener('click', () => showDetail(item));
    return button;
  });
  if (!cards.length) cards.push(node('p', 'risk-empty', 'Товаров с отрицательной прибылью нет.'));
  $('risks').replaceChildren(...cards);
  $('risk-filter').hidden = !losses.length;
}

function visibleProducts() {
  const query = $('search').value.trim().toLocaleLowerCase('ru-RU');
  const profitFilter = $('profit-filter').value;
  return report.products.filter(item => {
    const { name, sku } = catalogBySku.get(item.sku);
    if (!`${name} ${sku}`.toLocaleLowerCase('ru-RU').includes(query)) return false;
    if (profitFilter === 'loss') return item.profit < 0;
    if (profitFilter === 'gain') return item.profit > 0;
    return true;
  }).sort((a, b) => {
    if (state.sort === 'name') {
      return state.direction * catalogBySku.get(a.sku).name.localeCompare(catalogBySku.get(b.sku).name, 'ru');
    }
    const av = a[state.sort];
    const bv = b[state.sort];
    if (av === null) return bv === null ? a.sku.localeCompare(b.sku) : 1;
    if (bv === null) return -1;
    return state.direction * (av - bv) || a.sku.localeCompare(b.sku);
  });
}

function renderProducts() {
  const products = visibleProducts();
  const rows = products.map(item => {
    const product = catalogBySku.get(item.sku);
    const tr = node('tr');
    const first = node('td');
    const button = node('button', 'product-button');
    const chip = node('span', 'product-chip', product.category[0]);
    chip.dataset.tone = product.tone;
    chip.setAttribute('aria-hidden', 'true');
    const title = node('span', '', product.name);
    title.append(node('small', '', `${product.sku} · ${product.category}`));
    button.type = 'button';
    button.append(chip, title);
    button.addEventListener('click', () => showDetail(item));
    first.append(button);
    tr.append(first, node('td', '', integers.format(item.units)), node('td', '', money(item.revenue)),
      node('td', item.profit < 0 ? 'profit loss' : 'profit', money(item.profit)),
      node('td', item.margin < 0 ? 'loss' : '', percent(item.margin)));
    return tr;
  });
  if (!rows.length) {
    const row = node('tr');
    const cell = node('td', 'empty-cell', 'По этим условиям товаров нет.');
    cell.colSpan = 5;
    row.append(cell);
    rows.push(row);
  }
  $('product-rows').replaceChildren(...rows);
  $('table-count').textContent = `${products.length} из ${report.products.length} SKU`;
  $('export').disabled = products.length === 0;
  for (const column of document.querySelectorAll('th[data-sort]')) {
    if (column.dataset.sort === state.sort) column.setAttribute('aria-sort', state.direction === 1 ? 'ascending' : 'descending');
    else column.removeAttribute('aria-sort');
  }
}

function showDetail(item) {
  const product = catalogBySku.get(item.sku);
  $('detail-sku').textContent = `${item.sku} · ${product.category}`;
  $('detail-title').textContent = product.name;
  $('detail-period').textContent = range(state);
  const wrap = node('div', 'table-wrap');
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', 'Расходы по площадкам');
  const table = node('table');
  const header = node('tr');
  const details = state.market === 'all' ? [...item.markets, { ...item, market: 'total' }] : item.markets;
  for (const label of ['Показатель', ...details.map(detail => markets[detail.market] ?? 'Итого')]) {
    const th = node('th', '', label);
    th.scope = 'col';
    header.append(th);
  }
  const head = node('thead');
  head.append(header);
  const body = node('tbody');
  const fields = [
    ['sold', 'Продано, шт.', integers.format], ['returned', 'Возвращено, шт.', integers.format],
    ...['gross', 'refunds', 'revenue', 'cost', 'commission', 'logistics', 'ads'].map(field => [
      field, amounts[field] ?? labels[field], money,
    ]),
    ['margin', labels.margin, percent], ['profit', labels.profit, money],
  ];
  for (const [field, label, format] of fields) {
    const row = node('tr');
    const heading = node('th', '', label);
    heading.scope = 'row';
    row.append(heading, ...details.map(detail => node('td', detail[field] < 0 ? 'loss' : '', format(detail[field]))));
    body.append(row);
  }
  table.append(head, body);
  wrap.append(table);
  $('detail-body').replaceChildren(wrap);
  $('detail-dialog').showModal();
}

const canvas = $('trend');
const context = canvas.getContext('2d');
const tooltip = $('chart-tooltip');
let chartArea;

function ticks(min, max) {
  const target = (max - min || 100) / 4;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = ([1, 2, 2.5, 5, 10].find(base => base * power >= target) ?? 10) * power;
  return { low: Math.floor(min / step) * step, high: (Math.ceil(max / step) || (min === 0 ? 1 : 0)) * step, step };
}

function drawChart() {
  if (!report || !context) return;
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const dpi = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpi);
  canvas.height = Math.round(height * dpi);
  context.setTransform(dpi, 0, 0, dpi, 0, 0);
  context.font = '11px "Segoe UI", sans-serif';
  const values = report.trend.map(row => row[state.chart] / 100);
  const { low, high, step } = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const axis = value => Math.abs(value) >= 1_000 ? `${decimals.format(value / 1_000)} тыс.` : decimals.format(value);
  const left = Math.max(context.measureText(axis(low)).width, context.measureText(axis(high)).width) + 10;
  const right = width - 9;
  const top = 14;
  const bottom = height - 23;
  chartArea = { left, right };
  const x = index => values.length === 1 ? (left + right) / 2 : left + index / (values.length - 1) * (right - left);
  const y = value => bottom - (value - low) / (high - low) * (bottom - top);
  const gridLines = Math.round((high - low) / step);
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (let index = 0; index <= gridLines; index += 1) {
    const value = low + index * step;
    const level = y(value);
    context.strokeStyle = Math.abs(value) < 1e-8 ? '#bfcfc1' : '#e8ede7';
    context.beginPath();
    context.moveTo(left, level);
    context.lineTo(right, level);
    context.stroke();
    context.fillStyle = '#64736a';
    context.fillText(axis(value), left - 6, level);
  }
  const labelCount = Math.min(values.length, width < 375 ? 4 : 6);
  for (let label = 0; label < labelCount; label += 1) {
    const index = labelCount === 1 ? 0 : Math.round(label * (values.length - 1) / (labelCount - 1));
    const position = x(index);
    context.textAlign = values.length === 1 ? 'center' : label === 0 ? 'left' : label === labelCount - 1 ? 'right' : 'center';
    context.fillText(shortDay(report.trend[index].day), position, bottom + 14);
  }
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, '#83bd8475');
  gradient.addColorStop(1, '#a3c89e13');
  context.beginPath();
  values.forEach((value, index) => {
    if (index === 0) context.moveTo(x(index), y(value));
    else context.lineTo(x(index), y(value));
  });
  if (values.length > 1) {
    const line = new Path2D();
    values.forEach((value, index) => {
      if (index === 0) line.moveTo(x(index), y(value));
      else line.lineTo(x(index), y(value));
    });
    context.lineTo(x(values.length - 1), y(0));
    context.lineTo(x(0), y(0));
    context.closePath();
    context.fillStyle = gradient;
    context.fill();
    context.strokeStyle = '#347553';
    context.lineWidth = 2.25;
    context.stroke(line);
  }
  const point = state.point ?? (values.length === 1 ? 0 : null);
  if (point !== null) {
    const px = x(point);
    const py = y(values[point]);
    if (state.point !== null) {
      context.strokeStyle = '#9eb6a5';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(px, top);
      context.lineTo(px, bottom);
      context.stroke();
    }
    context.fillStyle = '#286547';
    context.beginPath();
    context.arc(px, py, 4, 0, Math.PI * 2);
    context.fill();
    if (state.point !== null) {
      const day = report.trend[point];
      tooltip.textContent = `${shortDay(day.day)} · ${money(day[state.chart])}`;
      tooltip.hidden = false;
      tooltip.style.left = `${Math.max(0, Math.min(px + 7, width - tooltip.offsetWidth))}px`;
    }
  }
  if (state.point === null) tooltip.hidden = true;
}

function renderChart() {
  const values = report.trend.map(row => row[state.chart]);
  $('chart-summary').textContent = `${labels[state.chart]}. ${range(state)}. Минимум ${money(Math.min(...values))}, максимум ${money(Math.max(...values))}.`;
  for (const button of document.querySelectorAll('[data-metric]')) {
    button.setAttribute('aria-pressed', String(button.dataset.metric === state.chart));
  }
  drawChart();
}

function render() {
  state.point = null;
  report = buildReport(operations, state, coverage);
  const count = daysBetween(state.from, state.to);
  $('filter-note').textContent = `${count} ${plural(count, 'день', 'дня', 'дней')} · ${range(state)}`;
  renderMetrics();
  renderRisks();
  renderProducts();
  renderChart();
}

function csvText(text) {
  const safe = /^[=+\-@\t\r\n]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function exportCsv() {
  const header = ['Начало периода', 'Конец периода', 'Площадки', 'SKU', 'Товар', 'Продано', 'Возвращено', 'Шт. нетто',
    ...Object.values(amounts).map(label => `${label}, ₽`), 'Выручка, ₽', 'Маржинальная прибыль, ₽', 'Маржа, %'];
  const number = value => (value / 100).toFixed(2).replace('.', ',');
  const rows = visibleProducts().map(item => [
    ...[state.from, state.to, markets[state.market] ?? 'Ozon и Wildberries', item.sku, catalogBySku.get(item.sku).name].map(csvText),
    item.sold, item.returned, item.units, ...Object.keys(amounts).map(field => number(item[field])),
    number(item.revenue), number(item.profit),
    item.margin === null ? '' : (item.margin * 100).toFixed(2).replace('.', ','),
  ].join(';'));
  const url = URL.createObjectURL(new Blob(['\uFEFF', [header.map(csvText).join(';'), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = node('a');
  link.href = url;
  link.download = `expim-${state.from}-${state.to}-${state.market}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const input of [$('from'), $('to')]) {
  input.min = coverage.from;
  input.max = coverage.to;
}
$('from').value = state.from;
$('to').value = state.to;
$('export').title = 'Экспортирует товары, видимые в таблице с учётом поиска и фильтра.';
$('period-form').addEventListener('submit', event => {
  event.preventDefault();
  if ($('from').value > $('to').value) {
    $('to').setCustomValidity('Конец периода должен быть не раньше начала.');
    $('to').reportValidity();
    return;
  }
  state.from = $('from').value;
  state.to = $('to').value;
  render();
});
$('period-form').addEventListener('input', () => $('to').setCustomValidity(''));
$('market').addEventListener('change', event => {
  state.market = event.target.value;
  render();
});
$('search').addEventListener('input', renderProducts);
$('profit-filter').addEventListener('change', renderProducts);
$('risk-filter').addEventListener('click', () => {
  $('search').value = '';
  $('profit-filter').value = 'loss';
  renderProducts();
  location.hash = 'products';
  $('profit-filter').focus();
});
$('methodology').addEventListener('click', () => $('method-dialog').showModal());
$('export').addEventListener('click', exportCsv);
for (const column of document.querySelectorAll('th[data-sort]')) {
  column.querySelector('button').addEventListener('click', () => {
    const field = column.dataset.sort;
    state.direction = field === state.sort ? -state.direction : field === 'name' ? 1 : -1;
    state.sort = field;
    renderProducts();
  });
}
for (const button of document.querySelectorAll('[data-metric]')) {
  button.addEventListener('click', () => {
    state.chart = button.dataset.metric;
    state.point = null;
    renderChart();
  });
}
function setPoint(index, announce = false) {
  if (state.point === index) return;
  state.point = index;
  drawChart();
  if (announce && index !== null) $('chart-live').textContent = tooltip.textContent;
}
canvas.addEventListener('pointermove', event => {
  if (!chartArea) return;
  const { left, right } = chartArea;
  const ratio = Math.max(0, Math.min(1, (event.offsetX - left) / (right - left)));
  setPoint(Math.round(ratio * (report.trend.length - 1)));
});
canvas.addEventListener('pointerleave', () => setPoint(null));
canvas.addEventListener('blur', () => setPoint(null));
canvas.addEventListener('keydown', event => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const index = state.point === null ? (step > 0 ? 0 : report.trend.length - 1) : state.point + step;
  setPoint(Math.max(0, Math.min(report.trend.length - 1, index)), true);
});
new ResizeObserver(drawChart).observe($('chart'));

function updateNavigation() {
  const current = location.hash === '#products' ? '#products' : '#overview';
  for (const link of document.querySelectorAll('nav .nav-link')) {
    if (link.hash === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', updateNavigation);
updateNavigation();
render();
