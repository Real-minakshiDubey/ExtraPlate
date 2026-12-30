export function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "EP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getTimeLeftMeta(deadlineIso, nowMs = Date.now()) {
  const target = new Date(deadlineIso).getTime();
  if (Number.isNaN(target)) {
    return { label: "—", tone: "neutral", expired: false, urgent: false };
  }
  const diffMs = target - nowMs;
  if (diffMs <= 0) {
    return { label: "Expired", tone: "expired", expired: true, urgent: false };
  }
  const totalMin = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;

  let label = "";
  if (days > 0) label = `${days}d ${hours}h left`;
  else if (hours > 0) label = `${hours}h ${mins}m left`;
  else label = `${mins}m left`;

  const urgent = totalMin <= 60;
  const soon = totalMin <= 180;
  return {
    label,
    tone: urgent ? "urgent" : soon ? "soon" : "calm",
    expired: false,
    urgent,
  };
}

export function toDateTimeLocalValue(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function defaultDonationTimes() {
  const now = new Date();
  const prepared = new Date(now.getTime() - 30 * 60000);
  const deadline = new Date(now.getTime() + 4 * 60 * 60000);
  return {
    prepared_at: toDateTimeLocalValue(prepared),
    deadline: toDateTimeLocalValue(deadline),
  };
}

export function mapsLink(lat, lng, address) {
  if (typeof lat === "number" && typeof lng === "number" && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || "")}`;
}

/**
 * Picks a cozy, realistic local food visual + cute sticker label
 * for any donation based on title keywords, food_type, and storage.
 */
export function getFoodVisual({ title = "", food_type = "veg", storage = "hot" } = {}) {
  const t = title.toLowerCase();

  if (/(bakery|bread|roti|naan|croissant|cake|muffin|pastry|bun|biscuit|samosa|puff|snack|sandwich|wrap|roll)/.test(t)) {
    return {
      src: "/images/food-room.jpg",
      sticker: "🥐 Fresh Parcel",
      emoji: "🥐",
      tint: "honey",
    };
  }
  if (/(salad|fruit|juice|curd|raita|yogurt|smoothie|dessert|ice|pudding|chilled|milk|lassi)/.test(t)) {
    return {
      src: "/images/food-chilled.jpg",
      sticker: "🥗 Fresh & Cool",
      emoji: "🥗",
      tint: "mint",
    };
  }
  if (food_type === "non_veg" || /(chicken|mutton|fish|egg|biryani|kebab|meat)/.test(t)) {
    return {
      src: "/images/food-nonveg.jpg",
      sticker: "🍗 Hearty Feast",
      emoji: "🍗",
      tint: "berry",
    };
  }
  if (storage === "refrigerated") {
    return {
      src: "/images/food-chilled.jpg",
      sticker: "🧊 Chilled Fresh",
      emoji: "🥗",
      tint: "mint",
    };
  }
  if (storage === "room_temp") {
    return {
      src: "/images/food-room.jpg",
      sticker: "🧺 Ready Box",
      emoji: "🥐",
      tint: "honey",
    };
  }
  return {
    src: "/images/food-hot.jpg",
    sticker: "🍛 Warm Meal",
    emoji: "🍛",
    tint: "peach",
  };
}

export const ROLE_META = {
  donor: {
    label: "Kitchen Donor",
    shortLabel: "Donor",
    tagline: "Sharing Warm Meals",
    emoji: "🍳",
    tone: "peach",
  },
  ngo: {
    label: "NGO Partner",
    shortLabel: "NGO",
    tagline: "Feeding Communities",
    emoji: "🤲",
    tone: "mint",
  },
  volunteer: {
    label: "Food Hero",
    shortLabel: "Volunteer",
    tagline: "Delivering Smiles",
    emoji: "🛵",
    tone: "honey",
  },
  admin: {
    label: "Admin",
    shortLabel: "Admin",
    tagline: "Keeping It Safe",
    emoji: "🛡️",
    tone: "slate",
  },
};

export const STATUS_META = {
  posted: { label: "Fresh & Open", tone: "info" },
  claimed: { label: "Claimed", tone: "amber" },
  assigned: { label: "On the Way", tone: "teal" },
  picked_up: { label: "Picked Up", tone: "purple" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Past Time", tone: "danger" },
  rejected: { label: "Rejected", tone: "danger" },
  pending: { label: "Reviewing", tone: "amber" },
  approved: { label: "Verified Kitchen", tone: "success" },
};

export const STORAGE_META = {
  hot: { label: "Hot", emoji: "🔥", desc: "Best served warm" },
  room_temp: { label: "Room Temp", emoji: "🧺", desc: "Boxed & cozy" },
  refrigerated: { label: "Chilled", emoji: "🧊", desc: "Kept cool & crisp" },
};

export const FOOD_TYPE_META = {
  veg: { label: "Veg", emoji: "🥬" },
  non_veg: { label: "Non-Veg", emoji: "🍗" },
  both: { label: "Veg & Non-Veg", emoji: "🍱" },
};
