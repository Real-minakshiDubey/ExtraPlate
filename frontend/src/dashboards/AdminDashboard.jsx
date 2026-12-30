import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../lib/api";
import { FOOD_TYPE_META, mapsLink } from "../lib/format";
import {
  IconActivity,
  IconCheck,
  IconExternalLink,
  IconMapPin,
  IconRefresh,
  IconSearch,
  IconUtensils,
  IconX,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import { EmptyState, KpiCard, SkeletonCards, StatusBadge } from "../components/Ui";

export default function AdminDashboard({ token, onAuthError }) {
  const toast = useToast();
  const [activeStatus, setActiveStatus] = useState("pending");
  const [orgsByStatus, setOrgsByStatus] = useState({
    pending: [],
    approved: [],
    rejected: [],
  });
  const [dbHealth, setDbHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [actingId, setActingId] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const [pending, approved, rejected] = await Promise.all([
          apiRequest("/admin/organisations?status=pending", { token }),
          apiRequest("/admin/organisations?status=approved", { token }),
          apiRequest("/admin/organisations?status=rejected", { token }),
        ]);
        setOrgsByStatus({
          pending: Array.isArray(pending) ? pending : [],
          approved: Array.isArray(approved) ? approved : [],
          rejected: Array.isArray(rejected) ? rejected : [],
        });

        apiRequest("/health/db")
          .then((h) => setDbHealth({ ok: true, postgis: h.postgis }))
          .catch(() => setDbHealth({ ok: false }));
      } catch (err) {
        if (err.status === 401) onAuthError?.();
        else toast.error(err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, toast, onAuthError]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest("/admin/organisations?status=pending", { token }),
      apiRequest("/admin/organisations?status=approved", { token }),
      apiRequest("/admin/organisations?status=rejected", { token }),
    ])
      .then(([pending, approved, rejected]) => {
        if (cancelled) return;
        setOrgsByStatus({
          pending: Array.isArray(pending) ? pending : [],
          approved: Array.isArray(approved) ? approved : [],
          rejected: Array.isArray(rejected) ? rejected : [],
        });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) onAuthError?.();
        else toast.error(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    apiRequest("/health/db")
      .then((h) => {
        if (!cancelled) setDbHealth({ ok: true, postgis: h.postgis });
      })
      .catch(() => {
        if (!cancelled) setDbHealth({ ok: false });
      });

    return () => {
      cancelled = true;
    };
  }, [token, toast, onAuthError]);

  const currentList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orgsByStatus[activeStatus] || [];
    return list.filter(
      (o) =>
        !q ||
        o.name.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q)
    );
  }, [orgsByStatus, activeStatus, search]);

  async function updateStatus(org, status) {
    setActingId(org.id);
    try {
      await apiRequest(`/admin/organisations/${org.id}`, {
        method: "PATCH",
        token,
        body: { status },
      });
      toast.success(
        status === "approved"
          ? `${org.name} is now a verified kitchen! 🎉`
          : `${org.name} marked as rejected`
      );
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setActingId(null);
    }
  }

  const totalOrgs =
    orgsByStatus.pending.length + orgsByStatus.approved.length + orgsByStatus.rejected.length;

  return (
    <div className="dashboard">
      <div className="welcome-banner welcome-banner--berry">
        <div>
          <span className="welcome-kicker">🛡️ Kitchen Care Desk</span>
          <h1 className="page-title">Keeping every partner safe &amp; trusted</h1>
          <p className="page-subtitle">
            Review NGO kitchens, verify capacity details, and check on database health.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => load(true)}
          disabled={refreshing}
        >
          <IconRefresh size={15} className={refreshing ? "spin" : ""} />
          Refresh queue
        </button>
      </div>

      {dbHealth && (
        <div className={`system-strip ${dbHealth.ok ? "is-ok" : "is-warn"}`}>
          <IconActivity size={16} />
          <span>
            {dbHealth.ok
              ? `All systems cozy · PostGIS ${dbHealth.postgis || "active"}`
              : "Database health check failed (/health/db)"}
          </span>
        </div>
      )}

      <section className="kpi-grid">
        <KpiCard
          label="Waiting Review"
          value={orgsByStatus.pending.length}
          sublabel="Friendly NGOs to check"
          emoji="⏳"
          tone="honey"
        />
        <KpiCard
          label="Verified Kitchens"
          value={orgsByStatus.approved.length}
          sublabel="Ready to claim meals"
          emoji="🏅"
          tone="mint"
        />
        <KpiCard
          label="Rejected"
          value={orgsByStatus.rejected.length}
          sublabel="Can be approved anytime"
          emoji="💌"
          tone="berry"
        />
        <KpiCard
          label="Total Partners"
          value={totalOrgs}
          sublabel="Registered NGO profiles"
          emoji="🏠"
          tone="peach"
        />
      </section>

      <div className="tabs-bar">
        <div className="tabs">
          {[
            { id: "pending", label: "⏳ Pending", count: orgsByStatus.pending.length },
            { id: "approved", label: "🏅 Verified", count: orgsByStatus.approved.length },
            { id: "rejected", label: "Rejected", count: orgsByStatus.rejected.length },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab ${activeStatus === t.id ? "is-active" : ""}`}
              onClick={() => setActiveStatus(t.id)}
            >
              {t.label}
              <span className="tab-count">{t.count}</span>
            </button>
          ))}
        </div>

        <div className="search-box search-box--compact">
          <IconSearch size={15} />
          <input
            type="text"
            placeholder="Search NGO name or address…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <SkeletonCards count={3} />
      ) : currentList.length === 0 ? (
        <EmptyState
          title={`No ${activeStatus} NGOs right now`}
          description={
            activeStatus === "pending"
              ? "All caught up! Every NGO application has been reviewed."
              : `No organisations match the "${activeStatus}" filter.`
          }
        />
      ) : (
        <div className="cards-grid">
          {currentList.map((o) => (
            <article key={o.id} className="entity-card">
              <div className="card-top">
                <StatusBadge status={o.status} />
                <span className="card-id">ORG #{o.id}</span>
              </div>

              <h3 className="donation-title">{o.name}</h3>

              <div className="card-meta-row">
                <span className="meal-pill">
                  <IconUtensils size={13} />
                  Cap: <strong>{o.capacity}</strong> meals
                </span>
                <span className={`food-tag food-tag--${o.accepted_food}`}>
                  {o.accepted_food === "both"
                    ? "🍱 Veg & Non-Veg"
                    : `${FOOD_TYPE_META[o.accepted_food]?.emoji || ""} ${
                        FOOD_TYPE_META[o.accepted_food]?.label
                      }`}
                </span>
              </div>

              <div className="card-info-list">
                <div className="card-info-item">
                  <IconMapPin size={14} />
                  <span className="truncate">{o.address}</span>
                  <a
                    href={mapsLink(o.latitude, o.longitude, o.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-map-link"
                    title="Open location in Google Maps"
                  >
                    <IconExternalLink size={13} />
                  </a>
                </div>
                <div className="mono-coord">
                  GPS: {o.latitude.toFixed(4)}, {o.longitude.toFixed(4)}
                </div>
              </div>

              <div className="card-actions">
                {o.status !== "approved" && (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={actingId === o.id}
                    onClick={() => updateStatus(o, "approved")}
                  >
                    <IconCheck size={14} />
                    {actingId === o.id ? "Updating…" : "Approve"}
                  </button>
                )}
                {o.status !== "rejected" && (
                  <button
                    type="button"
                    className="btn btn--danger-ghost btn--sm"
                    disabled={actingId === o.id}
                    onClick={() => updateStatus(o, "rejected")}
                  >
                    <IconX size={14} />
                    Reject
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
