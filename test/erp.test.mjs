import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activeSales,
  adjustStock,
  buildMovements,
  buildSale,
  cancelSaleRecord,
  clampDiscount,
  clientPurchaseCount,
  DEFAULT_SETTINGS,
  duplicateClient,
  duplicateProductCode,
  inPeriod,
  inventoryBreakdown,
  periodRange,
  isCancelledSale,
  last7Days,
  localDateISO,
  normalizeSettings,
  parseBackup,
  productSalesReport,
  stockSliderMax,
  validStoreList,
} from '../src/lib/erp.js';

const cart = [
  { id: 1, code: 'EL-001', name: 'Smartphone', price: 100, qty: 2 },
  { id: 2, code: 'EL-002', name: 'Fone', price: 50.5, qty: 1 },
];

test('data da venda usa o dia local, não UTC', () => {
  assert.equal(localDateISO(new Date(2026, 11, 31, 23, 51)), '2026-12-31');
  assert.equal(localDateISO(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});

test('desconto é limitado a 0–100 e gravado já limitado', () => {
  assert.equal(clampDiscount(150), 100);
  assert.equal(clampDiscount(-5), 0);
  const sale = buildSale({ id: 9, cart, discount: 150, pay: 'pix', client: null, date: '2026-12-31' });
  assert.equal(sale.discount, 100);
  assert.equal(sale.total, 0);
});

test('venda guarda linhas e clientId para os relatórios', () => {
  const sale = buildSale({
    id: 9, cart, discount: 10, pay: 'cartao',
    client: { id: 3, name: 'Ana Lima' }, date: '2026-12-31',
  });
  assert.equal(sale.clientId, 3);
  assert.equal(sale.items, 3);
  assert.equal(sale.subtotal, 250.5);
  assert.equal(sale.total, 225.45);
  assert.deepEqual(sale.lines.map((l) => [l.productId, l.qty]), [[1, 2], [2, 1]]);
});

test('gráfico de 7 dias soma a receita real por dia', () => {
  const sales = [
    { date: '2026-12-31', total: 100 },
    { date: '2026-12-31', total: 50.5 },
    { date: '2026-12-25', total: 20 },
    { date: '2026-12-20', total: 999 },
  ];
  const days = last7Days(sales, new Date(2026, 11, 31, 12));
  assert.equal(days.length, 7);
  assert.equal(days[0].iso, '2026-12-25');
  assert.equal(days[0].revenue, 20);
  assert.equal(days[6].iso, '2026-12-31');
  assert.equal(days[6].revenue, 150.5);
});

test('donut de estoque reflete o catálogo', () => {
  const products = [
    { stock: 25, min: 5 }, { stock: 3, min: 10 }, { stock: 0, min: 5 }, { stock: 60, min: 20 },
  ];
  const result = inventoryBreakdown(products);
  assert.deepEqual([result.available, result.low, result.out], [2, 1, 1]);
  assert.equal(result.availablePct, 50);
});

test('relatório de produtos ignora venda antiga sem linhas', () => {
  const sales = [
    { id: 1, client: 'Ana', total: 999 },
    buildSale({ id: 2, cart, discount: 0, pay: 'pix', client: null, date: '2026-12-31' }),
  ];
  const report = productSalesReport(sales, [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(report.map((r) => [r.qty, r.revenue]), [[2, 200], [1, 50.5], [0, 0]]);
});

test('compras do cliente casam por clientId e, no legado, por nome', () => {
  const sales = [
    { clientId: 3, client: 'Nome Antigo' },
    { client: 'Ana Lima' },
    { clientId: 4, client: 'Ana Lima' },
  ];
  assert.equal(clientPurchaseCount(sales, { id: 3, name: 'Ana Lima' }), 2);
});

test('localStorage com formato inválido volta para o padrão', () => {
  assert.deepEqual(validStoreList({ quebrado: true }, [1]), [1]);
  assert.deepEqual(validStoreList([2], [1]), [2]);
});

test('SKU, CPF e e-mail duplicados são detectados', () => {
  assert.equal(duplicateProductCode([{ code: 'EL-001' }], ' el-001 '), true);
  assert.equal(duplicateProductCode([{ code: 'EL-001' }], 'EL-002'), false);
  const clients = [{ doc: '123.456.789-00', email: 'ana@email.com' }];
  assert.equal(duplicateClient(clients, { doc: '12345678900', email: '' }), true);
  assert.equal(duplicateClient(clients, { doc: '', email: 'ANA@email.com' }), true);
  assert.equal(duplicateClient(clients, { doc: '', email: 'outra@email.com' }), false);
});

test('desconto é rateado nas linhas e fecha com o total da venda', () => {
  const sale = buildSale({
    id: 10, cart, discount: 10, pay: 'pix', client: null, date: '2027-01-01',
  });
  assert.equal(sale.total, 225.45);
  assert.deepEqual(sale.lines.map((l) => [l.grossTotal, l.total]), [[200, 180], [50.5, 45.45]]);
  assert.equal(
    Math.round(sale.lines.reduce((sum, l) => sum + l.total, 0) * 100) / 100,
    sale.total,
  );
  const report = productSalesReport([sale], [{ id: 1 }, { id: 2 }]);
  assert.deepEqual(report.map((r) => r.revenue), [180, 45.45]);
});

test('resíduo de arredondamento do rateio vai na última linha', () => {
  const oddCart = [
    { id: 1, code: 'A', name: 'A', price: 33.33, qty: 1 },
    { id: 2, code: 'B', name: 'B', price: 33.33, qty: 1 },
    { id: 3, code: 'C', name: 'C', price: 33.33, qty: 1 },
  ];
  const sale = buildSale({ id: 11, cart: oddCart, discount: 10, pay: 'pix', client: null, date: '2027-01-01' });
  assert.equal(
    Math.round(sale.lines.reduce((sum, l) => sum + l.total, 0) * 100) / 100,
    sale.total,
  );
});

test('linha antiga sem rateio tem o desconto aplicado no relatório', () => {
  const legacySale = {
    id: 12, discount: 10, total: 180,
    lines: [{ productId: 1, qty: 2, price: 100, total: 200 }],
  };
  const report = productSalesReport([legacySale], [{ id: 1 }]);
  assert.equal(report[0].revenue, 180);
});

test('controle deslizante de estoque tem teto com folga', () => {
  assert.equal(stockSliderMax({ stock: 25, min: 5 }), 100);
  assert.equal(stockSliderMax({ stock: 80, min: 5 }), 160);
  assert.equal(stockSliderMax({ stock: 10, min: 40 }), 160);
  assert.equal(stockSliderMax(null), 100);
});

test('ajuste de estoque calcula entrada, saída e sem alteração', () => {
  assert.deepEqual(adjustStock({ stock: 25 }, 40), { stock: 40, delta: 15, kind: 'entrada' });
  assert.deepEqual(adjustStock({ stock: 25 }, 10), { stock: 10, delta: -15, kind: 'saida' });
  assert.deepEqual(adjustStock({ stock: 25 }, 25), { stock: 25, delta: 0, kind: 'sem-alteracao' });
  assert.equal(adjustStock({ stock: 25 }, -1), null);
  assert.equal(adjustStock({ stock: 25 }, 2.5), null);
});

test('configurações antigas ou inválidas voltam para o padrão seguro', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  const merged = normalizeSettings({ company: 'Minha Loja', accent: 'neon', defaultPay: 'boleto', defaultMinStock: -2 });
  assert.equal(merged.company, 'Minha Loja');
  assert.equal(merged.accent, 'roxo');
  assert.equal(merged.defaultPay, 'dinheiro');
  assert.equal(merged.defaultMinStock, 5);
  assert.equal(normalizeSettings({ defaultMinStock: 0 }).defaultMinStock, 0);
});

test('backup só é aceito com as quatro listas', () => {
  const ok = parseBackup(JSON.stringify({ products: [], clients: [], sales: [], fin: [], settings: { company: 'Loja' } }));
  assert.equal(ok.settings.company, 'Loja');
  assert.equal(parseBackup(JSON.stringify({ products: [] })), null);
  assert.equal(parseBackup('não é json'), null);
});

test('cancelar venda marca status e não estorna duas vezes', () => {
  const sales = [{ id: 1, total: 100 }, { id: 2, total: 50, status: 'paga' }];
  const result = cancelSaleRecord(sales, 1, '2027-01-01');
  assert.equal(result.sale.status, 'cancelada');
  assert.equal(result.sale.cancelledAt, '2027-01-01');
  assert.equal(cancelSaleRecord(result.sales, 1, '2027-01-02'), null);
  assert.equal(cancelSaleRecord(sales, 99, '2027-01-01'), null);
  assert.equal(isCancelledSale({}), false);
  assert.deepEqual(activeSales(result.sales).map((s) => s.id), [2]);
});

test('venda cancelada sai do gráfico, do relatório e das compras do cliente', () => {
  const sale = buildSale({
    id: 20, cart, discount: 0, pay: 'pix',
    client: { id: 3, name: 'Ana Lima' }, date: '2027-01-01',
  });
  const cancelled = { ...sale, status: 'cancelada' };
  assert.equal(last7Days([cancelled], new Date(2027, 0, 1, 12))[6].revenue, 0);
  assert.deepEqual(productSalesReport([cancelled], [{ id: 1 }])[0].qty, 0);
  assert.equal(clientPurchaseCount([cancelled], { id: 3, name: 'Ana Lima' }), 0);
  assert.equal(sale.status, 'paga');
});

test('edição não acusa duplicidade contra o próprio registro', () => {
  const products = [{ id: 1, code: 'EL-001' }, { id: 2, code: 'EL-002' }];
  assert.equal(duplicateProductCode(products, 'EL-001', 1), false);
  assert.equal(duplicateProductCode(products, 'EL-002', 1), true);
  const clients = [
    { id: 1, doc: '123.456.789-00', email: 'ana@email.com' },
    { id: 2, doc: '987.654.321-00', email: 'bia@email.com' },
  ];
  assert.equal(duplicateClient(clients, { doc: '12345678900', email: 'ana@email.com' }, 1), false);
  assert.equal(duplicateClient(clients, { doc: '', email: 'bia@email.com' }, 1), true);
});

test('movimentações ganham id sequencial e ignoram quantidade zero', () => {
  const existing = [{ id: 7, qty: 5 }];
  const built = buildMovements(existing, [
    { productId: 1, name: 'A', type: 'venda', qty: -2, balance: 3, ref: 'Venda #001' },
    { productId: 2, name: 'B', type: 'ajuste', qty: 0, balance: 10 },
    { productId: 2, name: 'B', type: 'entrada', qty: 4, balance: 14 },
  ], '2027-01-01');
  assert.deepEqual(built.map((m) => [m.id, m.qty, m.date]), [[8, -2, '2027-01-01'], [9, 4, '2027-01-01']]);
  assert.equal(built[1].ref, '');
});

test('backup antigo sem histórico importa com histórico vazio', () => {
  const backup = parseBackup(JSON.stringify({ products: [], clients: [], sales: [], fin: [] }));
  assert.deepEqual(backup.movements, []);
});

test('período filtra hoje, últimos dias e intervalo personalizado', () => {
  const today = '2027-01-15';
  assert.deepEqual(periodRange('hoje', today), { from: '2027-01-15', to: '2027-01-15' });
  assert.deepEqual(periodRange('7d', today), { from: '2027-01-09', to: '2027-01-15' });
  assert.deepEqual(periodRange('30d', today), { from: '2026-12-17', to: '2027-01-15' });
  assert.equal(inPeriod('2027-01-09', periodRange('7d', today)), true);
  assert.equal(inPeriod('2027-01-08', periodRange('7d', today)), false);
  assert.equal(inPeriod('2020-05-01', periodRange('tudo', today)), true);
  assert.equal(inPeriod('2027-01-20', periodRange('custom', today, { from: '2027-01-10', to: '' })), true);
  assert.equal(inPeriod('', periodRange('hoje', today)), false);
});
