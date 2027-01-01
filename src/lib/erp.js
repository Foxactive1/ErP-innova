// Regras puras do InNovaERP, separadas da interface para poderem ser testadas.

export const clampDiscount = (value) => Math.min(100, Math.max(0, Number(value) || 0));

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Data no fuso local do navegador. Usar toISOString() aqui dataria uma venda
// feita à noite no Brasil com o dia seguinte (UTC).
export function localDateISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// O localStorage pode guardar formato antigo ou corrompido; só aceita lista.
export function validStoreList(value, fallback) {
  return Array.isArray(value) ? value : fallback;
}

export function buildSale({ id, cart, discount, pay, client, date }) {
  const cleanDiscount = clampDiscount(discount);
  const subtotal = round2(cart.reduce((sum, line) => sum + line.price * line.qty, 0));
  const total = round2(subtotal * (1 - cleanDiscount / 100));
  // O desconto é rateado nas linhas: o total de cada linha já é líquido, para
  // a receita por produto fechar com o total da venda. O resíduo de
  // arredondamento vai na última linha.
  let allocated = 0;
  const lines = cart.map((line, index) => {
    const grossTotal = round2(line.price * line.qty);
    const lineTotal = index === cart.length - 1
      ? round2(total - allocated)
      : round2(grossTotal * (1 - cleanDiscount / 100));
    allocated = round2(allocated + lineTotal);
    return {
      productId: line.id,
      code: line.code,
      name: line.name,
      qty: line.qty,
      price: line.price,
      grossTotal,
      total: lineTotal,
    };
  });
  return {
    id,
    clientId: client?.id ?? null,
    client: client?.name || 'Consumidor Final',
    items: cart.reduce((n, line) => n + line.qty, 0),
    lines,
    subtotal,
    discount: cleanDiscount,
    total,
    pay,
    date,
    status: 'paga',
  };
}

// Últimos 7 dias corridos terminando hoje, com receita real das vendas.
export function last7Days(sales, today = new Date()) {
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const iso = localDateISO(day);
    const revenue = round2(
      sales.filter((sale) => sale.date === iso && !isCancelledSale(sale)).reduce((sum, sale) => sum + (Number(sale.total) || 0), 0),
    );
    days.push({
      iso,
      label: day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      revenue,
    });
  }
  return days;
}

export function inventoryBreakdown(products) {
  const available = products.filter((p) => p.stock > p.min).length;
  const low = products.filter((p) => p.stock > 0 && p.stock <= p.min).length;
  const out = products.filter((p) => !p.stock).length;
  const total = products.length || 1;
  const pct = (n) => Math.round((n / total) * 1000) / 10;
  return { available, low, out, availablePct: pct(available), lowPct: pct(low), outPct: pct(out) };
}

// Vendas antigas não têm linhas; elas ficam fora do relatório de produtos
// em vez de entrarem com número inventado.
export function productSalesReport(sales, products) {
  const byProduct = new Map();
  for (const sale of sales) {
    if (isCancelledSale(sale)) continue;
    for (const line of sale.lines || []) {
      const current = byProduct.get(line.productId) || { qty: 0, revenue: 0 };
      // Linha nova já traz total líquido (com grossTotal ao lado). Linha
      // gravada antes do rateio traz total bruto: aplica o desconto da venda.
      const netTotal = line.grossTotal != null
        ? line.total
        : round2(line.total * (1 - clampDiscount(sale.discount) / 100));
      current.qty += line.qty;
      current.revenue = round2(current.revenue + netTotal);
      byProduct.set(line.productId, current);
    }
  }
  return products.map((product) => ({
    product,
    qty: byProduct.get(product.id)?.qty || 0,
    revenue: byProduct.get(product.id)?.revenue || 0,
  }));
}

export function clientPurchaseCount(sales, client) {
  return sales.filter((sale) => !isCancelledSale(sale) && (
    sale.clientId != null ? sale.clientId === client.id : sale.client === client.name
  )).length;
}

const normalize = (value) => String(value || '').trim().toLowerCase();

export function duplicateProductCode(products, code, exceptId = null) {
  if (!normalize(code)) return false;
  return products.some((p) => p.id !== exceptId && normalize(p.code) === normalize(code));
}

export function duplicateClient(clients, { doc, email }, exceptId = null) {
  const cleanDoc = String(doc || '').replace(/\D/g, '');
  return clients.some((c) => {
    if (c.id === exceptId) return false;
    const sameDoc = cleanDoc && String(c.doc || '').replace(/\D/g, '') === cleanDoc;
    const sameEmail = normalize(email) && normalize(c.email) === normalize(email);
    return sameDoc || sameEmail;
  });
}

// Manutenção de estoque: o controle deslizante vai de 0 até um teto com
// folga sobre o estoque atual e o mínimo, arredondado para a dezena.
export function stockSliderMax(product) {
  const base = Math.max(100, (product?.stock || 0) * 2, (product?.min || 0) * 4);
  return Math.ceil(base / 10) * 10;
}

export function adjustStock(product, newStock) {
  const target = Number(newStock);
  if (!product || !Number.isInteger(target) || target < 0) return null;
  const delta = target - product.stock;
  return {
    stock: target,
    delta,
    kind: delta > 0 ? 'entrada' : delta < 0 ? 'saida' : 'sem-alteracao',
  };
}

// Configurações personalizadas, com padrão seguro para valor antigo ou inválido.
export const ACCENTS = {
  roxo: ['#6c63ff', '#43e5c4'],
  teal: ['#0ea5a4', '#38bdf8'],
  laranja: ['#f97316', '#f7b731'],
  rosa: ['#ec4899', '#a855f7'],
};

export const DEFAULT_SETTINGS = {
  company: 'InNovaIdeia',
  doc: '',
  address: '',
  tel: '',
  accent: 'roxo',
  density: 'confortavel',
  startCollapsed: false,
  defaultPay: 'dinheiro',
  defaultMinStock: 5,\n  apiBaseUrl: '',\n  apiCompanyId: '',
};

export function normalizeSettings(saved) {
  const source = saved && typeof saved === 'object' ? saved : {};
  const merged = { ...DEFAULT_SETTINGS, ...source };
  if (!ACCENTS[merged.accent]) merged.accent = DEFAULT_SETTINGS.accent;
  if (!['confortavel', 'compacta'].includes(merged.density)) merged.density = DEFAULT_SETTINGS.density;
  if (!['dinheiro', 'cartao', 'pix'].includes(merged.defaultPay)) merged.defaultPay = DEFAULT_SETTINGS.defaultPay;
  merged.startCollapsed = Boolean(merged.startCollapsed);
  const minStock = Number(merged.defaultMinStock);
  merged.defaultMinStock = Number.isInteger(minStock) && minStock >= 0 ? minStock : DEFAULT_SETTINGS.defaultMinStock;
  for (const key of ['company', 'doc', 'address', 'tel']) merged[key] = String(merged[key] ?? '');
  return merged;
}

// Backup válido precisa trazer as quatro listas; o resto é recusado inteiro,
// para uma importação errada não apagar os dados atuais pela metade.
export function parseBackup(text) {
  try {
    const data = JSON.parse(text);
    const lists = ['products', 'clients', 'sales', 'fin'];
    if (!data || lists.some((key) => !Array.isArray(data[key]))) return null;
    return {
      products: data.products,
      clients: data.clients,
      sales: data.sales,
      fin: data.fin,
      // Backup antigo, sem histórico, importa com histórico vazio.
      movements: Array.isArray(data.movements) ? data.movements : [],
      settings: normalizeSettings(data.settings),
    };
  } catch {
    return null;
  }
}

// Cancelamento de venda: venda antiga sem status conta como paga. Cancelar
// duas vezes não estorna duas vezes.
export function isCancelledSale(sale) {
  return sale?.status === 'cancelada';
}

export function activeSales(sales) {
  return sales.filter((sale) => !isCancelledSale(sale));
}

export function cancelSaleRecord(sales, id, date) {
  const sale = sales.find((item) => item.id === id);
  if (!sale || isCancelledSale(sale)) return null;
  const cancelled = { ...sale, status: 'cancelada', cancelledAt: date };
  return {
    sale: cancelled,
    sales: sales.map((item) => (item.id === id ? cancelled : item)),
  };
}

// Histórico de movimentações de estoque: cada entrada guarda produto pelo
// nome da época, quantidade com sinal e saldo depois do movimento.
export const MOVEMENT_LABELS = {
  cadastro: 'Cadastro',
  entrada: 'Entrada',
  ajuste: 'Ajuste',
  venda: 'Venda',
  estorno: 'Estorno',
  exclusao: 'Exclusão',
};

export function buildMovements(existing, entries, date) {
  let next = existing.length ? Math.max(...existing.map((item) => item.id)) + 1 : 1;
  return entries
    .filter((entry) => entry.qty !== 0)
    .map((entry) => ({ id: next++, date, ref: '', ...entry }));
}

// Filtro por período dos relatórios e do financeiro. Datas ISO locais
// (AAAA-MM-DD) comparam como texto, sem fuso no caminho.
export function periodRange(preset, todayIso, custom = {}) {
  if (preset === 'hoje') return { from: todayIso, to: todayIso };
  if (preset === '7d' || preset === '30d') {
    const days = preset === '7d' ? 6 : 29;
    const start = new Date(`${todayIso}T12:00:00`);
    start.setDate(start.getDate() - days);
    return { from: localDateISO(start), to: todayIso };
  }
  if (preset === 'custom') return { from: custom.from || '', to: custom.to || '' };
  return { from: '', to: '' };
}

export function inPeriod(date, range) {
  if (!range.from && !range.to) return true;
  if (!date) return false;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}
