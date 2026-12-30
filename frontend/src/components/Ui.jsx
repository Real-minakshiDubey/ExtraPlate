import { useEffect, useState } from "react";
import {
  FOOD_TYPE_META,
  getFoodVisual,
  getTimeLeftMeta,
  STATUS_META,
  STORAGE_META,
} from "../lib/format";
import {
  CuteEmptyPlate,
  IconCheck,
  IconClock,
  IconCopy,
  IconFlame,
  IconNavigation,
  IconSnow,
  IconThermometer,
  IconX,
} from "./Icons";

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, tone: "neutral" };
  return (
    <span className={`badge badge--${meta.tone}`}>
      <span className="badge-dot" />
      {meta.label}
    </span>
  );
}

export function FoodTypeBadge({ type }) {
  const meta = FOOD_TYPE_META[type] || { label: type };
  return (
    <span className={`food-tag food-tag--${type}`}>
      <span className="food-mark" aria-hidden="true">
        <span className="food-mark-dot" />
      </span>
      {meta.label}
    </span>
  );
}

export function StorageBadge({ storage }) {
  const meta = STORAGE_META[storage] || { label: storage };
  const Icon =
    storage === "hot" ? IconFlame : storage === "refrigerated" ? IconSnow : IconThermometer;
  return (
    <span className={`storage-tag storage-tag--${storage}`}>
      <Icon size={13} />
      {meta.label}
    </span>
  );
}

export function FoodThumb({ title, food_type, storage, overlayLeft, overlayRight, compact = false }) {
  const visual = getFoodVisual({ title, food_type, storage });
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`food-thumb food-thumb--${visual.tint} ${compact ? "food-thumb--compact" : ""}`}>
      {!imgFailed ? (
        <img
          src={visual.src}
          alt={title || visual.sticker}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div className="food-thumb-fallback" aria-hidden="true">
          <span>{visual.emoji}</span>
        </div>
      )}
      <div className="food-thumb-scrim" aria-hidden="true" />
      <div className="food-thumb-top">
        {overlayLeft || <span className="sticker-pill">{visual.sticker}</span>}
        {overlayRight}
      </div>
    </div>
  );
}

export function CountdownPill({ deadline }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);
  const meta = getTimeLeftMeta(deadline, now);
  return (
    <span className={`countdown countdown--${meta.tone}`}>
      <IconClock size={12} />
      {meta.label}
    </span>
  );
}

export function KpiCard({ label, value, sublabel, emoji, icon, tone = "peach" }) {
  return (
    <div className={`kpi-card kpi-card--${tone}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {(emoji || icon) && (
          <span className="kpi-icon">{emoji ? <span className="kpi-emoji">{emoji}</span> : icon}</span>
        )}
      </div>
      <div className="kpi-value">{value}</div>
      {sublabel && <div className="kpi-sub">{sublabel}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, width = "md" }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="dialog" aria-modal="true">
      <div
        className={`modal-panel modal-panel--${width}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 className="modal-title">{title}</h3>
            {subtitle && <p className="modal-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <IconX size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "danger",
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} width="sm">
      <p className="confirm-text">{message}</p>
      <div className="confirm-actions">
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={loading}>
          Keep it
        </button>
        <button
          type="button"
          className={`btn btn--${tone}`}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? "Processing…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-mascot">
        <CuteEmptyPlate size={92} />
      </div>
      <h4 className="empty-title">{title}</h4>
      <p className="empty-desc">{description}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function SkeletonCards({ count = 3 }) {
  return (
    <div className="cards-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton skeleton-banner" />
          <div className="skeleton skeleton-line w-60" />
          <div className="skeleton skeleton-line w-40" />
          <div className="skeleton skeleton-line w-80" />
        </div>
      ))}
    </div>
  );
}

const DONATION_STEPS = [
  { key: "posted", label: "Posted", emoji: "🍳" },
  { key: "claimed", label: "Claimed", emoji: "🤲" },
  { key: "assigned", label: "On way", emoji: "🛵" },
  { key: "picked_up", label: "Picked", emoji: "📦" },
  { key: "delivered", label: "Shared", emoji: "💛" },
];

export function DonationStepper({ status }) {
  if (status === "rejected") {
    return (
      <div className="stepper" aria-label="Status: rejected">
        {DONATION_STEPS.slice(0, -1).map((step) => (
          <div key={step.key} className="step step--done">
            <div className="step-dot">
              <IconCheck size={11} />
            </div>
            <span className="step-label">{step.label}</span>
          </div>
        ))}
        <div className="step step--danger">
          <div className="step-dot">!</div>
          <span className="step-label">Rejected</span>
        </div>
      </div>
    );
  }
  const idx = DONATION_STEPS.findIndex((s) => s.key === status);
  if (idx === -1) return null;
  return (
    <div className="stepper" aria-label={`Status: ${status}`}>
      {DONATION_STEPS.map((step, i) => {
        const done = i < idx;
        const active = i === idx;
        return (
          <div
            key={step.key}
            className={`step ${done ? "step--done" : ""} ${active ? "step--active" : ""}`}
          >
            <div className="step-dot">
              {done ? <IconCheck size={11} /> : <span>{step.emoji}</span>}
            </div>
            <span className="step-label">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function OrgStepper({ status }) {
  const rejected = status === "rejected";
  const approved = status === "approved";
  return (
    <div className="stepper">
      <div className="step step--done">
        <div className="step-dot">
          <IconCheck size={11} />
        </div>
        <span className="step-label">Sent</span>
      </div>
      <div className={`step ${approved ? "step--done" : rejected ? "step--danger" : "step--active"}`}>
        <div className="step-dot">{approved ? <IconCheck size={11} /> : rejected ? "!" : "👀"}</div>
        <span className="step-label">{rejected ? "Needs update" : "Reviewing"}</span>
      </div>
      <div className={`step ${approved ? "step--active" : ""}`}>
        <div className="step-dot">🏅</div>
        <span className="step-label">Verified</span>
      </div>
    </div>
  );
}

export function LocationButton({ onLocate, onError }) {
  const [locating, setLocating] = useState(false);

  function handleLocate() {
    if (!navigator.geolocation) {
      onError?.("Geolocation is not supported by your browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onLocate(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
      },
      () => {
        setLocating(false);
        onError?.("Could not fetch GPS coordinates. Enter them manually.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  return (
    <button
      type="button"
      className="btn btn--soft btn--sm"
      onClick={handleLocate}
      disabled={locating}
    >
      <IconNavigation size={13} />
      {locating ? "Finding you…" : "Use my GPS"}
    </button>
  );
}

export function CopyButton({ text, label = "Copy" }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="copy-btn" onClick={handleCopy} title={`Copy ${label}`}>
      {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
      <span>{copied ? "Copied!" : label}</span>
    </button>
  );
}
