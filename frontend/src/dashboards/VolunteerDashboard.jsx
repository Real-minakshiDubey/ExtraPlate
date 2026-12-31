import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../lib/api";
import { formatDateTime, mapsLink } from "../lib/format";
import {
  IconBuilding,
  IconClock,
  IconExternalLink,
  IconRefresh,
  IconSearch,
  IconUtensils,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import {
  ConfirmDialog,
  CopyButton,
  CountdownPill,
  EmptyState,
  FoodThumb,
  KpiCard,
  SkeletonCards,
  StatusBadge,
} from "../components/Ui";
import LiveMap from "../components/LiveMap";

export default function VolunteerDashboard({ token, userName, onAuthError }) {
  const toast = useToast();
  const [volunteerStatus, setVolunteerStatus] = useState(null);
  const [openPickups, setOpenPickups] = useState([]);
  const [myPickups, setMyPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState("open");
  const [search, setSearch] = useState("");
  const [acceptingId, setAcceptingId] = useState(null);
  const [releaseTarget, setReleaseTarget] = useState(null);
  const [releasing, setReleasing] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const me = await apiRequest("/auth/me", { token });
        const status = me?.volunteer_status || "pending";
        setVolunteerStatus(status);
        if (status === "approved") {
          const [openData, mineData] = await Promise.all([
            apiRequest("/pickups/open", { token }),
            apiRequest("/pickups/mine", { token }),
          ]);
          setOpenPickups(Array.isArray(openData) ? openData : []);
          setMyPickups(Array.isArray(mineData) ? mineData : []);
        }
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
    async function init() {
      try {
        const me = await apiRequest("/auth/me", { token });
        if (cancelled) return;
        const status = me?.volunteer_status || "pending";
        setVolunteerStatus(status);
        if (status === "approved") {
          const [openData, mineData] = await Promise.all([
            apiRequest("/pickups/open", { token }),
            apiRequest("/pickups/mine", { token }),
          ]);
          if (cancelled) return;
          setOpenPickups(Array.isArray(openData) ? openData : []);
          setMyPickups(Array.isArray(mineData) ? mineData : []);
        }
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) onAuthError?.();
        else toast.error(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [token, toast, onAuthError]);

  const totalOpenMeals = useMemo(
    () => openPickups.reduce((s, p) => s + Number(p.quantity || 0), 0),
    [openPickups]
  );
  const activeCount = useMemo(
    () => myPickups.filter((p) => ["assigned", "picked_up"].includes(p.status)).length,
    [myPickups]
  );

  const filteredOpen = useMemo(() => {
    const q = search.trim().toLowerCase();
    return openPickups.filter(
      (p) => !q || p.title.toLowerCase().includes(q) || p.ngo.toLowerCase().includes(q)
    );
  }, [openPickups, search]);

  const filteredMine = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...myPickups]
      .sort((a, b) => b.donation_id - a.donation_id)
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          (p.pickup || "").toLowerCase().includes(q) ||
          (p.drop || "").toLowerCase().includes(q)
      );
  }, [myPickups, search]);

  async function handleAccept(pickup) {
    setAcceptingId(pickup.donation_id);
    try {
      const res = await apiRequest(`/pickups/${pickup.donation_id}/accept`, {
        method: "POST",
        token,
      });
      toast.success(res?.message || `You’re delivering "${pickup.title}"! 🛵`);
      setTab("mine");
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
      await load(true);
    } finally {
      setAcceptingId(null);
    }
  }

  async function handleConfirmRelease() {
    if (!releaseTarget) return;
    setReleasing(true);
    try {
      const res = await apiRequest(`/pickups/${releaseTarget.donation_id}/release`, {
        method: "POST",
        token,
      });
      toast.info(res?.message || "Pickup released back to the board");
      setReleaseTarget(null);
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setReleasing(false);
    }
  }

  async function confirmOtp(e, pickup) {
    e.preventDefault();
    const form = e.currentTarget;
    const otp = String(new FormData(form).get("otp") || "").trim();
    setConfirmingId(pickup.donation_id);
    try {
      const data = await apiRequest(`/pickups/${pickup.donation_id}/confirm`, {
        method: "POST",
        body: { otp },
        token,
      });
      toast.success(
        data.status === "delivered" ? "Delivered! 💛" : "Food picked up. Now head to the NGO."
      );
      form.reset();
      await load(true);
    } catch (err) {
      if (err.status === 401) {
        onAuthError?.();
        return;
      }
      toast.error(err.message);
      await load(true);
    } finally {
      setConfirmingId(null);
    }
  }

  const firstName = (userName || "").split(" ")[0] || "Hero";

  if (loading && volunteerStatus === null) {
    return (
      <div className="dashboard">
        <div className="page-head">
          <div>
            <h1 className="page-title">Food Hero Dispatch</h1>
            <p className="page-subtitle">Checking your volunteer status…</p>
          </div>
        </div>
        <SkeletonCards count={3} />
      </div>
    );
  }

  if (volunteerStatus !== "approved") {
    return (
      <div className="dashboard">
        <div className="page-head">
          <div>
            <h1 className="page-title">Welcome, {firstName}</h1>
            <p className="page-subtitle">Volunteer approval status</p>
          </div>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => load(true)}
            disabled={refreshing}
          >
            <IconRefresh size={15} className={refreshing ? "spin" : ""} />
            Refresh status
          </button>
        </div>

        <div className="surface status-hero">
          <div className={`status-hero-icon is-${volunteerStatus || "pending"}`}>
            <span className="status-hero-emoji">
              {volunteerStatus === "rejected" ? "💌" : "⏳"}
            </span>
          </div>
          <StatusBadge status={volunteerStatus || "pending"} />
          <h2>
            {volunteerStatus === "rejected"
              ? "Your volunteer account was not approved"
              : "Waiting for admin approval"}
          </h2>
          <p>
            {volunteerStatus === "rejected"
              ? "Please contact the platform administrator if you have any questions."
              : "Once an admin approves your account, open pickups and delivery tools will appear right here."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="welcome-banner welcome-banner--honey">
        <div>
          <span className="welcome-kicker">🛵 Food Hero Dispatch</span>
          <h1 className="page-title">Ready to roll, {firstName}?</h1>
          <p className="page-subtitle">
            Scoop up claimed food parcels and bring warm meals safely from kitchens to happy NGOs.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => load(true)}
          disabled={refreshing}
        >
          <IconRefresh size={15} className={refreshing ? "spin" : ""} />
          Refresh routes
        </button>
      </div>

      <section className="kpi-grid">
        <KpiCard
          label="Open Pickups"
          value={openPickups.length}
          sublabel="Waiting for a friendly ride"
          emoji="📦"
          tone="honey"
        />
        <KpiCard
          label="Meals Ready"
          value={totalOpenMeals.toLocaleString()}
          sublabel="Across open runs"
          emoji="🍛"
          tone="peach"
        />
        <KpiCard
          label="Active Runs"
          value={activeCount}
          sublabel="Assigned to you right now"
          emoji="🛵"
          tone="mint"
        />
        <KpiCard
          label="Total Pickups"
          value={myPickups.length}
          sublabel="Thank you for helping!"
          emoji="💛"
          tone="berry"
        />
      </section>

      <div className="tabs-bar">
        <div className="tabs">
          <button
            type="button"
            className={`tab ${tab === "open" ? "is-active" : ""}`}
            onClick={() => setTab("open")}
          >
            🛵 Open Pickups
            <span className="tab-count">{openPickups.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${tab === "mine" ? "is-active" : ""}`}
            onClick={() => setTab("mine")}
          >
            🗺️ My Deliveries
            <span className="tab-count">{myPickups.length}</span>
          </button>
        </div>

        <div className="search-box search-box--compact">
          <IconSearch size={15} />
          <input
            type="text"
            placeholder="Search dish, NGO, or street…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <SkeletonCards count={3} />
      ) : tab === "open" ? (
        filteredOpen.length === 0 ? (
          <EmptyState
            title="Every parcel has a rider! 🎉"
            description="No claimed batches are waiting right now. Pop back soon to catch the next cozy food run!"
            action={
              <button type="button" className="btn btn--soft" onClick={() => load(true)}>
                <IconRefresh size={14} />
                Check again
              </button>
            }
          />
        ) : (
          <div className="cards-grid">
            {filteredOpen.map((p) => (
              <article key={p.donation_id} className="entity-card entity-card--photo">
                <FoodThumb
                  title={p.title}
                  compact
                  overlayRight={<CountdownPill deadline={p.deadline} />}
                />
                <div className="entity-card-body">
                  <div className="card-top">
                    <h3 className="donation-title">{p.title}</h3>
                    <span className="card-id">#{p.donation_id}</span>
                  </div>

                  <div className="card-meta-row">
                    <span className="meal-pill">
                      <IconUtensils size={13} />
                      <strong>{p.quantity}</strong> meals
                    </span>
                  </div>

                  <div className="card-info-list">
                    <div className="card-info-item">
                      <IconBuilding size={14} />
                      <span>
                        Deliver to <strong>{p.ngo}</strong>
                      </span>
                    </div>
                    <div className="card-info-item">
                      <IconClock size={14} />
                      <span>By {formatDateTime(p.deadline)}</span>
                    </div>
                  </div>

                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm btn--full"
                      disabled={acceptingId === p.donation_id}
                      onClick={() => handleAccept(p)}
                    >
                      {acceptingId === p.donation_id ? "Assigning…" : "I’ll pick this up! 🛵"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : filteredMine.length === 0 ? (
        <EmptyState
          title="No rides on your map yet"
          description="Accept an open pickup to unlock exact donor pickup and NGO drop-off directions."
          action={
            <button type="button" className="btn btn--primary" onClick={() => setTab("open")}>
              View open pickups
            </button>
          }
        />
      ) : (
        <div className="cards-grid">
          {filteredMine.map((p) => (
            <article key={p.donation_id} className="entity-card entity-card--photo">
              <FoodThumb
                title={p.title}
                compact
                overlayRight={<StatusBadge status={p.status} />}
              />
              <div className="entity-card-body">
                <div className="card-top">
                  <h3 className="donation-title">{p.title}</h3>
                  <span className="card-id">#{p.donation_id}</span>
                </div>

                <div className="card-info-list">
                  <div className="card-info-item">
                    <IconClock size={14} />
                    <span>By {formatDateTime(p.deadline)}</span>
                    {!["delivered", "cancelled", "expired", "rejected"].includes(p.status) && (
                      <CountdownPill deadline={p.deadline} />
                    )}
                  </div>
                </div>

                <div className="route-timeline">
                  {["assigned", "picked_up"].includes(p.status) && (
  <LiveMap donationId={p.donation_id} token={token} isVolunteer />
)}
                  <div className="route-stop">
                    <span className="route-dot route-dot--pickup" />
                    <div className="route-content">
                      <div className="route-label-row">
                        <span className="route-label">Pick up from</span>
                        <div className="address-box-tools">
                          <CopyButton text={p.pickup} label="Copy" />
                          <a
                            href={mapsLink(null, null, p.pickup)}
                            target="_blank"
                            rel="noreferrer"
                            className="copy-btn"
                          >
                            <IconExternalLink size={12} />
                            Map
                          </a>
                        </div>
                      </div>
                      <p>{p.pickup}</p>
                    </div>
                  </div>

                  <div className="route-connector" aria-hidden="true" />

                  <div className="route-stop">
                    <span className="route-dot route-dot--drop" />
                    <div className="route-content">
                      <div className="route-label-row">
                        <span className="route-label">Drop off at</span>
                        <div className="address-box-tools">
                          <CopyButton text={p.drop} label="Copy" />
                          <a
                            href={mapsLink(null, null, p.drop)}
                            target="_blank"
                            rel="noreferrer"
                            className="copy-btn"
                          >
                            <IconExternalLink size={12} />
                            Map
                          </a>
                        </div>
                      </div>
                      <p>{p.drop}</p>
                    </div>
                  </div>
                </div>

                {(p.status === "assigned" || p.status === "picked_up") && (
                  <form key={p.status} className="field" onSubmit={(e) => confirmOtp(e, p)}>
                    <label htmlFor={`otp-${p.donation_id}`}>
                      {p.status === "assigned" ? "Donor's OTP" : "NGO's OTP"}
                    </label>
                    <div
                      className="card-actions"
                      style={{ borderTop: "none", paddingTop: 0, marginTop: 0 }}
                    >
                      <input
                        id={`otp-${p.donation_id}`}
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        minLength={6}
                        maxLength={6}
                        autoComplete="one-time-code"
                        className="input input--mono"
                        style={{ flex: 1, minWidth: 0 }}
                        placeholder="6-digit OTP"
                        required
                      />
                      <button
                        type="submit"
                        className="btn btn--primary btn--sm"
                        style={{ whiteSpace: "nowrap" }}
                        disabled={confirmingId === p.donation_id}
                      >
                        {confirmingId === p.donation_id
                          ? "Confirming…"
                          : p.status === "assigned"
                          ? "Confirm pickup"
                          : "Confirm delivery"}
                      </button>
                    </div>
                  </form>
                )}

                {p.status === "assigned" && (
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn--danger-ghost btn--sm"
                      onClick={() => setReleaseTarget(p)}
                    >
                      Release ride
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(releaseTarget)}
        title="Release this pickup?"
        message={
          releaseTarget
            ? `No worries! Releasing "${releaseTarget.title}" lets another volunteer swoop in to help.`
            : ""
        }
        confirmLabel="Release pickup"
        tone="danger"
        loading={releasing}
        onConfirm={handleConfirmRelease}
        onClose={() => setReleaseTarget(null)}
      />
    </div>
  );
}
