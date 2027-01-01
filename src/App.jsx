import { useEffect, useMemo, useState } from 'react';
import { ACCENTS, activeSales, adjustStock, buildMovements, buildSale, cancelSaleRecord, clampDiscount, clientPurchaseCount, DEFAULT_SETTINGS, duplicateClient, duplicateProductCode, inPeriod, inventoryBreakdown, isCancelledSale, last7Days, localDateISO, MOVEMENT_LABELS, periodRange, normalizeSettings, parseBackup, productSalesReport, stockSliderMax, validStoreList } from './lib/erp.js';
import { createErpApi, unwrapResults } from './lib/api.js';

const SEED = {
  products: [
    { id: 1, code: 'EL-001', name: 'Smartphone X Pro', category: 'Eletrônicos', emoji: '📱', price: 1299.9, cost: 750, stock: 25, min: 5 },
    { id: 2, code: 'EL-002', name: 'Fone Bluetooth', category: 'Eletrônicos', emoji: '🎧', price: 189.9, cost: 90, stock: 40, min: 10 },
    { id: 3, code: 'VE-001', name: 'Camiseta Premium', category: 'Vestuário', emoji: '👕', price: 79.9, cost: 30, stock: 3, min: 10 },
    { id: 4, code: 'VE-002', name: 'Tênis Runner', category: 'Vestuário', emoji: '👟', price: 349.9, cost: 180, stock: 18, min: 5 },
    { id: 5, code: 'BE-001', name: 'Kit Skincare', category: 'Beleza', emoji: '🧴', price: 129.9, cost: 55, stock: 0, min: 5 },
    { id: 6, code: 'AL-001', name: 'Café Especial 250g', category: 'Alimentos', emoji: '☕', price: 34.9, cost: 18, stock: 60, min: 20 },
    { id: 7, code: 'EL-003', name: 'Mouse Sem Fio', category: 'Eletrônicos', emoji: '🖱️', price: 99.9, cost: 45, stock: 15, min: 8 },
    { id: 8, code: 'MO-001', name: 'Cadeira Gamer', category: 'Móveis', emoji: '🪑', price: 899.9, cost: 480, stock: 7, min: 3 },
  ],
  clients: [
    { id: 1, name: 'Ana Lima', doc: '123.456.789-00', email: 'ana@email.com', tel: '(11)98765-4321', city: 'São Paulo', segment: 'VIP', spent: 4890.5 },
    { id: 2, name: 'Carlos Mendes', doc: '987.654.321-00', email: 'carlos@email.com', tel: '(21)91234-5678', city: 'Rio de Janeiro', segment: 'Regular', spent: 1240 },
    { id: 3, name: 'Fernanda Rocha', doc: '456.789.123-00', email: 'fer@email.com', tel: '(31)99876-5432', city: 'BH', segment: 'Novo', spent: 349.9 },
    { id: 4, name: 'João Silva', doc: '321.654.987-00', email: 'joao@email.com', tel: '(41)98888-7777', city: 'Curitiba', segment: 'VIP', spent: 8760 },
  ],
  sales: [
    { id: 1, client: 'Ana Lima', items: 3, subtotal: 389.7, discount: 10, total: 350.73, pay: 'cartao', date: '2026-02-10' },
    { id: 2, client: 'Carlos Mendes', items: 1, subtotal: 1299.9, discount: 0, total: 1299.9, pay: 'pix', date: '2026-02-12' },
    { id: 3, client: 'Consumidor Final', items: 2, subtotal: 269.8, discount: 5, total: 256.31, pay: 'dinheiro', date: '2026-02-14' },
    { id: 4, client: 'João Silva', items: 5, subtotal: 2189.5, discount: 15, total: 1861.08, pay: 'cartao', date: '2026-02-16' },
  ],
  fin: [
    { id: 1, desc: 'Venda #001', type: 'entrada', category: 'Vendas', value: 350.73, date: '2026-02-10' },
    { id: 2, desc: 'Venda #002', type: 'entrada', category: 'Vendas', value: 1299.9, date: '2026-02-12' },
    { id: 3, desc: 'Fornecedor Têxtil', type: 'saida', category: 'Fornecedores', value: 840, date: '2026-02-13' },
    { id: 4, desc: 'Aluguel Fevereiro', type: 'saida', category: 'Aluguel', value: 1200, date: '2026-02-14' },
    { id: 5, desc: 'Venda #003', type: 'entrada', category: 'Vendas', value: 256.31, date: '2026-02-14' },
    { id: 6, desc: 'Venda #004', type: 'entrada', category: 'Vendas', value: 1861.08, date: '2026-02-16' },
  ],
};

const readStore = (key, fallback) => {
  try { return validStoreList(JSON.parse(localStorage.getItem(`erp-${key}`)), fallback); }
  catch { return fallback; }
};
const readSettings = () => {
  try { return normalizeSettings(JSON.parse(localStorage.getItem('erp-settings'))); }
  catch { return { ...DEFAULT_SETTINGS }; }
};
const brl = (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
const today = () => localDateISO();
const nextId = (items) => items.length ? Math.max(...items.map((item) => item.id)) + 1 : 1;

const NAV = [
  { group: 'Principal', items: [['dashboard', 'chart-pie', 'Dashboard'], ['pdv', 'cash-register', 'PDV']] },
  { group: 'Gestão', items: [['clientes', 'users', 'Clientes'], ['estoque', 'boxes-stacked', 'Estoque'], ['produtos', 'barcode', 'Produtos']] },
  { group: 'Financeiro', items: [['relatorios', 'chart-line', 'Relatórios'], ['financeiro', 'wallet', 'Financeiro']] },
  { group: 'Sistema', items: [['configuracoes', 'gear', 'Configurações']] },
];
const TITLES = Object.fromEntries(NAV.flatMap((section) => section.items.map(([id, , title]) => [id, title === 'PDV' ? 'Ponto de Venda' : title])));

function App() {
  const [products, setProducts] = useState(() => readStore('products', SEED.products));
  const [clients, setClients] = useState(() => readStore('clients', SEED.clients));
  const [sales, setSales] = useState(() => readStore('sales', SEED.sales));
  const [fin, setFin] = useState(() => readStore('fin', SEED.fin));
  const [movements, setMovements] = useState(() => readStore('movements', []));
  const [page, setPage] = useState('dashboard');
  const [theme, setTheme] = useState(() => localStorage.getItem('erp-theme') || 'dark');
  const [settings, setSettings] = useState(readSettings);
  // No celular a sidebar é fixa sobre o conteúdo: abre recolhida.
  const [collapsed, setCollapsed] = useState(() => readSettings().startCollapsed || window.innerWidth <= 760);
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState('');
  const [toast, setToast] = useState('');
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [pay, setPay] = useState(() => readSettings().defaultPay);
  const [saleClient, setSaleClient] = useState('');
  const [reportTab, setReportTab] = useState('vendas');
  const [adjustId, setAdjustId] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingClient, setEditingClient] = useState(null);

  useEffect(() => { localStorage.setItem('erp-products', JSON.stringify(products)); }, [products]);
  useEffect(() => { localStorage.setItem('erp-clients', JSON.stringify(clients)); }, [clients]);
  useEffect(() => { localStorage.setItem('erp-sales', JSON.stringify(sales)); }, [sales]);
  useEffect(() => { localStorage.setItem('erp-fin', JSON.stringify(fin)); }, [fin]);
  useEffect(() => { localStorage.setItem('erp-movements', JSON.stringify(movements)); }, [movements]);
  useEffect(() => { localStorage.setItem('erp-settings', JSON.stringify(settings)); }, [settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('erp-theme', theme);
  }, [theme]);
  useEffect(() => {
    const [accent, accent2] = ACCENTS[settings.accent] || ACCENTS.roxo;
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-2', accent2);
    document.documentElement.dataset.density = settings.density;
  }, [settings.accent, settings.density]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredProducts = useMemo(() => products.filter((p) => `${p.name} ${p.code} ${p.category}`.toLowerCase().includes(query.toLowerCase())), [products, query]);
  const filteredClients = useMemo(() => clients.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(query.toLowerCase())), [clients, query]);
  const subtotal = cart.reduce((sum, line) => sum + line.price * line.qty, 0);
  const total = subtotal * (1 - clampDiscount(discount) / 100);
  const notify = (message) => setToast(message);
  const connectApi = async ({ apiBaseUrl, apiCompanyId, username, password }) => {
    const api = createErpApi({ baseUrl: apiBaseUrl, companyId: apiCompanyId });
    await api.health();
    const tokens = await api.login(username, password);
    const authenticatedApi = createErpApi({
      baseUrl: apiBaseUrl, companyId: apiCompanyId, token: tokens.access,
    });
    const [productPayload, customerPayload, salesPayload, financePayload] = await Promise.all([
      authenticatedApi.products(), authenticatedApi.customers(),
      authenticatedApi.sales(), authenticatedApi.finance(),
    ]);
    const counts = {
      products: unwrapResults(productPayload).length,
      customers: unwrapResults(customerPayload).length,
      sales: unwrapResults(salesPayload).length,
      finance: unwrapResults(financePayload).length,
    };
    // Token remains in the current tab session; the password is never persisted.
    sessionStorage.setItem('erp-api-access-token', tokens.access);
    sessionStorage.setItem('erp-api-base-url', apiBaseUrl.replace(/\\/+$/, ''));
    sessionStorage.setItem('erp-api-company-id', apiCompanyId);
    return counts;
  };
  const addToCart = (product) => {
    if (product.stock < 1) return notify('Produto sem estoque.');
    setCart((current) => current.some((line) => line.id === product.id)
      ? current.map((line) => line.id === product.id && line.qty < product.stock ? { ...line, qty: line.qty + 1 } : line)
      : [...current, { ...product, qty: 1 }]);
  };
  const setQty = (id, qty) => setCart((current) => current.map((line) => line.id === id ? { ...line, qty: Math.max(1, Math.min(Number(qty) || 1, products.find((p) => p.id === id)?.stock || 1)) } : line));
  const recordMovements = (entries) => setMovements((current) => [...current, ...buildMovements(current, entries, today())]);
  const finalizeSale = () => {
    if (!cart.length) return notify('Adicione produtos antes de finalizar.');
    const semEstoque = cart.find((line) => line.qty > (products.find((p) => p.id === line.id)?.stock || 0));
    if (semEstoque) return notify(`Estoque insuficiente para ${semEstoque.name}.`);
    const sale = buildSale({ id: nextId(sales), cart, discount, pay, client: clients.find((c) => c.id === Number(saleClient)) || null, date: today() });
    setSales((current) => [...current, sale]);
    setProducts((current) => current.map((p) => ({ ...p, stock: p.stock - (cart.find((line) => line.id === p.id)?.qty || 0) })));
    recordMovements(sale.lines.map((line) => ({ productId: line.productId, code: line.code, name: line.name, type: 'venda', qty: -line.qty, balance: (products.find((p) => p.id === line.productId)?.stock || 0) - line.qty, ref: `Venda #${String(sale.id).padStart(3, '0')}` })));
    setFin((current) => [...current, { id: nextId(current), desc: `Venda #${String(sale.id).padStart(3, '0')}`, type: 'entrada', category: 'Vendas', value: sale.total, date: today() }]);
    const client = clients.find((c) => c.id === Number(saleClient));
    if (client) setClients((current) => current.map((c) => c.id === client.id ? { ...c, spent: c.spent + sale.total } : c));
    setCart([]); setDiscount(0); setSaleClient(''); setPay(settings.defaultPay); setPage('dashboard');
    notify(`Venda ${String(sale.id).padStart(3, '0')} finalizada com sucesso.`);
  };
  const openProduct = (product = null) => { setEditingProduct(product); setModal('product'); };
  const createProduct = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!data.name || Number(data.price) <= 0) return notify('Informe o nome e um preço válido.');
    if (Number(data.cost) < 0 || Number(data.min) < 0) return notify('Custo e mínimo não podem ser negativos.');
    if (!editingProduct && Number(data.stock) < 0) return notify('Estoque inicial não pode ser negativo.');
    if (duplicateProductCode(products, data.code, editingProduct?.id)) return notify('Já existe outro produto com esse código/SKU.');
    const fields = { name: data.name, category: data.category || 'Geral', emoji: data.emoji || '📦', price: Number(data.price), cost: Number(data.cost) || 0, min: data.min === '' || data.min == null ? settings.defaultMinStock : Number(data.min) };
    if (editingProduct) {
      const updated = { ...editingProduct, ...fields, code: data.code || editingProduct.code };
      setProducts((current) => current.map((item) => item.id === updated.id ? updated : item));
      setCart((current) => current.map((line) => line.id === updated.id ? { ...line, name: updated.name, emoji: updated.emoji, price: updated.price, code: updated.code } : line));
      notify(`Produto ${updated.name} atualizado. Estoque não muda aqui, use a Manutenção.`);
    } else {
      const newId = nextId(products);
      setProducts((current) => { let code = data.code; if (!code) { let n = nextId(current); while (duplicateProductCode(current, `SKU-${String(n).padStart(3, '0')}`)) n += 1; code = `SKU-${String(n).padStart(3, '0')}`; } return [...current, { id: newId, code, ...fields, stock: Number(data.stock) || 0 }]; });
      recordMovements([{ productId: newId, code: data.code || '', name: fields.name, type: 'cadastro', qty: Number(data.stock) || 0, balance: Number(data.stock) || 0, ref: 'Estoque inicial' }]);
      notify('Produto cadastrado.');
    }
    setEditingProduct(null); setModal(''); event.currentTarget.reset();
  };
  const openClient = (client = null) => { setEditingClient(client); setModal('client'); };
  const createClient = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!data.name) return notify('Informe o nome do cliente.');
    if (duplicateClient(clients, data, editingClient?.id)) return notify('Já existe outro cliente com esse CPF ou e-mail.');
    const fields = { name: data.name, email: data.email, tel: data.tel, doc: data.doc, city: data.city, segment: data.segment || editingClient?.segment || 'Novo' };
    if (editingClient) {
      setClients((current) => current.map((item) => item.id === editingClient.id ? { ...item, ...fields } : item));
      notify(`Cliente ${fields.name} atualizado.`);
    } else {
      setClients((current) => [...current, { id: nextId(current), ...fields, spent: 0 }]);
      notify('Cliente cadastrado.');
    }
    setEditingClient(null); setModal(''); event.currentTarget.reset();
  };
  const deleteProduct = (id) => {
    const product = products.find((p) => p.id === id);
    if (!window.confirm('Excluir este produto?')) return;
    setProducts((current) => current.filter((p) => p.id !== id));
    if (product) recordMovements([{ productId: product.id, code: product.code, name: product.name, type: 'exclusao', qty: -product.stock, balance: 0, ref: 'Produto excluído' }]);
  };
  const deleteClient = (id) => { if (window.confirm('Excluir este cliente?')) setClients((current) => current.filter((c) => c.id !== id)); };
  const stockEntry = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!Number.isInteger(Number(data.qty)) || Number(data.qty) <= 0) return notify('Informe uma quantidade inteira maior que zero.');
    if (Number(data.cost) < 0) return notify('O custo não pode ser negativo.');
    const entryProduct = products.find((p) => p.id === Number(data.product));
    setProducts((current) => current.map((p) => p.id === Number(data.product) ? { ...p, stock: p.stock + Number(data.qty), cost: Number(data.cost) || p.cost } : p));
    if (entryProduct) recordMovements([{ productId: entryProduct.id, code: entryProduct.code, name: entryProduct.name, type: 'entrada', qty: Number(data.qty), balance: entryProduct.stock + Number(data.qty), ref: 'Entrada manual' }]);
    setModal(''); event.currentTarget.reset(); notify('Entrada de estoque registrada.');
  };
  const openAdjust = (product) => { setAdjustId(product?.id ?? products[0]?.id ?? ''); setModal('adjust'); };
  const saveAdjust = (product, newStock) => {
    const result = adjustStock(product, newStock);
    if (!result) return notify('Informe uma quantidade inteira maior ou igual a zero.');
    if (result.kind === 'sem-alteracao') { setModal(''); return notify('Estoque sem alteração.'); }
    setProducts((current) => current.map((p) => p.id === product.id ? { ...p, stock: result.stock } : p));
    recordMovements([{ productId: product.id, code: product.code, name: product.name, type: 'ajuste', qty: result.delta, balance: result.stock, ref: 'Manutenção' }]);
    setCart((current) => current.map((line) => line.id === product.id ? { ...line, qty: Math.min(line.qty, result.stock) } : line).filter((line) => line.qty > 0));
    setModal('');
    notify(`Estoque de ${product.name}: ${product.stock} → ${result.stock} (${result.delta > 0 ? '+' : ''}${result.delta} ${result.kind === 'entrada' ? 'entrada' : 'saída'}).`);
  };
  const createFin = (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!data.desc || Number(data.value) <= 0) return notify('Preencha a descrição e o valor.');
    setFin((current) => [...current, { id: nextId(current), desc: data.desc, type: data.type, category: data.category || 'Geral', value: Number(data.value), date: data.date || today() }]);
    setModal(''); event.currentTarget.reset(); notify('Lançamento registrado.');
  };
  const cancelSale = (sale) => {
    if (isCancelledSale(sale)) return;
    if (!window.confirm(`Cancelar a venda #${String(sale.id).padStart(3, '0')} de ${brl(sale.total)}? O estoque e o financeiro serão estornados.`)) return;
    const result = cancelSaleRecord(sales, sale.id, today());
    if (!result) return notify('Esta venda já está cancelada.');
    setSales(result.sales);
    const returnedLines = (sale.lines || []).filter((line) => products.some((p) => p.id === line.productId));
    const missingLines = (sale.lines || []).filter((line) => !products.some((p) => p.id === line.productId));
    if (returnedLines.length) {
      setProducts((current) => current.map((p) => ({ ...p, stock: p.stock + (returnedLines.find((line) => line.productId === p.id)?.qty || 0) })));
      recordMovements(returnedLines.map((line) => ({ productId: line.productId, code: line.code, name: line.name, type: 'estorno', qty: line.qty, balance: products.find((p) => p.id === line.productId).stock + line.qty, ref: `Cancelamento venda #${String(sale.id).padStart(3, '0')}` })));
    }
    setFin((current) => [...current, { id: nextId(current), desc: `Estorno venda #${String(sale.id).padStart(3, '0')}`, type: 'saida', category: 'Estornos', value: sale.total, date: today() }]);
    setClients((current) => current.map((c) => (sale.clientId != null ? c.id === sale.clientId : c.name === sale.client) ? { ...c, spent: Math.max(0, c.spent - sale.total) } : c));
    notify(!sale.lines?.length
      ? `Venda #${String(sale.id).padStart(3, '0')} cancelada e financeiro estornado. Venda antiga sem itens: estoque não foi devolvido.`
      : missingLines.length
        ? `Venda #${String(sale.id).padStart(3, '0')} cancelada e financeiro estornado. ${missingLines.map((line) => line.name).join(', ')} não está mais no catálogo, estoque não devolvido.`
        : `Venda #${String(sale.id).padStart(3, '0')} cancelada, estoque e financeiro estornados.`);
  };
  const exportBackup = () => {
    const backup = { app: 'InNovaERP', version: 1, exportedAt: new Date().toISOString(), products, clients, sales, fin, movements, settings };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    link.download = 'innovaerp-backup.json'; link.click(); URL.revokeObjectURL(link.href);
    notify('Backup exportado.');
  };
  const importBackup = async (file) => {
    if (!file) return;
    const backup = parseBackup(await file.text());
    if (!backup) return notify('Arquivo de backup inválido, nada foi alterado.');
    if (!window.confirm('Importar o backup e substituir produtos, clientes, vendas, financeiro, histórico de movimentações e configurações atuais?')) return;
    setProducts(backup.products); setClients(backup.clients); setSales(backup.sales); setFin(backup.fin); setMovements(backup.movements); setSettings(backup.settings);
    setCart([]); notify('Backup importado.');
  };
  const resetDemo = () => {
    if (!window.confirm('Restaurar os dados de demonstração? Produtos, clientes, vendas, financeiro e histórico de movimentações atuais serão substituídos.')) return;
    setProducts(SEED.products); setClients(SEED.clients); setSales(SEED.sales); setFin(SEED.fin); setMovements([]);
    setSettings({ ...DEFAULT_SETTINGS }); setTheme('dark'); setCart([]);
    notify('Dados de demonstração restaurados.');
  };
  const exportCsv = (list = sales) => {
    const rows = [['Data', 'Venda', 'Cliente', 'Itens', 'Total', 'Pagamento', 'Status'], ...list.map((s) => [s.date, `#${s.id}`, s.client, s.items, (Number(s.total) || 0).toFixed(2), s.pay, isCancelledSale(s) ? 'cancelada' : 'paga'])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })); link.download = 'relatorio-vendas.csv'; link.click(); URL.revokeObjectURL(link.href);
  };

  const low = products.filter((p) => p.stock > 0 && p.stock <= p.min).length;
  const out = products.filter((p) => p.stock === 0).length;
  const revenue = activeSales(sales).reduce((sum, s) => sum + s.total, 0);
  const pageTitle = TITLES[page] || 'Dashboard';

  return <div className="erp-app">
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-logo"><div className="logo-icon">IE</div><div className="logo-text"><h2>InNovaERP</h2><span>{settings.company || 'InNovaIdeia'}</span></div></div>
      <nav>{NAV.map((group) => <div key={group.group}><div className="sidebar-section">{group.group}</div>{group.items.map(([id, icon, label]) => <button key={id} className={`nav-item ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setQuery(''); if (window.innerWidth <= 760) setCollapsed(true); }}><i className={`fa-solid fa-${icon}`} /><span>{label}</span>{id === 'pdv' && <span className="badge">Novo</span>}</button>)}</div>)}</nav>
      <div className="sidebar-bottom"><button className="nav-item" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><i className={`fa-solid fa-${theme === 'dark' ? 'sun' : 'moon'}`} /><span>Tema</span></button></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="topbar-toggle" onClick={() => setCollapsed((value) => !value)} aria-label="Alternar menu"><i className="fa-solid fa-bars" /></button><div className="topbar-title">{pageTitle}</div><div className="topbar-spacer" /><div className="topbar-search"><i className="fa-solid fa-magnifying-glass" /><input aria-label="Buscar" placeholder="Buscar…" value={query} onChange={(event) => setQuery(event.target.value)} /></div><button className="topbar-btn" title={`${low + out} alertas de estoque`} onClick={() => setPage('estoque')}><i className="fa-solid fa-bell" />{low + out > 0 && <span className="dot" />}</button><div className="topbar-avatar" title="Dione Castro Alves">DC</div></header>
      <div className="content">
        {page === 'dashboard' && <Dashboard revenue={revenue} sales={sales} clients={clients} products={products} low={low + out} go={setPage} />}
        {page === 'pdv' && <section className="page active"><div className="section-header"><div><h1>Ponto de Venda</h1><p>Registre vendas rapidamente</p></div><div className="header-actions"><select className="form-control" value={saleClient} onChange={(e) => setSaleClient(e.target.value)}><option value="">— Cliente (opcional) —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select><button className="btn btn-outline btn-sm" onClick={() => openProduct()}><i className="fa-solid fa-plus" /> Produto</button></div></div><div className="pdv-layout"><div className="pdv-products"><div className="pdv-filter"><div className="topbar-search"><i className="fa-solid fa-magnifying-glass" /><input placeholder="Buscar produto…" value={query} onChange={(e) => setQuery(e.target.value)} /></div></div><div className="product-grid">{filteredProducts.map((p) => <button key={p.id} disabled={!p.stock} className="product-card" onClick={() => addToCart(p)}><div className="p-icon">{p.emoji}</div><div className="p-name">{p.name}</div><div className="p-price">{brl(p.price)}</div><div className="p-stock">{p.stock ? `${p.stock} em estoque` : 'Esgotado'}</div></button>)}</div></div><div className="pdv-cart"><div className="card-header"><h3><i className="fa-solid fa-cart-shopping" /> Carrinho</h3><button className="btn btn-outline btn-sm" onClick={() => setCart([])}>Limpar</button></div><div className="cart-items">{cart.length ? cart.map((line) => <div className="cart-item" key={line.id}><div className="cart-item-name">{line.emoji} {line.name}</div><div className="cart-item-qty"><button className="cart-qty-btn" onClick={() => setQty(line.id, line.qty - 1)}>−</button><span className="cart-qty-val">{line.qty}</span><button className="cart-qty-btn" onClick={() => setQty(line.id, line.qty + 1)}>+</button></div><div className="cart-item-total">{brl(line.price * line.qty)}</div><button className="cart-item-del" onClick={() => setCart((current) => current.filter((x) => x.id !== line.id))} aria-label="Remover"><i className="fa-solid fa-trash" /></button></div>) : <div className="empty-state"><i className="fa-solid fa-cart-shopping" /><h4>Carrinho vazio</h4><p>Clique em um produto para adicionar</p></div>}</div><div className="cart-footer"><div className="cart-row"><span>Subtotal</span><span>{brl(subtotal)}</span></div><div className="cart-row"><span>Desconto</span><span className="discount-input"><input type="number" className="form-control" value={discount} min="0" max="100" onChange={(e) => setDiscount(e.target.value)} /> %</span></div><div className="cart-row total"><span>TOTAL</span><span>{brl(total)}</span></div><div className="pay-methods">{[['dinheiro', 'money-bill-wave', 'Dinheiro'], ['cartao', 'credit-card', 'Cartão'], ['pix', 'qrcode', 'Pix']].map(([value, icon, label]) => <button key={value} className={`pay-method ${pay === value ? 'selected' : ''}`} onClick={() => setPay(value)}><i className={`fa-solid fa-${icon}`} /><span>{label}</span></button>)}</div><button className="btn btn-success checkout-btn" onClick={finalizeSale}><i className="fa-solid fa-circle-check" /> Finalizar Venda</button></div></div></div></section>}
        {page === 'clientes' && <Clients clients={filteredClients} allCount={clients.length} onCreate={() => openClient()} onEdit={openClient} onDelete={deleteClient} />}
        {page === 'estoque' && <Inventory products={filteredProducts} all={products} low={low} out={out} onAdd={() => openProduct()} onEntry={() => setModal('stock')} onAdjust={openAdjust} onEdit={openProduct} onDelete={deleteProduct} movements={movements} />}
        {page === 'produtos' && <Products products={filteredProducts} onAdd={() => openProduct()} onEdit={openProduct} onDelete={deleteProduct} />}
        {page === 'relatorios' && <Reports sales={sales} products={products} clients={clients} tab={reportTab} setTab={setReportTab} exportCsv={exportCsv} onCancel={cancelSale} />}
        {page === 'financeiro' && <Finance fin={fin} onAdd={() => setModal('fin')} />}
        {page === 'configuracoes' && <Settings theme={theme} setTheme={setTheme} notify={notify} settings={settings} setSettings={setSettings} onExport={exportBackup} onImport={importBackup} onReset={resetDemo} onConnectApi={connectApi} />}
      </div>
    </main>
    {modal && <Modal title={{ product: editingProduct ? 'Editar Produto' : 'Novo Produto', client: editingClient ? 'Editar Cliente' : 'Novo Cliente', stock: 'Entrada de Estoque', adjust: 'Manutenção de Estoque', fin: 'Novo Lançamento' }[modal]} close={() => setModal('')}>
      {modal === 'product' && <form key={editingProduct?.id || 'novo'} onSubmit={createProduct}><div className="form-row"><Field label="Nome" name="name" required defaultValue={editingProduct?.name || ''} /><Field label="Código / SKU" name="code" defaultValue={editingProduct?.code || ''} /><Field label="Categoria" name="category" defaultValue={editingProduct?.category || ''} /><Field label="Emoji" name="emoji" defaultValue={editingProduct?.emoji || '📦'} /><Field label="Preço de venda" name="price" type="number" min="0.01" step="0.01" required defaultValue={editingProduct?.price ?? ''} /><Field label="Custo" name="cost" type="number" min="0" step="0.01" defaultValue={editingProduct?.cost ?? ''} />{!editingProduct && <Field label="Estoque inicial" name="stock" type="number" min="0" defaultValue="0" />}<Field label="Estoque mínimo" name="min" type="number" min="0" defaultValue={editingProduct?.min ?? settings.defaultMinStock} /></div>{editingProduct && <p className="settings-hint">Estoque atual: {editingProduct.stock} un. Para ajustar a quantidade, use a Manutenção de Estoque.</p>}<FormActions close={() => { setEditingProduct(null); setModal(''); }} /></form>}
      {modal === 'client' && <form key={editingClient?.id || 'novo'} onSubmit={createClient}><div className="form-row"><Field label="Nome" name="name" required defaultValue={editingClient?.name || ''} /><Field label="CPF" name="doc" defaultValue={editingClient?.doc || ''} /><Field label="E-mail" name="email" type="email" defaultValue={editingClient?.email || ''} /><Field label="Telefone" name="tel" defaultValue={editingClient?.tel || ''} /><Field label="Cidade" name="city" defaultValue={editingClient?.city || ''} /><div className="form-group"><label className="form-label" htmlFor="client-segment">Segmento</label><select id="client-segment" name="segment" className="form-control" defaultValue={editingClient?.segment || 'Novo'}><option>Novo</option><option>Regular</option><option>VIP</option></select></div></div><FormActions close={() => { setEditingClient(null); setModal(''); }} /></form>}
      {modal === 'stock' && <form onSubmit={stockEntry}><div className="form-group"><label className="form-label">Produto</label><select className="form-control" name="product" required>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stock} un.)</option>)}</select></div><div className="form-row"><Field label="Quantidade" name="qty" type="number" min="1" required /><Field label="Novo custo unitário (opcional)" name="cost" type="number" min="0" step="0.01" /></div><FormActions close={() => setModal('')} /></form>}
      {modal === 'adjust' && <StockAdjust products={products} initialId={adjustId} onSave={saveAdjust} close={() => setModal('')} />}
      {modal === 'fin' && <form onSubmit={createFin}><div className="form-row"><Field label="Descrição" name="desc" required /><div className="form-group"><label className="form-label">Tipo</label><select name="type" className="form-control"><option value="entrada">Entrada</option><option value="saida">Saída</option></select></div><Field label="Categoria" name="category" /><Field label="Valor" name="value" type="number" min="0.01" step="0.01" required /><Field label="Data" name="date" type="date" defaultValue={today()} /></div><FormActions close={() => setModal('')} /></form>}
    </Modal>}
    {toast && <div className="toast-container"><div className="toast success"><i className="fa-solid fa-circle-check" /><span>{toast}</span></div></div>}
  </div>;
}

function Dashboard({ revenue, sales, clients, products, low, go }) {
  const cards = [['Faturamento Total', brl(revenue), 'chart-line', 'blue'], ['Vendas Realizadas', activeSales(sales).length, 'receipt', 'teal'], ['Clientes Cadastrados', clients.length, 'users', 'yellow'], ['Alertas de Estoque', low, 'boxes-stacked', 'red']];
  const chart = last7Days(sales); const chartMax = Math.max(...chart.map((day) => day.revenue), 1); const stock = inventoryBreakdown(products);
  return <section className="page active"><div className="section-header"><div><h1>Dashboard</h1><p>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div><button className="btn btn-primary btn-sm" onClick={() => go('pdv')}><i className="fa-solid fa-plus" /> Nova Venda</button></div><div className="kpi-grid">{cards.map(([label, value, icon, color]) => <div className={`kpi-card ${color}`} key={label}><div className="kpi-icon"><i className={`fa-solid fa-${icon}`} /></div><div className="kpi-label">{label}</div><div className="kpi-value">{value}</div><div className="kpi-delta up">Visão geral</div></div>)}</div><div className="grid-60-40 dashboard-row"><div className="card"><div className="card-header"><div><h3>Vendas dos Últimos 7 Dias</h3><p>Receita por dia, das vendas registradas</p></div></div><div className="card-body"><div className="chart-bars">{chart.map((day, i) => <div className="chart-bar-wrap" key={day.iso} title={`${day.iso}: ${brl(day.revenue)}`}><div className={`chart-bar ${i % 2 ? 'teal' : ''}`} style={{ height: `${Math.max(4, Math.round(day.revenue / chartMax * 88))}px` }} /><span className="chart-bar-label">{day.label}</span></div>)}</div></div></div><div className="card"><div className="card-header"><div><h3>Estoque</h3><p>Condição atual do catálogo</p></div></div><div className="card-body inventory-summary"><div className="chart-donut" style={{ background: `conic-gradient(var(--success) 0% ${stock.availablePct}%, var(--warning) ${stock.availablePct}% ${stock.availablePct + stock.lowPct}%, var(--danger) ${stock.availablePct + stock.lowPct}% 100%)` }} /><div className="chart-legend"><div className="legend-item"><span className="legend-dot" style={{ background: 'var(--success)' }} />Disponíveis: {stock.available}</div><div className="legend-item"><span className="legend-dot" style={{ background: 'var(--warning)' }} />Estoque baixo: {stock.low}</div><div className="legend-item"><span className="legend-dot" style={{ background: 'var(--danger)' }} />Esgotados: {stock.out}</div></div></div></div></div><div className="card"><div className="card-header"><div><h3>Últimas Vendas</h3><p>Transações recentes</p></div><button className="btn btn-outline btn-sm" onClick={() => go('relatorios')}>Ver todas</button></div><div className="table-wrap"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Itens</th><th>Total</th><th>Pagamento</th><th>Status</th></tr></thead><tbody>{sales.slice(-5).reverse().map((s) => <tr key={s.id}><td>#{String(s.id).padStart(3, '0')}</td><td>{s.client}</td><td>{s.items}</td><td><strong>{brl(s.total)}</strong></td><td><span className="tag tag-neutral">{s.pay}</span></td><td>{isCancelledSale(s) ? <span className="tag tag-danger">Cancelada</span> : <span className="tag tag-success">Pago</span>}</td></tr>)}</tbody></table></div></div></section>;
}

function Clients({ clients, allCount, onCreate, onEdit, onDelete }) { return <section className="page active"><div className="section-header"><div><h1>Clientes</h1><p>{clients.length} de {allCount} cliente(s)</p></div><button className="btn btn-primary" onClick={onCreate}><i className="fa-solid fa-user-plus" /> Novo Cliente</button></div><DataTable headers={['#', 'Nome', 'E-mail', 'Telefone', 'Segmento', 'Total Gasto', 'Ações']}><>{clients.map((c) => <tr key={c.id}><td>{c.id}</td><td><strong>{c.name}</strong></td><td>{c.email || '—'}</td><td>{c.tel || '—'}</td><td><span className={`tag ${c.segment === 'VIP' ? 'tag-warning' : 'tag-info'}`}>{c.segment}</span></td><td>{brl(c.spent)}</td><td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => onEdit(c)} title="Editar cliente" aria-label={`Editar ${c.name}`}><i className="fa-solid fa-pen" /></button><button className="btn btn-danger btn-sm" onClick={() => onDelete(c.id)} title="Excluir"><i className="fa-solid fa-trash" /></button></div></td></tr>)}</></DataTable></section>; }
function Inventory({ products, all, low, out, onAdd, onEntry, onAdjust, onEdit, onDelete, movements }) { const value = all.reduce((sum, p) => sum + p.cost * p.stock, 0); return <section className="page active"><div className="section-header"><div><h1>Estoque</h1><p>Controle de inventário</p></div><div className="header-actions"><button className="btn btn-outline btn-sm" onClick={() => onAdjust()}><i className="fa-solid fa-sliders" /> Manutenção</button><button className="btn btn-outline btn-sm" onClick={onEntry}><i className="fa-solid fa-arrow-down" /> Entrada</button><button className="btn btn-primary" onClick={onAdd}><i className="fa-solid fa-plus" /> Produto</button></div></div><div className="kpi-grid">{[['Total de SKUs', all.length, 'blue'], ['Estoque Baixo', low, 'yellow'], ['Sem Estoque', out, 'red'], ['Valor em Estoque', brl(value), 'teal']].map(([label, val, color]) => <div className={`kpi-card ${color}`} key={label}><div className="kpi-label">{label}</div><div className="kpi-value">{val}</div></div>)}</div><DataTable headers={['Código', 'Produto', 'Categoria', 'Preço', 'Custo', 'Estoque', 'Mínimo', 'Status', 'Ações']}><>{products.map((p) => <tr key={p.id}><td><code>{p.code}</code></td><td><strong>{p.emoji} {p.name}</strong></td><td>{p.category}</td><td>{brl(p.price)}</td><td>{brl(p.cost)}</td><td>{p.stock}</td><td>{p.min}</td><td><span className={`tag ${p.stock === 0 ? 'tag-danger' : p.stock <= p.min ? 'tag-warning' : 'tag-success'}`}>{p.stock === 0 ? 'Esgotado' : p.stock <= p.min ? 'Baixo' : 'OK'}</span></td><td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => onEdit(p)} title="Editar produto" aria-label={`Editar ${p.name}`}><i className="fa-solid fa-pen" /></button><button className="btn btn-outline btn-sm" onClick={() => onAdjust(p)} title="Manutenção de estoque" aria-label={`Manutenção de estoque de ${p.name}`}><i className="fa-solid fa-sliders" /></button><button className="btn btn-danger btn-sm" onClick={() => onDelete(p.id)} aria-label="Excluir produto"><i className="fa-solid fa-trash" /></button></div></td></tr>)}</></DataTable><div className="card movements-card"><div className="card-header"><div><h3>Histórico de Movimentações</h3><p>Últimas {Math.min(movements.length, 20)} de {movements.length} movimentação(ões)</p></div></div>{movements.length ? <div className="table-wrap"><table><thead><tr><th>Data</th><th>Tipo</th><th>Produto</th><th>Quantidade</th><th>Saldo</th><th>Referência</th></tr></thead><tbody>{movements.slice(-20).reverse().map((m) => <tr key={m.id}><td>{m.date}</td><td><span className={`tag ${m.qty > 0 ? 'tag-success' : 'tag-danger'}`}>{MOVEMENT_LABELS[m.type] || m.type}</span></td><td><strong>{m.name}</strong>{m.code ? <> <code>{m.code}</code></> : null}</td><td><strong>{m.qty > 0 ? '+' : ''}{m.qty}</strong></td><td>{m.balance}</td><td>{m.ref || '—'}</td></tr>)}</tbody></table></div> : <div className="empty-state"><i className="fa-solid fa-clock-rotate-left" /><h4>Sem movimentações ainda</h4><p>Entradas, ajustes, vendas e estornos aparecem aqui.</p></div>}</div></section>; }
function Products({ products, onAdd, onEdit, onDelete }) { return <section className="page active"><div className="section-header"><div><h1>Produtos</h1><p>Catálogo completo</p></div><button className="btn btn-primary" onClick={onAdd}><i className="fa-solid fa-plus" /> Novo Produto</button></div><DataTable headers={['Código', 'Nome', 'Categoria', 'Preço Venda', 'Custo', 'Margem', 'Estoque', 'Ações']}><>{products.map((p) => <tr key={p.id}><td><code>{p.code}</code></td><td><strong>{p.emoji} {p.name}</strong></td><td>{p.category}</td><td>{brl(p.price)}</td><td>{brl(p.cost)}</td><td>{p.price ? `${Math.round((p.price - p.cost) / p.price * 100)}%` : '—'}</td><td>{p.stock}</td><td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => onEdit(p)} title="Editar produto" aria-label={`Editar ${p.name}`}><i className="fa-solid fa-pen" /></button><button className="btn btn-danger btn-sm" onClick={() => onDelete(p.id)} aria-label="Excluir produto"><i className="fa-solid fa-trash" /></button></div></td></tr>)}</></DataTable></section>; }
function PeriodFilter({ preset, setPreset, from, setFrom, to, setTo }) {
  return <div className="period-filter"><div className="report-tabs period-tabs">{[['tudo', 'Tudo'], ['hoje', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias'], ['custom', 'Personalizado']].map(([id, label]) => <button className={`report-tab ${preset === id ? 'active' : ''}`} key={id} onClick={() => setPreset(id)}>{label}</button>)}</div>{preset === 'custom' && <div className="period-dates"><label>De <input type="date" className="form-control" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>Até <input type="date" className="form-control" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}</div>;
}
function usePeriod() {
  const [preset, setPreset] = useState('tudo');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return { preset, setPreset, from, setFrom, to, setTo, range: periodRange(preset, today(), { from, to }) };
}
function Reports({ sales, products, clients, tab, setTab, exportCsv, onCancel }) {
  const period = usePeriod();
  const filtered = sales.filter((s) => inPeriod(s.date, period.range));
  const active = activeSales(filtered);
  const revenue = active.reduce((sum, s) => sum + s.total, 0);
  const clientRows = clients.map((c) => ({ client: c, count: clientPurchaseCount(filtered, c), spent: active.filter((s) => (s.clientId != null ? s.clientId === c.id : s.client === c.name)).reduce((sum, s) => sum + s.total, 0) })).sort((a, b) => b.spent - a.spent);
  return <section className="page active"><div className="section-header"><div><h1>Relatórios</h1><p>Análise e desempenho</p></div><button className="btn btn-outline btn-sm" onClick={() => exportCsv(filtered)}><i className="fa-solid fa-download" /> Exportar CSV</button></div><PeriodFilter {...period} /><div className="report-tabs">{[['vendas', 'Vendas'], ['produtos', 'Produtos'], ['clientes', 'Clientes']].map(([id, label]) => <button className={`report-tab ${tab === id ? 'active' : ''}`} key={id} onClick={() => setTab(id)}>{label}</button>)}</div>{tab === 'vendas' && <><div className="kpi-grid">{[['Receita Total', brl(revenue)], ['Nº de Vendas', active.length], ['Ticket Médio', brl(active.length ? revenue / active.length : 0)], ['Descontos', brl(active.reduce((sum, s) => sum + s.subtotal - s.total, 0))]].map(([label, value]) => <div className="kpi-card blue" key={label}><div className="kpi-label">{label}</div><div className="kpi-value">{value}</div></div>)}</div><DataTable headers={['Data', 'Venda', 'Cliente', 'Itens', 'Subtotal', 'Desconto', 'Total', 'Pagamento', 'Status', 'Ações']}><>{filtered.slice().reverse().map((s) => <tr key={s.id} className={isCancelledSale(s) ? 'row-cancelled' : ''}><td>{s.date}</td><td>#{String(s.id).padStart(3, '0')}</td><td>{s.client}</td><td>{s.items}</td><td>{brl(s.subtotal)}</td><td>{s.discount}%</td><td><strong>{brl(s.total)}</strong></td><td>{s.pay}</td><td>{isCancelledSale(s) ? <span className="tag tag-danger">Cancelada</span> : <span className="tag tag-success">Paga</span>}</td><td>{!isCancelledSale(s) && <button className="btn btn-danger btn-sm" onClick={() => onCancel(s)} title="Cancelar venda com estorno">Cancelar</button>}</td></tr>)}</></DataTable></>}{tab === 'produtos' && <DataTable headers={['Produto', 'Preço', 'Estoque', 'Margem', 'Vendidos', 'Receita']}><>{productSalesReport(filtered, products).map(({ product: p, qty, revenue: productRevenue }) => <tr key={p.id}><td>{p.emoji} {p.name}</td><td>{brl(p.price)}</td><td>{p.stock}</td><td>{p.price ? `${Math.round((p.price - p.cost) / p.price * 100)}%` : '—'}</td><td>{qty}</td><td>{brl(productRevenue)}</td></tr>)}</></DataTable>}{tab === 'clientes' && <DataTable headers={['Cliente', 'Compras no período', 'Total no período', 'Segmento']}><>{clientRows.map(({ client: c, count, spent }) => <tr key={c.id}><td><strong>{c.name}</strong></td><td>{count}</td><td>{brl(spent)}</td><td>{c.segment}</td></tr>)}</></DataTable>}</section>;
}
function Finance({ fin, onAdd }) {
  const period = usePeriod();
  const filtered = fin.filter((item) => inPeriod(item.date, period.range));
  const enter = filtered.filter((item) => item.type === 'entrada').reduce((sum, item) => sum + item.value, 0);
  const exit = filtered.filter((item) => item.type === 'saida').reduce((sum, item) => sum + item.value, 0);
  return <section className="page active"><div className="section-header"><div><h1>Financeiro</h1><p>Entradas, saídas e fluxo de caixa</p></div><button className="btn btn-primary" onClick={onAdd}><i className="fa-solid fa-plus" /> Lançamento</button></div><PeriodFilter {...period} /><div className="kpi-grid">{[['Total Entradas', brl(enter), 'teal'], ['Total Saídas', brl(exit), 'red'], ['Saldo', brl(enter - exit), enter >= exit ? 'blue' : 'red']].map(([label, value, color]) => <div className={`kpi-card ${color}`} key={label}><div className="kpi-label">{label}</div><div className="kpi-value">{value}</div></div>)}</div><DataTable headers={['Data', 'Descrição', 'Tipo', 'Categoria', 'Valor']}><>{filtered.slice().reverse().map((item) => <tr key={item.id}><td>{item.date}</td><td>{item.desc}</td><td><span className={`tag ${item.type === 'entrada' ? 'tag-success' : 'tag-danger'}`}>{item.type === 'entrada' ? 'Entrada' : 'Saída'}</span></td><td>{item.category}</td><td><strong>{item.type === 'entrada' ? '+' : '−'} {brl(item.value)}</strong></td></tr>)}</></DataTable></section>;
}
function Settings({ theme, setTheme, notify, settings, setSettings, onExport, onImport, onReset, onConnectApi }) {
  const [form, setForm] = useState(settings);
  const [formTheme, setFormTheme] = useState(theme);\n  const [apiUsername, setApiUsername] = useState('');\n  const [apiPassword, setApiPassword] = useState('');\n  const [apiBusy, setApiBusy] = useState(false);\n  const [apiResult, setApiResult] = useState('');
  const save = (event) => {
    event.preventDefault();
    setSettings(normalizeSettings(form));
    setTheme(formTheme);
    notify('Configurações salvas e aplicadas.');
  };
  const field = (key) => ({ value: form[key], onChange: (event) => setForm((current) => ({ ...current, [key]: event.target.value })) });
  const accentNames = { roxo: 'Roxo', teal: 'Verde-azulado', laranja: 'Laranja', rosa: 'Rosa' };
  return <section className="page active">
    <div className="section-header"><div><h1>Configurações</h1><p>Personalizar sistema</p></div></div>
    <form onSubmit={save}><div className="grid-2 settings-grid">
      <div className="card"><div className="card-header"><h3>Empresa</h3></div><div className="card-body">
        <div className="form-group"><label className="form-label" htmlFor="settings-company">Nome da Empresa</label><input id="settings-company" className="form-control" {...field('company')} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-doc">CNPJ</label><input id="settings-doc" className="form-control" placeholder="00.000.000/0001-00" {...field('doc')} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-address">Endereço</label><input id="settings-address" className="form-control" placeholder="Rua, Número, Cidade" {...field('address')} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-tel">Telefone</label><input id="settings-tel" className="form-control" placeholder="(00) 00000-0000" {...field('tel')} /></div>
        <p className="settings-hint">O nome da empresa aparece na barra lateral.</p>
      </div></div>
      <div className="card"><div className="card-header"><h3>Aparência</h3></div><div className="card-body">
        <div className="form-group"><label className="form-label" htmlFor="settings-theme">Tema</label><select id="settings-theme" className="form-control" value={formTheme} onChange={(event) => setFormTheme(event.target.value)}><option value="dark">Escuro</option><option value="light">Claro</option></select></div>
        <div className="form-group"><label className="form-label">Cor de destaque</label><div className="accent-options">{Object.entries(ACCENTS).map(([key, [color]]) => <button key={key} type="button" className={`accent-option ${form.accent === key ? 'selected' : ''}`} onClick={() => setForm((current) => ({ ...current, accent: key }))} aria-pressed={form.accent === key}><span className="accent-swatch" style={{ background: color }} />{accentNames[key]}</button>)}</div></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-density">Densidade</label><select id="settings-density" className="form-control" {...field('density')}><option value="confortavel">Confortável</option><option value="compacta">Compacta</option></select></div>
        <label className="settings-check"><input type="checkbox" checked={form.startCollapsed} onChange={(event) => setForm((current) => ({ ...current, startCollapsed: event.target.checked }))} /> Abrir com a barra lateral recolhida</label>
      </div></div>
      <div className="card"><div className="card-header"><h3>PDV e Estoque</h3></div><div className="card-body">
        <div className="form-group"><label className="form-label" htmlFor="settings-pay">Forma de pagamento padrão</label><select id="settings-pay" className="form-control" {...field('defaultPay')}><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option><option value="pix">Pix</option></select></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-min-stock">Estoque mínimo padrão de produto novo</label><input id="settings-min-stock" className="form-control" type="number" min="0" step="1" {...field('defaultMinStock')} /></div>
        <div className="form-group"><label className="form-label">Versão</label><div className="form-control">InNovaERP v2.2 – InNovaIdeia</div></div>
      </div></div>
      <div className="card"><div className="card-header"><h3>Conexão com API Django</h3></div><div className="card-body">
        <p className="settings-hint">Pré-validação segura do backend: verifica saúde, autenticação JWT e leitura dos módulos. Não importa nem sobrescreve os dados locais.</p>
        <div className="form-group"><label className="form-label" htmlFor="settings-api-url">URL base da API</label><input id="settings-api-url" className="form-control" placeholder="https://sua-api.onrender.com" value={form.apiBaseUrl || ''} onChange={(event) => setForm((current) => ({ ...current, apiBaseUrl: event.target.value }))} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-api-company">ID da empresa (UUID)</label><input id="settings-api-company" className="form-control" placeholder="UUID da Company cadastrada no Django Admin" value={form.apiCompanyId || ''} onChange={(event) => setForm((current) => ({ ...current, apiCompanyId: event.target.value }))} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-api-user">Usuário Django</label><input id="settings-api-user" className="form-control" autoComplete="username" value={apiUsername} onChange={(event) => setApiUsername(event.target.value)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="settings-api-password">Senha Django</label><input id="settings-api-password" className="form-control" type="password" autoComplete="current-password" value={apiPassword} onChange={(event) => setApiPassword(event.target.value)} /></div>
        <div className="settings-actions"><button type="button" className="btn btn-outline" disabled={apiBusy} onClick={async () => {
          setApiBusy(true); setApiResult('');
          try {
            const counts = await onConnectApi({ ...form, username: apiUsername, password: apiPassword });
            setApiResult(`Conexão autenticada. Leitura: ${counts.products} produtos, ${counts.customers} clientes, ${counts.sales} vendas e ${counts.finance} lançamentos. Dados locais não foram alterados.`);
          } catch (error) { setApiResult(error.message || 'Falha ao conectar à API.'); }
          finally { setApiBusy(false); }
        }}><i className="fa-solid fa-plug" /> {apiBusy ? 'Testando…' : 'Testar API e autenticação'}</button></div>
        {apiResult && <p className="settings-hint" role="status">{apiResult}</p>}
      </div></div>
      <div className="card"><div className="card-header"><h3>Dados</h3></div><div className="card-body">
        <p className="settings-hint">Os dados ficam neste navegador. Exporte um backup para guardar ou levar para outro aparelho.</p>
        <div className="settings-actions">
          <button type="button" className="btn btn-outline" onClick={onExport}><i className="fa-solid fa-download" /> Exportar backup</button>
          <label className="btn btn-outline settings-import"><i className="fa-solid fa-upload" /> Importar backup<input type="file" accept="application/json,.json" hidden onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ''; }} /></label>
          <button type="button" className="btn btn-danger" onClick={onReset}><i className="fa-solid fa-rotate-left" /> Restaurar demonstração</button>
        </div>
      </div></div>
    </div>
    <div className="settings-save"><button className="btn btn-primary" type="submit"><i className="fa-solid fa-floppy-disk" /> Salvar configurações</button></div>
    </form>
  </section>;
}
function StockAdjust({ products, initialId, onSave, close }) {
  const [productId, setProductId] = useState(initialId || products[0]?.id || '');
  const product = products.find((p) => p.id === Number(productId)) || products[0];
  const [value, setValue] = useState(product?.stock ?? 0);
  if (!product) return <p>Nenhum produto cadastrado.</p>;
  const max = Math.max(stockSliderMax(product), Number(value) || 0);
  const result = adjustStock(product, value);
  const status = value === 0 ? ['Esgotado', 'tag-danger'] : value <= product.min ? ['Baixo', 'tag-warning'] : ['OK', 'tag-success'];
  const changeProduct = (id) => { setProductId(id); const next = products.find((p) => p.id === Number(id)); setValue(next?.stock ?? 0); };
  return <form onSubmit={(event) => { event.preventDefault(); onSave(product, value); }}>
    <div className="form-group"><label className="form-label" htmlFor="adjust-product">Produto</label><select id="adjust-product" className="form-control" value={product.id} onChange={(event) => changeProduct(event.target.value)}>{products.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.name} ({p.stock} un.)</option>)}</select></div>
    <div className="stock-adjust-values"><div><span>Atual</span><strong>{product.stock}</strong></div><i className="fa-solid fa-arrow-right" /><div><span>Novo estoque</span><strong>{value}</strong></div><span className={`tag ${status[1]}`}>{status[0]}</span></div>
    <div className="form-group"><label className="form-label" htmlFor="adjust-slider">Quantidade em estoque</label><input id="adjust-slider" className="stock-slider" type="range" min="0" max={max} step="1" value={Math.min(value, max)} onChange={(event) => setValue(Number(event.target.value))} aria-valuetext={`${value} unidades`} /><div className="stock-slider-scale"><span>0</span><span>Mínimo: {product.min}</span><span>{max}</span></div></div>
    <div className="form-row"><div className="form-group"><label className="form-label" htmlFor="adjust-number">Ou digite a quantidade</label><input id="adjust-number" className="form-control" type="number" min="0" step="1" value={value} onChange={(event) => setValue(event.target.value === '' ? 0 : Number(event.target.value))} /></div><div className="form-group"><label className="form-label">Diferença</label><div className="form-control stock-adjust-delta">{result && result.delta !== 0 ? `${result.delta > 0 ? '+' : ''}${result.delta} (${result.kind === 'entrada' ? 'entrada' : 'saída'})` : 'Sem alteração'}</div></div></div>
    <FormActions close={close} />
  </form>;
}
function DataTable({ headers, children }) { return <div className="card"><div className="table-wrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div></div>; }
function Field({ label, name, type = 'text', ...props }) { return <div className="form-group"><label className="form-label" htmlFor={name}>{label}</label><input id={name} name={name} type={type} className="form-control" {...props} /></div>; }
function FormActions({ close }) { return <div className="modal-actions"><button className="btn btn-outline" type="button" onClick={close}>Cancelar</button><button className="btn btn-primary" type="submit"><i className="fa-solid fa-floppy-disk" /> Salvar</button></div>; }
function Modal({ title, close, children }) { return <div className="modal-overlay open" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><header className="modal-header"><h3 id="modal-title">{title}</h3><button className="modal-close" onClick={close} aria-label="Fechar"><i className="fa-solid fa-xmark" /></button></header><div className="modal-body">{children}</div></section></div>; }

export default App;
