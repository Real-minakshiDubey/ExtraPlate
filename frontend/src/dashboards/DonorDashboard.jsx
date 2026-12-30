import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../lib/api";
import { defaultDonationTimes, formatDateTime, mapsLink } from "../lib/format";
import {
  IconAlert,
  IconClock,
  IconExternalLink,
  IconMapPin,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSparkles,
  IconUtensils,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import {
  ConfirmDialog,
  CountdownPill,
  DonationStepper,
  EmptyState,
  FoodThumb,
  FoodTypeBadge,
  KpiCard,
  LocationButton,
  Modal,
  SkeletonCards,
  StatusBadge,
  StorageBadge,
} from "../components/Ui";
import LiveMap from "../components/LiveMap";

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "posted", label: "Fresh & Open" },
  { id: "claimed", label: "Claimed" },
  { id: "assigned", label: "On the Way" },
  { id: "delivered", label: "Delivered" },
  { id: "rejected", label: "Rejected" },
  { id: "expired", label: "Past Time" },
  { id: "cancelled", label: "Cancelled" },
];

const EMPTY_FORM = () => ({
  title: "",
  quantity: "25",
  food_type: "veg",
  storage: "hot",
  address: "",
  latitude: "",
  longitude: "",
  ...defaultDonationTimes(),
});

export default function DonorDashboard({ token, userName, onAuthError }) {
  const toast = useToast();
  const [tab, setTab] = useState("listings");
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const [matchTarget, setMatchTarget] = useState(null);
  const [matchResults, setMatchResults] = useState([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [otpInfo, setOtpInfo] = useState(null);
  const [otpLoadingId, setOtpLoadingId] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const data = await apiRequest("/donations/mine", { token });
        setDonations(Array.isArray(data) ? data : []);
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
    apiRequest("/donations/mine", { token })
      .then((data) => {
        if (!cancelled) setDonations(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.status === 401) onAuthError?.();
        else toast.error(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, toast, onAuthError]);

  const stats = useMemo(() => {
    const totalMeals = donations
      .filter((d) => !["cancelled", "expired", "rejected"].includes(d.status))
      .reduce((sum, d) => sum + Number(d.quantity || 0), 0);
    const active = donations.filter((d) => d.status === "posted").length;
    const inProgress = donations.filter((d) =>
      ["claimed", "assigned", "picked_up"].includes(d.status)
    ).length;
    const completed = donations.filter((d) => d.status === "delivered").length;
    return { totalMeals, active, inProgress, completed };
  }, [donations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...donations]
      .sort((a, b) => b.id - a.id)
      .filter((d) => {
        const status = d.status === "picked_up" ? "assigned" : d.status;
        if (statusFilter !== "all" && status !== statusFilter) return false;
        if (!q) return true;
        return (
          d.title.toLowerCase().includes(q) ||
          d.address.toLowerCase().includes(q) ||
          String(d.id).includes(q)
        );
      });
  }, [donations, search, statusFilter]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handlePost(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        quantity: Number(form.quantity),
        food_type: form.food_type,
        storage: form.storage,
        prepared_at: new Date(form.prepared_at).toISOString(),
        deadline: new Date(form.deadline).toISOString(),
        address: form.address.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      };
      await apiRequest("/donations", { method: "POST", body: payload, token });
      toast.success("Fresh batch posted! Nearby NGOs can claim it now 🍱");
      setForm(EMPTY_FORM());
      setTab("listings");
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiRequest(`/donations/${cancelTarget.id}/cancel`, { method: "POST", token });
      toast.info(`Cancelled "${cancelTarget.title}"`);
      setCancelTarget(null);
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setCancelling(false);
    }
  }

  async function openMatches(donation) {
    setMatchTarget(donation);
    setMatchResults([]);
    setMatchLoading(true);
    try {
      const data = await apiRequest(`/donations/${donation.id}/matches`, { token });
      setMatchResults(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
      setMatchTarget(null);
    } finally {
      setMatchLoading(false);
    }
  }
  async function showOtp(donation) {
    setOtpLoadingId(donation.id);
    try {
      const data = await apiRequest(`/pickups/${donation.id}/otp`, { token });
      setOtpInfo({ title: donation.title, otp: data.otp });
    } catch (err) {
      if (err.status === 401) {
        onAuthError?.();
        return;
      }
      toast.error(err.message);
      await load(true);
    } finally {
      setOtpLoadingId(null);
    }
  }

  const firstName = (userName || "").split(" ")[0] || "Chef";

  return (
    <div className="dashboard">
      <div className="welcome-banner welcome-banner--peach">
        <div>
          <span className="welcome-kicker">🍳 Donor Kitchen</span>
          <h1 className="page-title">Hey {firstName}, got extra warmth to share?</h1>
          <p className="page-subtitle">
            Post surplus meals in seconds, discover the closest happy NGOs, and watch every plate
            find a home.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => load(true)}
            disabled={refreshing}
          >
            <IconRefresh size={15} className={refreshing ? "spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setTab(tab === "post" ? "listings" : "post")}
          >
            <IconPlus size={16} />
            {tab === "post" ? "My food batches" : "Share extra food"}
          </button>
        </div>
      </div>

      <section className="kpi-grid">
        <KpiCard
          label="Meals Shared"
          value={stats.totalMeals.toLocaleString()}
          sublabel="Plates saved from waste"
          emoji="🍛"
          tone="peach"
        />
        <KpiCard
          label="Fresh & Open"
          value={stats.active}
          sublabel="Ready for an NGO claim"
          emoji="🧺"
          tone="honey"
        />
        <KpiCard
          label="On the Move"
          value={stats.inProgress}
          sublabel="Claimed or with a rider"
          emoji="🛵"
          tone="mint"
        />
        <KpiCard
          label="Happy Deliveries"
          value={stats.completed}
          sublabel={`From ${donations.length} total posts`}
          emoji="💛"
          tone="berry"
        />
      </section>

      <div className="tabs-bar">
        <div className="tabs">
          <button
            type="button"
            className={`tab ${tab === "listings" ? "is-active" : ""}`}
            onClick={() => setTab("listings")}
          >
            🍱 My Donations
            <span className="tab-count">{donations.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${tab === "post" ? "is-active" : ""}`}
            onClick={() => setTab("post")}
          >
            ✨ Post New Batch
          </button>
        </div>
      </div>

      {tab === "post" ? (
        <div className="split-form-grid">
          <form className="surface form-surface" onSubmit={handlePost}>
            <div className="surface-head">
              <h3>Tell us about the food 🥘</h3>
              <p>A yummy title and accurate deadline help nearby NGOs scoop it up quickly.</p>
            </div>

            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="d-title">What’s on the menu?</label>
                <input
                  id="d-title"
                  className="input"
                  placeholder="e.g. Warm Veg Pulao, Fresh Bakery Rolls, Fruit Salad Cups"
                  value={form.title}
                  onChange={(e) => updateField("title", e.target.value)}
                  minLength={2}
                  maxLength={150}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="d-qty">How many meals?</label>
                <input
                  id="d-qty"
                  type="number"
                  min={1}
                  max={100000}
                  className="input"
                  value={form.quantity}
                  onChange={(e) => updateField("quantity", e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label>Food type</label>
                <div className="segmented segmented--full">
                  {[
                    { id: "veg", label: "Veg", emoji: "🥬" },
                    { id: "non_veg", label: "Non-Veg", emoji: "🍗" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`segmented-btn ${form.food_type === opt.id ? "is-active" : ""}`}
                      onClick={() => updateField("food_type", opt.id)}
                    >
                      <span>{opt.emoji}</span>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field span-2">
                <label>How is it packed / stored?</label>
                <div className="storage-picker">
                  {[
                    { id: "hot", label: "Hot & Warm", desc: "Steaming bowls or tiffins", emoji: "🔥" },
                    {
                      id: "room_temp",
                      label: "Room Temp",
                      desc: "Bakery & cozy parcels",
                      emoji: "🧺",
                    },
                    {
                      id: "refrigerated",
                      label: "Chilled",
                      desc: "Salads, fruits & cool jars",
                      emoji: "🧊",
                    },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`storage-option ${form.storage === s.id ? "is-active" : ""}`}
                      onClick={() => updateField("storage", s.id)}
                    >
                      <span className="storage-option-emoji">{s.emoji}</span>
                      <strong>{s.label}</strong>
                      <small>{s.desc}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="d-prep">Prepared at</label>
                <input
                  id="d-prep"
                  type="datetime-local"
                  className="input"
                  value={form.prepared_at}
                  onChange={(e) => updateField("prepared_at", e.target.value)}
                  required
                />
                <span className="field-hint">Right now or earlier today</span>
              </div>

              <div className="field">
                <label htmlFor="d-deadline">Best picked up before</label>
                <input
                  id="d-deadline"
                  type="datetime-local"
                  className="input"
                  value={form.deadline}
                  onChange={(e) => updateField("deadline", e.target.value)}
                  required
                />
                <span className="field-hint">Must be in the future</span>
              </div>

              <div className="field span-2">
                <div className="label-row">
                  <label htmlFor="d-address">Pickup address</label>
                  <LocationButton
                    onLocate={(lat, lng) => {
                      updateField("latitude", String(lat));
                      updateField("longitude", String(lng));
                      toast.success("Location pinned! 📍");
                    }}
                    onError={(msg) => toast.error(msg)}
                  />
                </div>
                <input
                  id="d-address"
                  className="input"
                  placeholder="Street, cozy landmark, area, city"
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  minLength={5}
                  maxLength={300}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="d-lat">Latitude</label>
                <input
                  id="d-lat"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  className="input input--mono"
                  placeholder="e.g. 28.6139"
                  value={form.latitude}
                  onChange={(e) => updateField("latitude", e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="d-lng">Longitude</label>
                <input
                  id="d-lng"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  className="input input--mono"
                  placeholder="e.g. 77.2090"
                  value={form.longitude}
                  onChange={(e) => updateField("longitude", e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setForm(EMPTY_FORM())}>
                Clear form
              </button>
              <button type="submit" className="btn btn--primary" disabled={submitting}>
                {submitting ? "Sharing…" : "Share this batch 🍽️"}
              </button>
            </div>
          </form>

          <aside className="surface preview-surface">
            <div className="surface-head">
              <h3>Menu card preview</h3>
              <p>Your pickup address stays tucked away until a verified NGO claims it.</p>
            </div>
            <div className="preview-card">
              <FoodThumb
                title={form.title}
                food_type={form.food_type}
                storage={form.storage}
                overlayRight={<StatusBadge status="posted" />}
              />
              <div className="preview-card-body">
                <h4 className="donation-title">{form.title.trim() || "Your yummy food batch"}</h4>
                <div className="card-meta-row">
                  <span className="meal-pill">
                    <IconUtensils size={13} />
                    <strong>{form.quantity || 0}</strong> meals
                  </span>
                  <FoodTypeBadge type={form.food_type} />
                  <StorageBadge storage={form.storage} />
                </div>
                <div className="preview-detail">
                  <IconClock size={14} />
                  <span>
                    Best before:{" "}
                    {form.deadline ? formatDateTime(new Date(form.deadline).toISOString()) : "—"}
                  </span>
                </div>
                <div className="preview-detail">
                  <IconMapPin size={14} />
                  <span>{form.address.trim() || "Address hidden until claimed"}</span>
                </div>
              </div>
            </div>

            <div className="info-note">
              <span>✨</span>
              <p>
                Tip: Try words like <strong>biryani</strong>, <strong>bakery</strong>, or{" "}
                <strong>salad</strong> in the title to auto-pick a cozy matching food photo!
              </p>
            </div>
          </aside>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-box">
              <IconSearch size={15} />
              <input
                type="text"
                placeholder="Search meals, street, or ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="chip-row">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`chip ${statusFilter === f.id ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <SkeletonCards count={3} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={
                donations.length === 0 ? "Your kitchen shelf is empty!" : "No matching dishes found"
              }
              description={
                donations.length === 0
                  ? "Share your first extra batch of warm food and we'll help match it with lovely nearby NGOs."
                  : "Try clearing the search or picking a different status pill."
              }
              action={
                donations.length === 0 && (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setTab("post")}
                  >
                    <IconPlus size={16} />
                    Share extra food
                  </button>
                )
              }
            />
          ) : (
            <div className="cards-grid">
              {filtered.map((d) => {
                const canCancel = ["posted", "claimed"].includes(d.status);
                const canMatch = d.status === "posted";
                return (
                  <article key={d.id} className="entity-card entity-card--photo">
                    <FoodThumb
                      title={d.title}
                      food_type={d.food_type}
                      storage={d.storage}
                      overlayRight={<StatusBadge status={d.status} />}
                    />
                    <div className="entity-card-body">
                      <div className="card-top">
                        <h3 className="donation-title">{d.title}</h3>
                        <span className="card-id">#{d.id}</span>
                      </div>

                      <div className="card-meta-row">
                        <span className="meal-pill">
                          <IconUtensils size={13} />
                          <strong>{d.quantity}</strong> meals
                        </span>
                        <FoodTypeBadge type={d.food_type} />
                        <StorageBadge storage={d.storage} />
                      </div>

                      <div className="card-info-list">
                        <div className="card-info-item">
                          <IconClock size={14} />
                          <span>By {formatDateTime(d.deadline)}</span>
                          {!["delivered", "cancelled", "expired", "rejected"].includes(d.status) && (
                            <CountdownPill deadline={d.deadline} />
                          )}
                        </div>
                        <div className="card-info-item">
                          <IconMapPin size={14} />
                          <span className="truncate">{d.address}</span>
                          <a
                            href={mapsLink(d.latitude, d.longitude, d.address)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-map-link"
                            title="Open in Google Maps"
                          >
                            <IconExternalLink size={13} />
                          </a>
                        </div>
                      </div>

                      <DonationStepper status={d.status} />
                                            {["assigned", "picked_up"].includes(d.status) && (
                        <LiveMap donationId={d.id} token={token} />
                      )}

                      {d.status === "rejected" && d.reject_reason && (
                        <div className="inline-warning">
                          <IconAlert size={14} />
                          <span>Rejected: {d.reject_reason}</span>
                        </div>
                      )}

                      {(canMatch || canCancel || d.status === "assigned") && (
                        <div className="card-actions">
                          {d.status === "assigned" && (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={otpLoadingId === d.id}
                              onClick={() => showOtp(d)}
                            >
                              {otpLoadingId === d.id ? "Loading…" : "Show pickup OTP"}
                            </button>
                          )}
                          {canMatch && (
                            <button
                              type="button"
                              className="btn btn--soft btn--sm"
                              onClick={() => openMatches(d)}
                            >
                              <IconSparkles size={14} />
                              Find NGOs
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              className="btn btn--danger-ghost btn--sm"
                              onClick={() => setCancelTarget(d)}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(matchTarget)}
        onClose={() => setMatchTarget(null)}
        title="Best NGO Matches ✨"
        subtitle={
          matchTarget
            ? `Closest & fairest verified kitchens for "${matchTarget.title}" (${matchTarget.quantity} meals)`
            : ""
        }
        width="md"
      >
        <div className="match-explainer">
          <span>💛</span>
          <span>
            Ranked with <strong>70% closeness</strong> (within 25 km &amp; in time) and{" "}
            <strong>30% fairness</strong> so every community kitchen gets a turn.
          </span>
        </div>

        {matchLoading ? (
          <div className="match-loading">
            <div className="skeleton skeleton-line w-80" />
            <div className="skeleton skeleton-line w-60" />
            <div className="skeleton skeleton-block" />
          </div>
        ) : matchResults.length === 0 ? (
          <EmptyState
            title="No matching NGOs nearby yet"
            description="No verified NGO within 25 km currently fits this meal size, food type, and pickup deadline."
          />
        ) : (
          <ol className="match-list">
            {matchResults.map((m, idx) => {
              const pct = Math.min(100, Math.round(m.score * 100));
              const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
              return (
                <li key={m.organisation_id} className="match-item">
                  <div className={`match-rank ${idx === 0 ? "is-top" : ""}`}>{medal}</div>
                  <div className="match-body">
                    <div className="match-row">
                      <strong>{m.name}</strong>
                      <span className="match-score">{pct}% match</span>
                    </div>
                    <div className="score-track" aria-hidden="true">
                      <div className="score-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="match-meta">
                      <span>📍 {m.distance_km} km away</span>
                      <span>·</span>
                      <span className="mono">score {m.score}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Modal>

      <Modal
        open={Boolean(otpInfo)}
        onClose={() => setOtpInfo(null)}
        title="Pickup OTP"
        subtitle={otpInfo ? `Tell this to the volunteer for "${otpInfo.title}"` : ""}
        width="sm"
      >
        <h2 className="mono" style={{ textAlign: "center", letterSpacing: "0.3em" }}>
          {otpInfo?.otp}
        </h2>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this food batch?"
        message={
          cancelTarget
            ? `Are you sure you want to remove "${cancelTarget.title}" from the sharing board?`
            : ""
        }
        confirmLabel="Yes, cancel it"
        tone="danger"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
