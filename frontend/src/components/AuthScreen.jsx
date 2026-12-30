import { useState } from "react";
import { apiRequest } from "../lib/api";
import {
  BrandLogo,
  IconArrowRight,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconHeart,
  IconTruck,
  IconUtensils,
} from "./Icons";
import { useToast } from "./Toast";

const SIGNUP_ROLES = [
  {
    id: "donor",
    label: "Kitchen Donor",
    desc: "Share warm surplus meals from cafes, events & homes",
    Icon: IconUtensils,
  },
  {
    id: "ngo",
    label: "NGO Partner",
    desc: "Claim verified food batches for your community",
    Icon: IconHeart,
  },
  {
    id: "volunteer",
    label: "Food Hero",
    desc: "Pick up parcels and deliver smiles on wheels",
    Icon: IconTruck,
  },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_SIGNUP_ROLES = new Set(["donor", "ngo", "volunteer"]);

function validateAuth({ mode, name, email, password, role }) {
  const errors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_RE.test(trimmedEmail)) {
    errors.email = "Please enter a valid email address (e.g. you@example.com).";
  }

  if (mode === "register") {
    const trimmedName = name.trim();
    if (!trimmedName) {
      errors.name = "Name is required.";
    } else if (trimmedName.length < 2) {
      errors.name = "Name must be at least 2 characters.";
    } else if (trimmedName.length > 100) {
      errors.name = "Name must be 100 characters or fewer.";
    }

    if (!ALLOWED_SIGNUP_ROLES.has(role)) {
      errors.role = "Please select Donor, NGO, or Volunteer.";
    }

    const missing = [];
    if (password.length < 8) missing.push("8+ characters");
    if (!/[A-Za-z]/.test(password)) missing.push("a letter");
    if (!/\d/.test(password)) missing.push("a number");
    if (password.length > 128) {
      errors.password = "Password must be 128 characters or fewer.";
    } else if (missing.length > 0) {
      errors.password = `Password must include ${missing.join(", ")}.`;
    }
  }

  return errors;
}

export default function AuthScreen({ onAuthenticated, backendStatus }) {
  const toast = useToast();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("donor");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [heroImgOk, setHeroImgOk] = useState(true);

  const hasMinLen = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  function switchMode(next) {
    setMode(next);
    setError("");
    setFieldErrors({});
  }

  function clearFieldError(field) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const validationErrors = validateAuth({ mode, name, email, password, role });
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      if (mode === "register") {
        await apiRequest("/auth/register", {
          method: "POST",
          body: { name: name.trim(), email: email.trim(), password, role },
        });
        toast.success("Welcome to the kitchen! Signing you in…");
      }

      const { access_token } = await apiRequest("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });

      const me = await apiRequest("/auth/me", { token: access_token });
      onAuthenticated({ ...me, token: access_token });
      if (mode === "login") {
        toast.success(`Welcome back, ${me.name}! 🍽️`);
      }
    } catch (err) {
      if (err.status === 422 && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
        setError(err.message || "Please check the highlighted fields.");
      } else if (err.status === 409) {
        const msg = err.message || "This email is already registered.";
        setFieldErrors(/email/i.test(msg) ? { email: msg } : {});
        setError(msg);
      } else {
        setError(err.message || "Authentication failed");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-layout">
      <aside className="auth-hero">
        {heroImgOk && (
          <img
            src="/images/hero-feast.jpg"
            alt="Warm bowls of homemade meals and neatly packed food parcels"
            className="auth-hero-photo"
            onError={() => setHeroImgOk(false)}
          />
        )}
        <div className="auth-hero-scrim" aria-hidden="true" />

        <div className="auth-hero-top">
          <div className="brand-lockup brand-lockup--light">
            <BrandLogo size={44} />
            <div>
              <span className="brand-name">ExtraPlate</span>
              <span className="brand-sub">Community Food Sharing</span>
            </div>
          </div>

          <span className={`api-pill api-pill--light api-pill--${backendStatus}`}>
            <span className="api-dot" />
            {backendStatus === "online"
              ? "Kitchen Live"
              : backendStatus === "checking"
              ? "Warming up…"
              : "Server Offline"}
          </span>
        </div>

        <div className="auth-hero-body">
          <div className="eyebrow">
            <span>🍛</span>
            Fresh food, zero waste, big smiles
          </div>
          <h1 className="hero-title">
            Every extra plate is a <em>warm hug</em> waiting to happen.
          </h1>
          <p className="hero-copy">
            Connect cozy local kitchens, verified NGOs, and friendly volunteers so delicious
            surplus meals reach happy tables while they&apos;re still fresh.
          </p>

          {/* Cute realistic floating food rescue cards */}
          <div className="hero-floating-feed" aria-hidden="true">
            <div className="mini-rescue-card">
              <span className="mini-rescue-emoji">🍱</span>
              <div>
                <strong>Warm Veg Pulao &amp; Dal</strong>
                <span>40 meals · Fresh from kitchen</span>
              </div>
              <span className="mini-rescue-tag">Hot</span>
            </div>
            <div className="mini-rescue-card mini-rescue-card--offset">
              <span className="mini-rescue-emoji">🥐</span>
              <div>
                <strong>Evening Bakery Parcels</strong>
                <span>Claimed by neighborhood shelter</span>
              </div>
              <span className="mini-rescue-tag mini-rescue-tag--mint">Matched</span>
            </div>
          </div>
        </div>

        <div className="auth-hero-footer">
          <div className="hero-badges">
            <span>🌱 25 km smart match</span>
            <span>🛡️ Verified NGOs</span>
            <span>🛵 Live pickups</span>
          </div>
        </div>
      </aside>

      <main className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-mobile-brand">
            <BrandLogo size={38} />
            <div>
              <span className="brand-name brand-name--dark">ExtraPlate</span>
              <span className="brand-sub brand-sub--dark">Share the warmth</span>
            </div>
          </div>

          <div className="auth-header">
            <span className="auth-greeting-chip">
              {mode === "login" ? "👋 Welcome back" : "✨ Pull up a chair"}
            </span>
            <h2>{mode === "login" ? "Sign in to ExtraPlate" : "Join our food family"}</h2>
            <p>
              {mode === "login"
                ? "Hop into your kitchen, NGO, volunteer, or admin board."
                : "Pick your role and start rescuing fresh meals today."}
            </p>
          </div>

          <div className="segmented segmented--full" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`segmented-btn ${mode === "login" ? "is-active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`segmented-btn ${mode === "register" ? "is-active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Create account
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === "register" && (
              <>
                <div className="field">
                  <label htmlFor="auth-name">Your name or kitchen name</label>
                  <input
                    id="auth-name"
                    type="text"
                    className={`input ${fieldErrors.name ? "input--error" : ""}`}
                    placeholder="e.g. Sunny Bakery / Hope Kitchen"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearFieldError("name");
                    }}
                    minLength={2}
                    maxLength={100}
                    required
                    autoComplete="name"
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? "auth-name-err" : undefined}
                  />
                  {fieldErrors.name && (
                    <span id="auth-name-err" className="field-error" role="alert">
                      {fieldErrors.name}
                    </span>
                  )}
                </div>

                <div className="field">
                  <label>How would you like to help?</label>
                  <div className="role-picker">
                    {SIGNUP_ROLES.map((item) => {
                      const active = role === item.id;
                      const RoleIcon = item.Icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`role-option role-option--${item.id} ${active ? "is-active" : ""}`}
                          onClick={() => {
                            setRole(item.id);
                            clearFieldError("role");
                          }}
                          aria-pressed={active}
                        >
                          <span className="role-option-emoji" aria-hidden="true">
                            <RoleIcon size={19} />
                          </span>
                          <span className="role-option-text">
                            <strong>{item.label}</strong>
                            <small>{item.desc}</small>
                          </span>
                          <span className="role-option-check">
                            {active && <IconCheck size={14} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.role && (
                    <span className="field-error" role="alert">
                      {fieldErrors.role}
                    </span>
                  )}
                </div>
              </>
            )}

            <div className="field">
              <label htmlFor="auth-email">Email address</label>
              <input
                id="auth-email"
                type="email"
                className={`input ${fieldErrors.email ? "input--error" : ""}`}
                placeholder="you@kitchen.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                required
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "auth-email-err" : undefined}
              />
              {fieldErrors.email && (
                <span id="auth-email-err" className="field-error" role="alert">
                  {fieldErrors.email}
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-wrap">
                <input
                  id="auth-password"
                  type={showPass ? "text" : "password"}
                  className={`input input--with-icon ${fieldErrors.password ? "input--error" : ""}`}
                  placeholder={
                    mode === "register" ? "8+ chars with a letter & number" : "Enter your password"
                  }
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError("password");
                  }}
                  maxLength={128}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "auth-password-err" : undefined}
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                </button>
              </div>
              {fieldErrors.password && (
                <span id="auth-password-err" className="field-error" role="alert">
                  {fieldErrors.password}
                </span>
              )}
              {mode === "register" && (
                <div className="password-rules" aria-label="Password requirements">
                  <span className={`password-rule ${hasMinLen ? "is-met" : ""}`}>
                    {hasMinLen ? "✓" : "○"} 8+ characters
                  </span>
                  <span className={`password-rule ${hasLetter ? "is-met" : ""}`}>
                    {hasLetter ? "✓" : "○"} Letter
                  </span>
                  <span className={`password-rule ${hasNumber ? "is-met" : ""}`}>
                    {hasNumber ? "✓" : "○"} Number
                  </span>
                </div>
              )}
            </div>

            {error && (
              <div className="form-alert" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--lg btn--full" disabled={loading}>
              <span>
                {loading
                  ? mode === "login"
                    ? "Signing in…"
                    : "Setting your plate…"
                  : mode === "login"
                  ? "Let’s rescue food"
                  : `Join as ${SIGNUP_ROLES.find((r) => r.id === role)?.label}`}
              </span>
              {!loading && <IconArrowRight size={16} />}
            </button>
          </form>

          {mode === "register" && (
            <p className="auth-footnote">
              Admin accounts are created directly by platform keepers.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
