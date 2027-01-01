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
