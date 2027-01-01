const cleanBaseUrl = (value) => String(value || "").trim().replace(/\\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

export function createErpApi({ baseUrl, companyId, token = "", fetchImpl = fetch }) {
  const base = cleanBaseUrl(baseUrl);
  if (!base) throw new ApiError("Informe a URL da API.");
  if (!companyId) throw new ApiError("Informe o identificador da empresa.");

  async function request(path, { method = "GET", body, auth = true } = {}) {
    const headers = { Accept: "application/json", "X-Company-ID": companyId };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    let response;
    try {
      response = await fetchImpl(`${base}/api/v1/${String(path).replace(/^\\/+/, "")}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Não foi possível alcançar a API. Verifique URL, rede e CORS.");
    }
    let payload = null;
    try { payload = await response.json(); } catch { /* resposta sem JSON */ }
    if (!response.ok) {
      const detail = payload?.detail || payload?.message || Object.values(payload || {}).flat().join(" ");
      throw new ApiError(detail || `Falha na API (HTTP ${response.status}).`, response.status, payload);
    }
    return payload;
  }

  return {
    health: () => request("health/", { auth: false }),
    login: async (username, password) => {
      if (!username || !password) throw new ApiError("Informe usuário e senha.");
      const result = await request("auth/token/", {
        method: "POST", auth: false, body: { username, password },
      });
      if (!result?.access) throw new ApiError("A API não retornou um token de acesso válido.");
      return result;
    },
    products: () => request("products/"),
    createProduct: (payload) => request("products/", { method: "POST", body: payload }),
    updateProduct: (id, payload) => request(`products/${encodeURIComponent(id)}/`, { method: "PATCH", body: payload }),
    deleteProduct: (id) => request(`products/${encodeURIComponent(id)}/`, { method: "DELETE" }),
    adjustStock: (id, quantityDelta, reason) => request(`products/${encodeURIComponent(id)}/stock-adjustment/`, {
      method: "POST", body: { quantity_delta: quantityDelta, reason },
    }),
    customers: () => request("customers/"),
    createCustomer: (payload) => request("customers/", { method: "POST", body: payload }),
    updateCustomer: (id, payload) => request(`customers/${encodeURIComponent(id)}/`, { method: "PATCH", body: payload }),
    deleteCustomer: (id) => request(`customers/${encodeURIComponent(id)}/`, { method: "DELETE" }),
    sales: () => request("sales/"),
    checkout: (payload) => request("sales/checkout/", { method: "POST", body: payload }),
    cancelSale: (id, reason = "") => request(`sales/${encodeURIComponent(id)}/cancel/`, {
      method: "POST", body: { reason },
    }),
    finance: () => request("finance/"),
    createExpense: (payload) => request("finance/", { method: "POST", body: payload }),
  };
}

export function unwrapResults(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

const number = (value) => Number(value) || 0;
const paymentToUi = (value) => ({ cash: "dinheiro", pix: "pix", card: "cartao", credit_card: "cartao" }[value] || value || "dinheiro");
const paymentToApi = (value) => ({ dinheiro: "cash", pix: "pix", cartao: "card" }[value] || value || "cash");

export function mapProductFromApi(item) {
  return {
    id: String(item.id), code: item.sku || "", name: item.name || "",
    category: item.category || "Geral", emoji: "📦", price: number(item.price),
    cost: number(item.cost), stock: number(item.stock), min: number(item.min_stock),
    active: item.active !== false,
  };
}

export function mapProductToApi(item) {
  return {
    name: item.name, sku: item.code, category: item.category || "",
    price: number(item.price).toFixed(2), cost: number(item.cost).toFixed(2),
    min_stock: Math.max(0, Math.trunc(number(item.min))),
  };
}

export function mapCustomerFromApi(item) {
  return {
    id: String(item.id), name: item.name || "", doc: item.document || "",
    email: item.email || "", tel: item.phone || "", city: "",
    segment: "Regular", spent: 0,
  };
}

export function mapCustomerToApi(item) {
  return {
    name: item.name, document: item.doc || "", email: item.email || "",
    phone: item.tel || "",
  };
}

export function mapSaleFromApi(item) {
  const subtotal = number(item.subtotal);
  const discountAmount = number(item.discount);
  const date = item.created_at ? String(item.created_at).slice(0, 10) : "";
  const lines = (item.items || []).map((line) => ({
    productId: String(line.product), code: line.sku || "", name: line.product_name || "",
    qty: number(line.quantity), price: number(line.unit_price),
    grossTotal: number(line.unit_price) * number(line.quantity),
    total: number(line.line_total),
  }));
  return {
    id: String(item.id), clientId: item.customer ? String(item.customer) : null,
    client: item.customer_name || "Consumidor Final",
    items: lines.reduce((sum, line) => sum + line.qty, 0),
    lines, subtotal, discount: subtotal > 0 ? Math.round((discountAmount / subtotal) * 10000) / 100 : 0,
    discountAmount, total: number(item.total), pay: paymentToUi(item.payment_method),
    date, status: item.status === "cancelled" ? "cancelada" : "paga",
  };
}

export function mapCheckoutToApi({ cart, discount, clientId, pay }) {
  const subtotal = cart.reduce((sum, line) => sum + number(line.price) * number(line.qty), 0);
  return {
    items: cart.map((line) => ({ product: String(line.id), quantity: Math.trunc(number(line.qty)) })),
    discount: (subtotal * Math.min(100, Math.max(0, number(discount))) / 100).toFixed(2),
    payment_method: paymentToApi(pay),
    ...(clientId ? { customer: String(clientId) } : {}),
  };
}

export function mapFinanceFromApi(item) {
  return {
    id: String(item.id), desc: item.description || "", type: item.kind === "income" ? "entrada" : "saida",
    category: item.category || "", value: number(item.amount),
    date: item.occurred_on || (item.created_at ? String(item.created_at).slice(0, 10) : ""),
  };
}

export function mapExpenseToApi(item) {
  return {
    description: item.desc, category: item.category || "",
    amount: number(item.value).toFixed(2), occurred_on: item.date || undefined,
  };
}
