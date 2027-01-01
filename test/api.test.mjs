import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError, createErpApi, unwrapResults } from "../src/lib/api.js";

test("API client normalizes base URL and sends tenant and bearer headers", async () => {
  let captured;
  const api = createErpApi({
    baseUrl: "https://erp.example.com///", companyId: "company-uuid", token: "jwt-token",
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ results: [] }) };
    },
  });
  await api.products();
  assert.equal(captured.url, "https://erp.example.com/api/v1/products/");
  assert.equal(captured.options.headers["X-Company-ID"], "company-uuid");
  assert.equal(captured.options.headers.Authorization, "Bearer jwt-token");
});

test("login posts credentials without bearer token", async () => {
  let captured;
  const api = createErpApi({
    baseUrl: "https://erp.example.com", companyId: "company-uuid",
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ access: "access-token", refresh: "refresh-token" }) };
    },
  });
  const result = await api.login("operator", "secret");
  assert.equal(result.access, "access-token");
  assert.equal(captured.url, "https://erp.example.com/api/v1/auth/token/");
  assert.equal(captured.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(captured.options.body), { username: "operator", password: "secret" });
});

test("HTTP errors preserve status and useful detail", async () => {
  const api = createErpApi({
    baseUrl: "https://erp.example.com", companyId: "company-uuid",
    fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ detail: "Membership inválido." }) }),
  });
  await assert.rejects(api.products(), (error) =>
    error instanceof ApiError && error.status === 403 && error.message === "Membership inválido.");
});

test("network failures are translated to an actionable API error", async () => {
  const api = createErpApi({
    baseUrl: "https://erp.example.com", companyId: "company-uuid",
    fetchImpl: async () => { throw new Error("network"); },
  });
  await assert.rejects(api.health(), /Verifique URL, rede e CORS/);
});

test("paginated and plain list payloads are supported", () => {
  assert.deepEqual(unwrapResults([{ id: 1 }]), [{ id: 1 }]);
  assert.deepEqual(unwrapResults({ count: 1, results: [{ id: 2 }] }), [{ id: 2 }]);
  assert.deepEqual(unwrapResults({ detail: "not a list" }), []);
});

test("client rejects missing tenant configuration", () => {
  assert.throws(() => createErpApi({ baseUrl: "https://erp.example.com", companyId: "" }), ApiError);
});


import {
  mapProductFromApi, mapProductToApi, mapCustomerFromApi, mapCustomerToApi,
  mapSaleFromApi, mapCheckoutToApi, mapFinanceFromApi, mapExpenseToApi,
} from "../src/lib/api.js";

test("product and customer adapters preserve UUIDs and translate field names", () => {
  assert.deepEqual(mapProductFromApi({ id: "uuid-p", sku: "SKU-1", name: "Produto", price: "12.50", cost: "5", stock: 3, min_stock: 2 }), {
    id: "uuid-p", code: "SKU-1", name: "Produto", category: "Geral", emoji: "📦",
    price: 12.5, cost: 5, stock: 3, min: 2, active: true,
  });
  assert.equal(mapProductToApi({ name: "Produto", code: "SKU-1", price: 12.5, cost: 5, min: 2 }).sku, "SKU-1");
  assert.equal(mapCustomerFromApi({ id: "uuid-c", name: "Ana", document: "123", phone: "999" }).id, "uuid-c");
  assert.deepEqual(mapCustomerToApi({ name: "Ana", doc: "123", tel: "999" }), { name: "Ana", document: "123", email: "", phone: "999" });
});

test("checkout adapter converts UI percentage discount to backend currency amount", () => {
  const payload = mapCheckoutToApi({
    cart: [{ id: "product-uuid", price: 100, qty: 2 }], discount: 10, pay: "pix", clientId: "customer-uuid",
  });
  assert.deepEqual(payload, {
    items: [{ product: "product-uuid", quantity: 2 }], discount: "20.00",
    payment_method: "pix", customer: "customer-uuid",
  });
});

test("sale adapter translates backend cancellation and financial amount discount", () => {
  const sale = mapSaleFromApi({
    id: "sale-uuid", subtotal: "200.00", discount: "20.00", total: "180.00",
    payment_method: "card", status: "cancelled", created_at: "2027-01-01T12:00:00Z",
    items: [{ product: "product-uuid", product_name: "Produto", sku: "SKU", quantity: 2, unit_price: "100", line_total: "200" }],
  });
  assert.equal(sale.id, "sale-uuid");
  assert.equal(sale.discount, 10);
  assert.equal(sale.status, "cancelada");
  assert.equal(sale.pay, "cartao");
  assert.equal(sale.lines[0].productId, "product-uuid");
});

test("finance adapter maps income and expense without changing amounts", () => {
  assert.deepEqual(mapFinanceFromApi({ id: "fin-uuid", description: "Aluguel", kind: "expense", amount: "1200", occurred_on: "2027-01-01" }), {
    id: "fin-uuid", desc: "Aluguel", type: "saida", category: "", value: 1200, date: "2027-01-01",
  });
  assert.equal(mapExpenseToApi({ desc: "Aluguel", value: 1200, date: "2027-01-01" }).amount, "1200.00");
});


test("domain methods call the documented API routes and methods", async () => {
  const calls = [];
  const api = createErpApi({
    baseUrl: "https://erp.example.com", companyId: "company-uuid", token: "jwt",
    fetchImpl: async (url, options) => {
      calls.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
      return { ok: true, status: 200, json: async () => ({ id: "ok" }) };
    },
  });
  await api.createProduct({ name: "A" });
  await api.updateProduct("product-uuid", { name: "B" });
  await api.adjustStock("product-uuid", 2, "Contagem");
  await api.createCustomer({ name: "Ana" });
  await api.checkout({ items: [] });
  await api.cancelSale("sale-uuid", "Solicitação");
  await api.createExpense({ description: "Internet", amount: "80.00" });
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    ["https://erp.example.com/api/v1/products/", "POST"],
    ["https://erp.example.com/api/v1/products/product-uuid/", "PATCH"],
    ["https://erp.example.com/api/v1/products/product-uuid/stock-adjustment/", "POST"],
    ["https://erp.example.com/api/v1/customers/", "POST"],
    ["https://erp.example.com/api/v1/sales/checkout/", "POST"],
    ["https://erp.example.com/api/v1/sales/sale-uuid/cancel/", "POST"],
    ["https://erp.example.com/api/v1/finance/", "POST"],
  ]);
  assert.deepEqual(calls[2].body, { quantity_delta: 2, reason: "Contagem" });
});
