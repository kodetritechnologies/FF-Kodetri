export interface ImpersonateSiteOption {
  id: string;
  name: string;
  domain: string;
}

export function ImpersonateForm({
  websiteId,
  websites,
  adminId,
  label = "Impersonate Admin",
  className = "btn btn-sm btn-primary text-nowrap",
}: {
  websiteId?: string;
  websites?: ImpersonateSiteOption[];
  adminId?: string;
  label?: string;
  className?: string;
}) {
  if (websites && websites.length > 1) {
    return (
      <form
        action="/api/super-admin/impersonate"
        method="POST"
        target="_blank"
        className="d-inline-flex align-items-center gap-1"
      >
        <select
          name="websiteId"
          defaultValue={websites[0].id}
          className="form-select form-select-sm"
          style={{ maxWidth: 190 }}
          aria-label="Choose website admin panel to impersonate"
        >
          {websites.map((site) => (
            <option key={site.id} value={site.id}>
              {site.name} ({site.domain})
            </option>
          ))}
        </select>
        {adminId ? <input type="hidden" name="adminId" value={adminId} /> : null}
        <button type="submit" className={className} title="Sign in as this website's admin in a new tab">
          <i className="bi bi-box-arrow-in-right me-1" aria-hidden="true" />
          Impersonate
        </button>
      </form>
    );
  }

  const targetWebsiteId = websiteId || websites?.[0]?.id;
  if (!targetWebsiteId) return null;

  return (
    <form action="/api/super-admin/impersonate" method="POST" target="_blank" className="d-inline">
      <input type="hidden" name="websiteId" value={targetWebsiteId} />
      {adminId ? <input type="hidden" name="adminId" value={adminId} /> : null}
      <button type="submit" className={className} title="Sign in to CoreUI Admin Panel in a new tab">
        <i className="bi bi-box-arrow-in-right me-1" aria-hidden="true" />
        {label}
      </button>
    </form>
  );
}
