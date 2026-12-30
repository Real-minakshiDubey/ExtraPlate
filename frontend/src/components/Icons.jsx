export function BrandLogo({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="brand-mascot"
    >
      {/* Warm apricot-honey background tile */}
      <rect width="48" height="48" rx="16" fill="url(#epCuteBg)" />
      {/* Gentle steam wisps */}
      <path
        d="M17 11.5C16.2 9.8 17.8 8.7 17 7"
        stroke="#FFF6E5"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.88"
        className="steam-wisp"
      />
      <path
        d="M23.5 10.5C22.7 8.8 24.3 7.4 23.5 5.8"
        stroke="#FFF6E5"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.92"
        className="steam-wisp steam-wisp--delay"
      />
      {/* Cute ceramic plate outer */}
      <circle cx="24" cy="27.5" r="14.5" fill="#FFFDF8" />
      {/* Inner rim */}
      <circle cx="24" cy="27.5" r="10.8" fill="#FFF3E0" stroke="#F0D4B4" strokeWidth="1.4" />
      {/* Smiling eyes */}
      <circle cx="19.8" cy="26.2" r="1.55" fill="#3B2A1E" />
      <circle cx="28.2" cy="26.2" r="1.55" fill="#3B2A1E" />
      {/* Tiny sparkles in eyes */}
      <circle cx="19.3" cy="25.6" r="0.5" fill="#FFFFFF" />
      <circle cx="27.7" cy="25.6" r="0.5" fill="#FFFFFF" />
      {/* Rosy cheeks */}
      <ellipse cx="16.8" cy="28.9" rx="2.1" ry="1.2" fill="#F6A292" opacity="0.72" />
      <ellipse cx="31.2" cy="28.9" rx="2.1" ry="1.2" fill="#F6A292" opacity="0.72" />
      {/* Sweet happy smile */}
      <path
        d="M21 29.8C22 31.3 26 31.3 27 29.8"
        stroke="#3B2A1E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Cute sprouting basil leaf on the rim */}
      <path
        d="M34.5 17.5C34.2 13 37.8 9.8 41.2 10.2C41 14.2 38.2 17.2 34.5 17.5Z"
        fill="#41A867"
        stroke="#FFFDF8"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M34.5 17.5C32.2 14.8 30.2 13.8 28.4 14.4C29.4 16.9 31.8 18.2 34.5 17.5Z"
        fill="#69C488"
        stroke="#FFFDF8"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="epCuteBg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E98249" />
          <stop offset="1" stopColor="#C9592E" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function CuteEmptyPlate({ size = 84 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle cx="48" cy="52" r="34" fill="#FFF1DC" />
      <ellipse cx="48" cy="70" rx="28" ry="6" fill="#EBD7BE" opacity="0.7" />
      <path d="M22 50C22 63 33.6 70 48 70C62.4 70 74 63 74 50H22Z" fill="#FFFDF8" stroke="#D8BFA3" strokeWidth="2.5" />
      <ellipse cx="48" cy="50" rx="26" ry="7.5" fill="#FFF6E9" stroke="#D8BFA3" strokeWidth="2.5" />
      <ellipse cx="48" cy="50" rx="18" ry="4.5" fill="#F6DFC2" />
      {/* Gentle steam */}
      <path d="M39 36C37 31 41 28 39 23" stroke="#E08A55" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" className="steam-wisp" />
      <path d="M48 34C46 29 50 25 48 20" stroke="#41A867" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" className="steam-wisp steam-wisp--delay" />
      <path d="M57 36C55 31 59 28 57 23" stroke="#E08A55" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" className="steam-wisp" />
      {/* Cute face on bowl */}
      <circle cx="40.5" cy="59" r="1.9" fill="#4A3425" />
      <circle cx="55.5" cy="59" r="1.9" fill="#4A3425" />
      <ellipse cx="36" cy="61.5" rx="2.8" ry="1.5" fill="#F7A796" opacity="0.7" />
      <ellipse cx="60" cy="61.5" rx="2.8" ry="1.5" fill="#F7A796" opacity="0.7" />
      <path d="M44 61.5C45.5 63.8 50.5 63.8 52 61.5" stroke="#4A3425" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

const baseProps = (size = 18, className = "") => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className,
  "aria-hidden": true,
});

export const IconClock = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

export const IconMapPin = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
    <circle cx="12" cy="10" r="2.8" />
  </svg>
);

export const IconFlame = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 2c1 4-2 5.5-2 8.5a3.5 3.5 0 0 0 7 0c0-2-1-3.5-1.5-5 3 2 4.5 5 4.5 8A8 8 0 1 1 4 13.5c0-4 3-7 8-11.5Z" />
  </svg>
);

export const IconSnow = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1" />
    <path d="m9 4 3 2 3-2M9 20l3-2 3 2M4 9l2 3-2 3M20 9l-2 3 2 3" />
  </svg>
);

export const IconBox = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
  </svg>
);

export const IconSparkles = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="m12 3 1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3Z" />
    <path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z" />
  </svg>
);

export const IconPlus = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconRefresh = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M21 12a9 9 0 0 1-15.4 6.4L3 16M3 12a9 9 0 0 1 15.4-6.4L21 8" />
    <path d="M21 3v5h-5M3 21v-5h5" />
  </svg>
);

export const IconSearch = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="11" cy="11" r="7.5" />
    <path d="m20 20-3.8-3.8" />
  </svg>
);

export const IconCheck = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const IconX = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const IconAlert = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M12 8v5M12 16.5h.01" />
  </svg>
);

export const IconLogout = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
  </svg>
);

export const IconNavigation = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <polygon points="3 11 22 2 13 21 11 13 3 11" />
  </svg>
);

export const IconTruck = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
    <path d="M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
    <circle cx="17" cy="18" r="2" />
    <circle cx="7" cy="18" r="2" />
  </svg>
);

export const IconBuilding = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3" />
  </svg>
);

export const IconHeart = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 0 1 7.1-7.1l.4.4.4-.4a5 5 0 0 1 7.1 7.1Z" />
  </svg>
);

export const IconShield = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M12 2.5 20 6v6c0 5-3.4 8.7-8 9.5-4.6-.8-8-4.5-8-9.5V6l8-3.5Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const IconUtensils = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2.5 0 3.5 2.5 3.5 6.5S19.5 13 17 13" />
  </svg>
);

export const IconCopy = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

export const IconExternalLink = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </svg>
);

export const IconEye = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const IconEyeOff = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
    <path d="M9.9 5.2A9.7 9.7 0 0 1 12 5c6.2 0 10 7 10 7a17.5 17.5 0 0 1-3.2 4.3M6.6 6.6C3.8 8.6 2 12 2 12s3.8 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
  </svg>
);

export const IconLock = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

export const IconActivity = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M3 12h4l3-8 4 16 3-8h4" />
  </svg>
);

export const IconArrowRight = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const IconThermometer = ({ size, className }) => (
  <svg {...baseProps(size, className)}>
    <path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z" />
  </svg>
);
