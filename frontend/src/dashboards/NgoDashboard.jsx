import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../lib/api";
import { FOOD_TYPE_META, formatDateTime, mapsLink } from "../lib/format";

import {
  IconAlert,
  IconClock,
  IconExternalLink,
  IconLock,
  IconMapPin,
  IconRefresh,
  IconSearch,
  IconUtensils,
} from "../components/Icons";
import { useToast } from "../components/Toast";
import {
  ConfirmDialog,
  CopyButton,
  CountdownPill,
  DonationStepper,
  EmptyState,
  FoodThumb,
  FoodTypeBadge,
  KpiCard,
  Modal,
  OrgStepper,
  SkeletonCards,
  StatusBadge,
  StorageBadge,
} from "../components/Ui";
import LiveMap from "../components/LiveMap";
import LocationPicker from "../components/LocationPicker";

export default function NgoDashboard({ token, onAuthError }) {
  const toast = useToast();
  const [org, setOrg] = useState(undefined);
  const [available, setAvailable] = useState([]);
  const [claimed, setClaimed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState("available");
  const [search, setSearch] = useState("");
  const [claimingId, setClaimingId] = useState(null);
  const [otpInfo, setOtpInfo] = useState(null);
  const [otpLoadingId, setOtpLoadingId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [unclaimTarget, setUnclaimTarget] = useState(null);
  const [unclaiming, setUnclaiming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [orgForm, setOrgForm] = useState({
    name: "",
    address: "",
    latitude: "",
    longitude: "",
    capacity: "100",
    accepted_food: "both",
  });
  const [submittingOrg, setSubmittingOrg] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      try {
        const mine = await apiRequest("/organisations/me", { token });
        setOrg(mine);
        if (mine?.status === "approved") {
          const [availData, claimedData] = await Promise.all([
            apiRequest("/donations/available", { token }),
            apiRequest("/donations/claimed", { token }),
          ]);
          setAvailable(Array.isArray(availData) ? availData : []);
          setClaimed(Array.isArray(claimedData) ? claimedData : []);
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
        const mine = await apiRequest("/organisations/me", { token });
        if (cancelled) return;
        setOrg(mine);
        if (mine?.status === "approved") {
          const [availData, claimedData] = await Promise.all([
            apiRequest("/donations/available", { token }),
            apiRequest("/donations/claimed", { token }),
          ]);
          if (cancelled) return;
          setAvailable(Array.isArray(availData) ? availData : []);
          setClaimed(Array.isArray(claimedData) ? claimedData : []);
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

  const filteredAvailable = useMemo(() => {
    const q = search.trim().toLowerCase();
    return available.filter((d) => !q || d.title.toLowerCase().includes(q));
  }, [available, search]);

  const filteredClaimed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...claimed]
      .sort((a, b) => b.id - a.id)
      .filter(
        (d) =>
          !q ||
          d.title.toLowerCase().includes(q) ||
          (d.address || "").toLowerCase().includes(q)
      );
  }, [claimed, search]);

  const totalAvailMeals = useMemo(
    () => available.reduce((s, d) => s + Number(d.quantity || 0), 0),
    [available]
  );

  async function handleSubmitOrg(e) {
    e.preventDefault();
    const latNum = Number(orgForm.latitude);
    const lngNum = Number(orgForm.longitude);
    if (
      orgForm.latitude === "" ||
      orgForm.longitude === "" ||
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum)
    ) {
      toast.error("Please select your organisation location on the map before submitting.");
      return;
    }
    setSubmittingOrg(true);
    try {
      await apiRequest("/organisations", {
        method: "POST",
        token,
        body: {
          name: orgForm.name.trim(),
          address: orgForm.address.trim(),
          latitude: latNum,
          longitude: lngNum,
          capacity: Number(orgForm.capacity),
          accepted_food: orgForm.accepted_food,
        },
      });
      toast.success("Yay! Profile sent for admin verification 🎉");
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    } finally {
      setSubmittingOrg(false);
    }
  }

  async function handleClaim(donation) {
    setClaimingId(donation.id);
    try {
      await apiRequest(`/donations/${donation.id}/claim`, { method: "POST", token });
      toast.success(`Claimed "${donation.title}"! Pickup address unlocked 🔓`);
      setTab("claimed");
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
      await load(true);
    } finally {
      setClaimingId(null);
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

  function openReject(donation) {
    setRejectReason("");
    setRejectTarget(donation);
  }

  async function handleReject(e) {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (reason.length < 5 || reason.length > 300) {
      toast.error("Please enter a rejection reason between 5 and 300 characters.");
      return;
    }
    setRejecting(true);
    try {
      await apiRequest(`/donations/${rejectTarget.id}/reject`, {
        method: "POST",
        body: { reason },
        token,
      });
      toast.info(`Rejected "${rejectTarget.title}"`);
      setRejectTarget(null);
      setRejectReason("");
      await load(true);
    } catch (err) {
      if (err.status === 401) {
        onAuthError?.();
        return;
      }
      toast.error(err.message);
      await load(true);
    } finally {
      setRejecting(false);
    }
  }

  async function handleUnclaim() {
    if (!unclaimTarget) return;
    setUnclaiming(true);
    try {
      await apiRequest(`/donations/${unclaimTarget.id}/unclaim`, {
        method: "POST",
        token,
      });
      toast.info(`Gave up claim for "${unclaimTarget.title}"`);
      setUnclaimTarget(null);
      await load(true);
    } catch (err) {
      if (err.status === 401) {
        onAuthError?.();
        return;
      }
      toast.error(err.message);
      setUnclaimTarget(null);
      await load(true);
    } finally {
      setUnclaiming(false);
    }
  }

  function startEdit() {
    setOrgForm({
      name: org.name,
      address: org.address,
      latitude: String(org.latitude),
      longitude: String(org.longitude),
      capacity: String(org.capacity),
      accepted_food: org.accepted_food,
    });
    setEditing(true);
  }

  async function saveProfile(e) {
    e.preventDefault();
    const latNum = Number(orgForm.latitude);
    const lngNum = Number(orgForm.longitude);
    if (
      orgForm.latitude === "" ||
      orgForm.longitude === "" ||
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum)
    ) {
      toast.error("Please select your organisation location on the map before saving.");
      return;
    }
    try {
      await apiRequest("/organisations/me", {
        method: "PUT",
        token,
        body: {
          ...orgForm,
          latitude: latNum,
          longitude: lngNum,
          capacity: Number(orgForm.capacity),
        },
      });
      toast.success("Profile updated");
      setEditing(false);
      await load(true);
    } catch (err) {
      if (err.status === 401) onAuthError?.();
      else toast.error(err.message);
    }
  }

  const editModal = (
    <Modal
      open={editing}
      onClose={() => setEditing(false)}
      title="Edit profile"
      subtitle="Changing name or location needs approval again"
      width="md"
    >
      <form onSubmit={saveProfile}>
        {["name", "address"].map((key) => (
          <div className="field" key={key}>
            <label>{key}</label>
            <input
              className="input"
              type="text"
              value={orgForm[key]}
              onChange={(e) => setOrgForm((p) => ({ ...p, [key]: e.target.value }))}
              required
            />
          </div>
        ))}
        <div className="field">
          <label>Location on map</label>
          <LocationPicker
            lat={orgForm.latitude}
            lng={orgForm.longitude}
            onChange={(lat, lng) => setOrgForm((p) => ({ ...p, latitude: lat, longitude: lng }))}
            onAddress={(address) => setOrgForm((p) => ({ ...p, address }))}
          />
        </div>
        <div className="field">
          <label>capacity</label>
          <input
            className="input"
            type="number"
            step="1"
            value={orgForm.capacity}
            onChange={(e) => setOrgForm((p) => ({ ...p, capacity: e.target.value }))}
            required
          />
        </div>
        <div className="field">
          <label>accepted food</label>
          <select
            className="input"
            value={orgForm.accepted_food}
            onChange={(e) => setOrgForm((p) => ({ ...p, accepted_food: e.target.value }))}
          >
            <option value="veg">Veg</option>
            <option value="non_veg">Non-veg</option>
            <option value="both">Both</option>
          </select>
        </div>
        <button type="submit" className="btn btn--primary">
          Save
        </button>
      </form>
    </Modal>
  );

  if (loading && org === undefined) {
    return (
      <div className="dashboard">
        <div className="page-head">
          <div>
            <h1 className="page-title">NGO Partner Kitchen</h1>
            <p className="page-subtitle">Warming up your profile…</p>
          </div>
        </div>
        <SkeletonCards count={3} />
      </div>
    );
  }

  if (org === null) {
    return (
      <div className="dashboard">
        <div className="welcome-banner welcome-banner--mint">
          <div>
            <span className="welcome-kicker">🤲 NGO Onboarding</span>
            <h1 className="page-title">Let’s introduce your community kitchen</h1>
            <p className="page-subtitle">
              Share your location and meal capacity so we can match you with fresh nearby surplus
              food.
            </p>
          </div>
        </div>

        <div className="split-form-grid">
          <form className="surface form-surface" onSubmit={handleSubmitOrg}>
            <div className="surface-head">
              <h3>Organisation details</h3>
              <p>An admin will verify your profile before you start claiming meals.</p>
            </div>

            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="o-name">NGO / Shelter name</label>
                <input
                  id="o-name"
                  className="input"
                  placeholder="e.g. Hope Community Kitchen"
                  value={orgForm.name}
                  onChange={(e) => setOrgForm((p) => ({ ...p, name: e.target.value }))}
                  minLength={2}
                  maxLength={150}
                  required
                />
              </div>

              <div className="field span-2">
                <label htmlFor="o-address">Drop-off address</label>
                <input
                  id="o-address"
                  className="input"
                  placeholder="Where volunteers should bring the food parcels"
                  value={orgForm.address}
                  onChange={(e) => setOrgForm((p) => ({ ...p, address: e.target.value }))}
                  minLength={5}
                  maxLength={300}
                  required
                />
              </div>

              <div className="field span-2">
                <label>Drop-off location on map</label>
                <LocationPicker
                  lat={orgForm.latitude}
                  lng={orgForm.longitude}
                  onChange={(lat, lng) =>
                    setOrgForm((p) => ({
                      ...p,
                      latitude: lat,
                      longitude: lng,
                    }))
                  }
                  onAddress={(address) => setOrgForm((p) => ({ ...p, address }))}
                />
              </div>

              <div className="field">
                <label htmlFor="o-cap">Max meals per batch</label>
                <input
                  id="o-cap"
                  type="number"
                  min={1}
                  max={100000}
                  className="input"
                  value={orgForm.capacity}
                  onChange={(e) => setOrgForm((p) => ({ ...p, capacity: e.target.value }))}
                  required
                />
                <span className="field-hint">Largest single donation you can safely serve</span>
              </div>

              <div className="field">
                <label>What food do you accept?</label>
                <div className="segmented segmented--full">
                  {[
                    { id: "veg", label: "🥬 Veg" },
                    { id: "non_veg", label: "🍗 Non-Veg" },
                    { id: "both", label: "🍱 Both" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`segmented-btn ${
                        orgForm.accepted_food === opt.id ? "is-active" : ""
                      }`}
                      onClick={() => setOrgForm((p) => ({ ...p, accepted_food: opt.id }))}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={submittingOrg}>
                {submittingOrg ? "Sending…" : "Send for verification 💌"}
              </button>
            </div>
          </form>

          <aside className="surface preview-surface">
            <div className="surface-head">
              <h3>Quick &amp; caring verification</h3>
              <p>We verify every partner so donors know their food is in wonderful hands.</p>
            </div>
            <OrgStepper status="pending" />
            <ul className="checklist">
              <li>
                <span>🛡️</span>
                <span>Keeps our community kitchens safe &amp; trusted</span>
              </li>
              <li>
                <span>🥗</span>
                <span>Only shows food that fits your dietary preference</span>
              </li>
              <li>
                <span>📍</span>
                <span>Unlocks donor pickup addresses the second you claim</span>
              </li>
            </ul>
          </aside>
        </div>
      </div>
    );
  }

  if (org.status !== "approved") {
    return (
      <div className="dashboard">
        <div className="page-head">
          <div>
            <h1 className="page-title">{org.name}</h1>
            <p className="page-subtitle">Organisation verification status</p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <button type="button" className="btn btn--soft btn--sm" onClick={startEdit}>
              Edit profile
            </button>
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
        </div>

        <div className="surface status-hero">
          <div className={`status-hero-icon is-${org.status}`}>
            <span className="status-hero-emoji">{org.status === "rejected" ? "💌" : "⏳"}</span>
          </div>
          <StatusBadge status={org.status} />
          <h2>
            {org.status === "rejected"
              ? "Your profile needs a quick chat"
              : "Our team is checking your cozy kitchen!"}
          </h2>
          <p>
            {org.status === "rejected"
              ? "Please reach out to the platform administrator to update your details."
              : "Once verified, fresh surplus meals near your neighborhood will appear right here."}
          </p>

          <div className="status-hero-stepper">
            <OrgStepper status={org.status} />
          </div>

          <div className="org-summary-grid">
            <div>
              <span>Address</span>
              <strong>{org.address}</strong>
            </div>
            <div>
              <span>Meal Capacity</span>
              <strong>{org.capacity} meals</strong>
            </div>
            <div>
              <span>Accepted Food</span>
              <strong>{FOOD_TYPE_META[org.accepted_food]?.label || org.accepted_food}</strong>
            </div>
            <div>
              <span>Coordinates</span>
              <strong className="mono">
                {org.latitude.toFixed(4)}, {org.longitude.toFixed(4)}
              </strong>
            </div>
          </div>
        </div>

        {editModal}
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="welcome-banner welcome-banner--mint">
        <div>
          <div className="title-with-badge">
            <span className="welcome-kicker">🤲 Verified Community Kitchen</span>
            <StatusBadge status={org.status} />
          </div>
          <h1 className="page-title">Welcome, {org.name}</h1>
          <p className="page-subtitle">
            Accepting <strong>{FOOD_TYPE_META[org.accepted_food]?.label || org.accepted_food}</strong>{" "}
            · Up to <strong>{org.capacity}</strong> meals per batch · {org.address}
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <button type="button" className="btn btn--soft btn--sm" onClick={startEdit}>
            Edit profile
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => load(true)}
            disabled={refreshing}
          >
            <IconRefresh size={15} className={refreshing ? "spin" : ""} />
            Refresh menu
          </button>
        </div>
      </div>

      <section className="kpi-grid">
        <KpiCard
          label="Available Batches"
          value={available.length}
          sublabel="Matching your food preference"
          emoji="🍱"
          tone="mint"
        />
        <KpiCard
          label="Fresh Meals"
          value={totalAvailMeals.toLocaleString()}
          sublabel="Waiting to be claimed"
          emoji="🍛"
          tone="peach"
        />
        <KpiCard
          label="Claimed by You"
          value={claimed.length}
          sublabel="All rescued batches"
          emoji="💛"
          tone="honey"
        />
        <KpiCard
          label="Max Capacity"
          value={org.capacity}
          sublabel={FOOD_TYPE_META[org.accepted_food]?.label}
          emoji="🏠"
          tone="berry"
        />
      </section>

      <div className="tabs-bar">
        <div className="tabs">
          <button
            type="button"
            className={`tab ${tab === "available" ? "is-active" : ""}`}
            onClick={() => setTab("available")}
          >
            🍲 Available Food
            <span className="tab-count">{available.length}</span>
          </button>
          <button
            type="button"
            className={`tab ${tab === "claimed" ? "is-active" : ""}`}
            onClick={() => setTab("claimed")}
          >
            🎁 Claimed Batches
            <span className="tab-count">{claimed.length}</span>
          </button>
        </div>

        <div className="search-box search-box--compact">
          <IconSearch size={15} />
          <input
            type="text"
            placeholder="Find a dish…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {tab === "available" ? (
        filteredAvailable.length === 0 ? (
          <EmptyState
            title="All quiet in the kitchen right now"
            description="When nearby donors post matching surplus meals, fresh cards will pop right up here!"
            action={
              <button type="button" className="btn btn--soft" onClick={() => load(true)}>
                <IconRefresh size={14} />
                Check again
              </button>
            }
          />
        ) : (
          <div className="cards-grid">
            {filteredAvailable.map((d) => {
              const overCapacity = d.quantity > org.capacity;
              return (
                <article key={d.id} className="entity-card entity-card--photo">
                  <FoodThumb
                    title={d.title}
                    food_type={d.food_type}
                    storage={d.storage}
                    overlayRight={<CountdownPill deadline={d.deadline} />}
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
                        <span>Pickup by {formatDateTime(d.deadline)}</span>
                      </div>
                      <div className="card-info-item privacy-note">
                        <IconLock size={13} />
                        <span>Exact address unlocks once you claim it</span>
                      </div>
                    </div>

                    {overCapacity && (
                      <div className="inline-warning">
                        <IconAlert size={14} />
                        <span>Bigger than your {org.capacity}-meal capacity</span>
                      </div>
                    )}

                    <div className="card-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm btn--full"
                        disabled={overCapacity || claimingId === d.id}
                        onClick={() => handleClaim(d)}
                      >
                        {claimingId === d.id
                          ? "Claiming…"
                          : overCapacity
                          ? "Over capacity"
                          : "Claim this batch 🤲"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredClaimed.length === 0 ? (
        <EmptyState
          title="No claimed meals yet"
          description="Claim a yummy available batch to unlock exact donor pickup details for your team or a volunteer."
          action={
            <button type="button" className="btn btn--primary" onClick={() => setTab("available")}>
              Browse fresh food
            </button>
          }
        />
      ) : (
        <div className="cards-grid">
          {filteredClaimed.map((d) => (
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

                <div className="address-box">
                  <div className="address-box-head">
                    <span className="address-label">
                      <IconMapPin size={13} />
                      Pickup spot unlocked
                    </span>
                    <div className="address-box-tools">
                      <CopyButton text={d.address} label="Copy" />
                      <a
                        href={mapsLink(d.latitude, d.longitude, d.address)}
                        target="_blank"
                        rel="noreferrer"
                        className="copy-btn"
                      >
                        <IconExternalLink size={13} />
                        Map
                      </a>
                    </div>
                  </div>
                  <p className="address-text">{d.address}</p>
                </div>

                <div className="card-info-list">
                  <div className="card-info-item">
                    <IconClock size={14} />
                    <span>By {formatDateTime(d.deadline)}</span>
                    {!["delivered", "cancelled", "expired", "rejected"].includes(d.status) && (
                      <CountdownPill deadline={d.deadline} />
                    )}
                  </div>
                </div>

                <DonationStepper status={d.status} />
                                      {["assigned", "picked_up"].includes(d.status) && (
                        <LiveMap donationId={d.id} token={token} />
                      )}

                {d.status === "claimed" && (
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn--danger-ghost btn--sm btn--full"
                      onClick={() => setUnclaimTarget(d)}
                    >
                      Give up claim
                    </button>
                  </div>
                )}

                {d.status === "picked_up" && (
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn--danger-ghost btn--sm"
                      onClick={() => openReject(d)}
                    >
                      Reject food
                    </button>
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={otpLoadingId === d.id}
                      onClick={() => showOtp(d)}
                    >
                      {otpLoadingId === d.id ? "Loading…" : "Show delivery OTP"}
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(otpInfo)}
        onClose={() => setOtpInfo(null)}
        title="Delivery OTP"
        subtitle={
          otpInfo
            ? `Tell this to the volunteer for "${otpInfo.title}"`
            : ""
        }
        width="sm"
      >
        <h2 className="mono" style={{ textAlign: "center", letterSpacing: "0.3em" }}>
          {otpInfo?.otp}
        </h2>
        <div className="info-note">
          <span>⚠️</span>
          <p>Please check the food before sharing this OTP with the volunteer.</p>
        </div>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => {
          if (!rejecting) setRejectTarget(null);
        }}
        title="Reject this food?"
        subtitle={
          rejectTarget
            ? `Tell the donor why "${rejectTarget.title}" could not be accepted.`
            : ""
        }
        width="sm"
      >
        <form onSubmit={handleReject}>
          <div className="field">
            <label htmlFor="reject-reason">Reason for rejection</label>
            <textarea
              id="reject-reason"
              className="input"
              rows={3}
              minLength={5}
              maxLength={300}
              placeholder="e.g. Packaging was damaged and food smelled spoiled"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{ resize: "vertical", fontFamily: "inherit" }}
              required
            />
            <span className="field-hint">
              {rejectReason.trim().length}/300 characters (minimum 5)
            </span>
          </div>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setRejectTarget(null)}
              disabled={rejecting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--danger" disabled={rejecting}>
              {rejecting ? "Rejecting…" : "Reject food"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(unclaimTarget)}
        title="Give up this claim?"
        message={
          unclaimTarget
            ? `"${unclaimTarget.title}" will be posted again so another NGO can claim it.`
            : ""
        }
        confirmLabel="Give up claim"
        tone="danger"
        loading={unclaiming}
        onConfirm={handleUnclaim}
        onClose={() => {
          if (!unclaiming) setUnclaimTarget(null);
        }}
      />

      {editModal}
    </div>
  );
}
