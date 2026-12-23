"use client";

import { useState, useRef } from "react";

export function ShopifyDataImporter() {
  const [tab, setTab] = useState<"customers" | "orders" | "api">("customers");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    message: string;
    stats?: Record<string, number | string>;
  } | null>(null);

  // API tab state
  const [domain, setDomain] = useState("");
  const [token, setToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [shopInfo, setShopInfo] = useState<{ name: string; currency: string } | null>(null);
  const [apiOptions, setApiOptions] = useState({
    products: true,
    customers: true,
    orders: true,
    download_images: true,
    create_missing: true,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleCsvImport(mode: "customers_csv" | "orders_csv") {
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);

    const formData = new FormData();
    formData.set("mode", mode);
    formData.set("file", file);

    try {
      const res = await fetch("/api/admin/tools/shopify", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Import failed.");
      } else {
        const stats = data.result || {};
        const title = mode === "customers_csv" ? "Customers" : "Orders";
        setResult({
          message: `${title} imported successfully!`,
          stats: {
            "Created": stats.created ?? 0,
            ...(stats.updated !== undefined ? { "Updated": stats.updated } : {}),
            ...(stats.skipped !== undefined ? { "Skipped": stats.skipped } : {}),
            "Failed": stats.failed ?? 0,
          },
        });
        setFile(null);
      }
    } catch {
      setError("Network or server error during import.");
    } finally {
      setLoading(false);
    }
  }

  async function handleTestApi() {
    if (!domain || !token) {
      setError("Enter store domain and access token.");
      return;
    }
    setTesting(true);
    setError("");
    setShopInfo(null);

    const formData = new FormData();
    formData.set("mode", "test_api");
    formData.set("domain", domain);
    formData.set("access_token", token);

    try {
      const res = await fetch("/api/admin/tools/shopify", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Connection test failed.");
      } else {
        setShopInfo({
          name: data.shop?.name || "Connected",
          currency: data.shop?.currency || "USD",
        });
      }
    } catch {
      setError("Failed to test Shopify connection.");
    } finally {
      setTesting(false);
    }
  }

  async function handleApiImport() {
    if (!domain || !token) {
      setError("Enter store domain and access token.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);

    const formData = new FormData();
    formData.set("mode", "api_import");
    formData.set("domain", domain);
    formData.set("access_token", token);
    if (apiOptions.products) formData.set("products", "on");
    if (apiOptions.customers) formData.set("customers", "on");
    if (apiOptions.orders) formData.set("orders", "on");
    if (apiOptions.download_images) formData.set("download_images", "on");
    if (apiOptions.create_missing) formData.set("create_missing", "on");

    try {
      const res = await fetch("/api/admin/tools/shopify", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Direct API import failed.");
      } else {
        setResult({
          message: "Shopify API data imported successfully!",
          stats: {
            "Products Created": data.products?.created ?? 0,
            "Customers Created": data.customers?.created ?? 0,
            "Orders Created": data.orders?.created ?? 0,
            "Total Skipped": (data.orders?.skipped ?? 0) + (data.customers?.updated ?? 0),
          },
        });
      }
    } catch {
      setError("Network or server error during Shopify API import.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card mt-4 shadow-sm">
      <div className="card-header bg-white py-3">
        <h2 className="h6 mb-0 fw-bold">Shopify Migration Hub (Customers, Orders &amp; Direct API)</h2>
        <div className="small text-body-secondary">
          Import Shopify customer profiles, orders history, or connect your Shopify store directly via Admin API.
        </div>
      </div>
      <div className="card-body">
        <ul className="nav nav-tabs mb-4">
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link ${tab === "customers" ? "active fw-semibold" : ""}`}
              onClick={() => {
                setTab("customers");
                setError("");
                setResult(null);
                setFile(null);
              }}
            >
              <i className="bi bi-people me-2" /> Customers CSV
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link ${tab === "orders" ? "active fw-semibold" : ""}`}
              onClick={() => {
                setTab("orders");
                setError("");
                setResult(null);
                setFile(null);
              }}
            >
              <i className="bi bi-bag-check me-2" /> Orders CSV
            </button>
          </li>
          <li className="nav-item">
            <button
              type="button"
              className={`nav-link ${tab === "api" ? "active fw-semibold" : ""}`}
              onClick={() => {
                setTab("api");
                setError("");
                setResult(null);
              }}
            >
              <i className="bi bi-cloud-arrow-down me-2" /> Direct Shopify API
            </button>
          </li>
        </ul>

        {error && (
          <div className="alert alert-danger d-flex align-items-center mb-4" role="alert">
            <i className="bi bi-exclamation-triangle-fill me-2" />
            <div>{error}</div>
          </div>
        )}

        {result && (
          <div className="alert alert-success mb-4" role="alert">
            <div className="fw-semibold mb-2">{result.message}</div>
            {result.stats && (
              <div className="row g-2 mt-1">
                {Object.entries(result.stats).map(([k, v]) => (
                  <div key={k} className="col-auto">
                    <span className="badge bg-success-subtle text-success border border-success-subtle px-3 py-2 fs-6">
                      {k}: <strong>{v}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Customers CSV */}
        {tab === "customers" && (
          <div>
            <p className="small text-muted mb-3">
              Export customers from Shopify (<strong>Customers → Export → All customers CSV</strong>) and upload below to create accounts, saved addresses, and marketing opt-ins.
            </p>
            <div className="mb-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="form-control"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <button
              type="button"
              disabled={!file || loading}
              onClick={() => void handleCsvImport("customers_csv")}
              className="btn btn-primary"
            >
              {loading ? "Importing Customers..." : "Import Customers CSV"}
            </button>
          </div>
        )}

        {/* Tab: Orders CSV */}
        {tab === "orders" && (
          <div>
            <p className="small text-muted mb-3">
              Export orders from Shopify (<strong>Orders → Export → All orders CSV</strong>) and upload below to import historical line items, shipping/billing details, and payment statuses.
            </p>
            <div className="mb-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                className="form-control"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <button
              type="button"
              disabled={!file || loading}
              onClick={() => void handleCsvImport("orders_csv")}
              className="btn btn-primary"
            >
              {loading ? "Importing Orders..." : "Import Orders CSV"}
            </button>
          </div>
        )}

        {/* Tab: Direct Shopify API */}
        {tab === "api" && (
          <div>
            <p className="small text-muted mb-3">
              Import directly from Shopify Admin REST API using your Shopify store domain and Admin API Access Token.
            </p>
            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Shopify Store Domain</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. my-store.myshopify.com"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Admin API Access Token</label>
                <div className="input-group">
                  <input
                    type="password"
                    className="form-control"
                    placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxx"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => void handleTestApi()}
                    disabled={testing || !domain || !token}
                  >
                    {testing ? "Testing..." : "Test Connection"}
                  </button>
                </div>
              </div>
            </div>

            {shopInfo && (
              <div className="alert alert-info py-2 mb-3 small d-flex align-items-center">
                <i className="bi bi-check-circle-fill me-2 text-success" />
                <span>Connected to: <strong>{shopInfo.name}</strong> (Currency: {shopInfo.currency})</span>
              </div>
            )}

            <div className="mb-3">
              <label className="form-label small fw-semibold d-block">Data to Import</label>
              <div className="d-flex flex-wrap gap-4">
                <div className="form-check">
                  <input
                    id="chk-prod"
                    type="checkbox"
                    className="form-check-input"
                    checked={apiOptions.products}
                    onChange={(e) => setApiOptions({ ...apiOptions, products: e.target.checked })}
                  />
                  <label htmlFor="chk-prod" className="form-check-label small">Products &amp; Variants</label>
                </div>
                <div className="form-check">
                  <input
                    id="chk-cust"
                    type="checkbox"
                    className="form-check-input"
                    checked={apiOptions.customers}
                    onChange={(e) => setApiOptions({ ...apiOptions, customers: e.target.checked })}
                  />
                  <label htmlFor="chk-cust" className="form-check-label small">Customers</label>
                </div>
                <div className="form-check">
                  <input
                    id="chk-ord"
                    type="checkbox"
                    className="form-check-input"
                    checked={apiOptions.orders}
                    onChange={(e) => setApiOptions({ ...apiOptions, orders: e.target.checked })}
                  />
                  <label htmlFor="chk-ord" className="form-check-label small">Orders</label>
                </div>
                <div className="form-check">
                  <input
                    id="chk-img"
                    type="checkbox"
                    className="form-check-input"
                    checked={apiOptions.download_images}
                    onChange={(e) => setApiOptions({ ...apiOptions, download_images: e.target.checked })}
                  />
                  <label htmlFor="chk-img" className="form-check-label small">Download Images</label>
                </div>
                <div className="form-check">
                  <input
                    id="chk-miss"
                    type="checkbox"
                    className="form-check-input"
                    checked={apiOptions.create_missing}
                    onChange={(e) => setApiOptions({ ...apiOptions, create_missing: e.target.checked })}
                  />
                  <label htmlFor="chk-miss" className="form-check-label small">Auto-create Missing Categories/Brands</label>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={loading || !domain || !token}
              onClick={() => void handleApiImport()}
              className="btn btn-primary"
            >
              {loading ? "Importing via Shopify API..." : "Start Shopify Direct Import"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

