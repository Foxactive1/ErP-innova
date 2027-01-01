const cleanBaseUrl = (value) => String(value || "").trim().replace(/\/+$/, "");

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
      response = await fetchImpl(`${base}/api/v1/${String(path).replace(/^\/+/, "")}`, {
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
    customers: () => request("customers/"),
    sales: () => request("sales/"),
    finance: () => request("finance/"),
  };
}

export function unwrapResults(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}
