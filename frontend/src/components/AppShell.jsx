import { getInitials, ROLE_META } from "../lib/format";
import {
  BrandLogo,
  IconHeart,
  IconLogout,
  IconShield,
  IconTruck,
  IconUtensils,
} from "./Icons";

const ROLE_ICONS = {
  donor: IconUtensils,
  ngo: IconHeart,
  volunteer: IconTruck,
  admin: IconShield,
};

export default function AppShell({ user, backendStatus, onLogout, children }) {
  const roleMeta = ROLE_META[user.role] || {
    label: user.role,
    shortLabel: user.role,
    tagline: "Food Rescue",
    emoji: "🍽️",
    tone: "peach",
  };
  const RoleIcon = ROLE_ICONS[user.role] || IconUtensils;

  return (
    <div className={`app-shell role--${user.role}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup">
            <BrandLogo size={40} />
            <div>
              <span className="brand-name brand-name--dark">ExtraPlate</span>
              <span className="brand-sub brand-sub--dark">
                {roleMeta.emoji} {roleMeta.tagline}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <span
              className={`role-badge role-badge--${user.role}`}
              title={`Signed in as ${roleMeta.label}`}
            >
              <RoleIcon size={14} />
              <span>{roleMeta.shortLabel || roleMeta.label}</span>
            </span>

            <span
              className={`api-pill api-pill--${backendStatus}`}
              title={
                backendStatus === "online"
                  ? "FastAPI backend is healthy"
                  : "Cannot reach backend server"
              }
            >
              <span className="api-dot" />
              <span className="hide-xs">
                {backendStatus === "online"
                  ? "Live"
                  : backendStatus === "checking"
                  ? "Checking"
                  : "Offline"}
              </span>
            </span>

            <div className="user-chip">
              <div className={`avatar avatar--${roleMeta.tone}`}>{getInitials(user.name)}</div>
              <div className="user-chip-info hide-sm">
                <span className="user-chip-name">{user.name}</span>
                <span className="user-chip-role">{roleMeta.label}</span>
              </div>
            </div>

            <button type="button" className="btn btn--ghost btn--sm" onClick={onLogout}>
              <IconLogout size={15} />
              <span className="hide-xs">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="workspace">{children}</main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>🍽️ Made for sharing good food</span>
          <span className="footer-sep">·</span>
          <span>25 km neighborhood matching</span>
          <span className="footer-sep">·</span>
          <span>{user.email}</span>
        </div>
      </footer>
    </div>
  );
}
