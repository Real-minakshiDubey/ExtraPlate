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
  const [pendingVolunteers, setPendingVolunteers] = useState([]);
  const [actingVolunteerId, setActingVolunteerId] = useState(null);
  const [stuckDeliveries, setStuckDeliveries] = useState([]);
  const [stuckReasons, setStuckReasons] = useState({});
  const [actingStuckId, setActingStuckId] = useState(null);
  const [lockedPickups, setLockedPickups] = useState([]);
  const [resettingId, setResettingId] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const [pending, approved, rejected, vols, stuck, locked] = await Promise.all([
          apiRequest("/admin/organisations?status=pending", { token }),
          apiRequest("/admin/organisations?status=approved", { token }),
          apiRequest("/admin/organisations?status=rejected", { token }),
          apiRequest("/admin/volunteers?status=pending", { token }),
          apiRequest("/donations/admin/stuck-deliveries", { token }),
          apiRequest("/pickups/admin/locked", { token }),
        ]);
        setOrgsByStatus({
          pending: Array.isArray(pending) ? pending : [],
          approved: Array.isArray(approved) ? approved : [],
          rejected: Array.isArray(rejected) ? rejected : [],
        });
        setPendingVolunteers(Array.isArray(vols) ? vols : []);
        setStuckDeliveries(Array.isArray(stuck) ? stuck : []);
        setLockedPickups(Array.isArray(locked) ? locked : []);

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
      apiRequest("/admin/volunteers?status=pending", { token }),
      apiRequest("/donations/admin/stuck-deliveries", { token }),
      apiRequest("/pickups/admin/locked", { token }),
    ])
      .then(([pending, approved, rejected, vols, stuck, locked]) => {
        if (cancelled) return;
        setOrgsByStatus({
          pending: Array.isArray(pending) ? pending : [],
          approved: Array.isArray(approved) ? approved : [],
          rejected: Array.isArray(rejected) ? rejected : [],
        });
        setPendingVolunteers(Array.isArray(vols) ? vols : []);
        setStuckDeliveries(Array.isArray(stuck) ? stuck : []);
        setLockedPickups(Array.isArray(locked) ? locked : []);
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

  async function updateVolunteerStatus(vol, status) {
    setActingVolunteerId(vol.id);
    try {
      await apiRequest(`/admin/volunteers/${vol.id}`, {
        method: "PATCH",
        token,
        body: { status },
      });
      toast.success(
        status === "approved"
          ? `${vol.name} is now an approved volunteer!`
          : `${vol.name} marked as rejected`
      );
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setActingVolunteerId(null);
    }
  }

  async function closeStuckDelivery(donation) {
    const reason = (stuckReasons[donation.id] || "").trim();
    if (reason.length < 5 || reason.length > 300) {
      toast.error("Please enter a reason between 5 and 300 characters.");
      return;
    }
    setActingStuckId(donation.id);
    try {
      await apiRequest(`/donations/admin/stuck-deliveries/${donation.id}/reject`, {
        method: "POST",
        token,
        body: { reason },
      });
      toast.success(`Closed stuck delivery "${donation.title}" as rejected`);
      setStuckReasons((prev) => {
        const next = { ...prev };
        delete next[donation.id];
        return next;
      });
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setActingStuckId(null);
    }
  }

  async function resetOtpAttempts(pickup) {
    setResettingId(pickup.donation_id);
    try {
      await apiRequest(`/pickups/admin/${pickup.donation_id}/reset-attempts`, {
        method: "POST",
        token,
      });
      toast.success(`Reset OTP attempts for "${pickup.title}"`);
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setResettingId(null);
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
                {o.status === "pending" && o.latitude != null && o.longitude != null && (
                  <a
                    href={`https://www.google.com/maps?q=${o.latitude},${o.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="copy-btn"
                    style={{ alignSelf: "flex-start", marginTop: "0.25rem" }}
                  >
                    <IconExternalLink size={13} />
                    Check location on map
                  </a>
                )}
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

      <section className="surface" style={{ marginTop: "2rem", padding: "1.5rem" }}>
        <div className="surface-head" style={{ marginBottom: "1rem" }}>
          <h3>Pending Volunteers ({pendingVolunteers.length})</h3>
          <p>Approve volunteers before they can accept pickups and share live location.</p>
        </div>

        {pendingVolunteers.length === 0 ? (
          <p className="page-subtitle" style={{ margin: 0 }}>
            No pending volunteers right now.
          </p>
        ) : (
          <div className="cards-grid">
            {pendingVolunteers.map((v) => (
              <article key={v.id} className="entity-card">
                <div className="card-top">
                  <StatusBadge status={v.volunteer_status} />
                  <span className="card-id">VOL #{v.id}</span>
                </div>
                <h3 className="donation-title">{v.name}</h3>
                <p className="page-subtitle" style={{ margin: "0.25rem 0 0.75rem" }}>
                  {v.email}
                </p>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={actingVolunteerId === v.id}
                    onClick={() => updateVolunteerStatus(v, "approved")}
                  >
                    <IconCheck size={14} />
                    {actingVolunteerId === v.id ? "Updating…" : "Approve"}
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger-ghost btn--sm"
                    disabled={actingVolunteerId === v.id}
                    onClick={() => updateVolunteerStatus(v, "rejected")}
                  >
                    <IconX size={14} />
                    Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="surface" style={{ marginTop: "2rem", padding: "1.5rem" }}>
        <div className="surface-head" style={{ marginBottom: "1rem" }}>
          <h3>Stuck Deliveries ({stuckDeliveries.length})</h3>
          <p>Picked-up donations past their deadline that need admin closure.</p>
        </div>

        {stuckDeliveries.length === 0 ? (
          <p className="page-subtitle" style={{ margin: 0 }}>
            No stuck deliveries right now.
          </p>
        ) : (
          <div className="cards-grid">
            {stuckDeliveries.map((d) => (
              <article key={d.id} className="entity-card">
                <div className="card-top">
                  <StatusBadge status={d.status} />
                  <span className="card-id">#{d.id}</span>
                </div>
                <h3 className="donation-title">{d.title}</h3>
                <p className="page-subtitle" style={{ margin: "0.25rem 0 0.75rem" }}>
                  {d.quantity} meals · {d.address}
                </p>
                <div className="field">
                  <input
                    className="input"
                    type="text"
                    minLength={5}
                    maxLength={300}
                    placeholder="Reason for rejecting (min 5 chars)"
                    value={stuckReasons[d.id] || ""}
                    onChange={(e) =>
                      setStuckReasons((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                  />
                </div>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    disabled={actingStuckId === d.id}
                    onClick={() => closeStuckDelivery(d)}
                  >
                    {actingStuckId === d.id ? "Closing…" : "Close as rejected"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="surface" style={{ marginTop: "2rem", padding: "1.5rem" }}>
        <div className="surface-head" style={{ marginBottom: "1rem" }}>
          <h3>Locked Pickups — OTP ({lockedPickups.length})</h3>
          <p>Pickups locked after 5 wrong OTP attempts.</p>
        </div>

        {lockedPickups.length === 0 ? (
          <p className="page-subtitle" style={{ margin: 0 }}>
            No locked pickups right now.
          </p>
        ) : (
          <div className="cards-grid">
            {lockedPickups.map((p) => (
              <article key={p.donation_id} className="entity-card">
                <div className="card-top">
                  <StatusBadge status={p.status} />
                  <span className="card-id">#{p.donation_id}</span>
                </div>
                <h3 className="donation-title">{p.title}</h3>
                <p className="page-subtitle" style={{ margin: "0.25rem 0 0.75rem" }}>
                  {p.attempts} failed attempts · Volunteer #{p.volunteer_id}
                </p>
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={resettingId === p.donation_id}
                    onClick={() => resetOtpAttempts(p)}
                  >
                    {resettingId === p.donation_id ? "Resetting…" : "Reset attempts"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
