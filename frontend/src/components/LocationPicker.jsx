import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import { IconMapPin, IconNavigation, IconSearch } from "./Icons";

const DEFAULT_CENTER = [22.9734, 78.6569];
const DEFAULT_ZOOM = 5;
const PIN_ZOOM = 15;
const GPS_ZOOM = 16;
const NOMINATIM_MIN_INTERVAL_MS = 1000;
const MAX_ADDRESS_LENGTH = 300;

const pinIcon = L.icon({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});

function parseCoordPair(latStr, lngStr) {
  if (latStr === "" || lngStr === "" || latStr == null || lngStr == null) {
    return null;
  }
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return [lat, lng];
}

export default function LocationPicker({ lat = "", lng = "", onChange, onAddress }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onAddressRef = useRef(onAddress);
  const skipNextPanRef = useRef(false);
  const reverseSeqRef = useRef(0);
  const reverseTimerRef = useRef(null);
  const reverseAbortRef = useRef(null);
  const lastNominatimAtRef = useRef(0);
  const mountedRef = useRef(true);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onAddressRef.current = onAddress;
  }, [onAddress]);

  const cancelReverseGeocode = useRef(() => {
    reverseSeqRef.current += 1;
    if (reverseTimerRef.current) {
      window.clearTimeout(reverseTimerRef.current);
      reverseTimerRef.current = null;
    }
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort();
      reverseAbortRef.current = null;
    }
  });

  const reverseGeocode = useRef((targetLat, targetLng) => {
    if (!onAddressRef.current) return;

    cancelReverseGeocode.current();
    const seq = reverseSeqRef.current;

    const runLookup = async () => {
      if (!mountedRef.current || seq !== reverseSeqRef.current) return;

      const controller = new AbortController();
      reverseAbortRef.current = controller;
      lastNominatimAtRef.current = Date.now();

      try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          targetLat
        )}&lon=${encodeURIComponent(targetLng)}`;
        const res = await fetch(url, {
          headers: {
            Accept: "application/json",
          },
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (!mountedRef.current || seq !== reverseSeqRef.current) return;

        const addressText =
          typeof data?.display_name === "string"
            ? data.display_name.trim().slice(0, MAX_ADDRESS_LENGTH)
            : "";

        if (!addressText) {
          setStatus("Could not look up the address. You can edit it manually.");
          return;
        }

        onAddressRef.current?.(addressText);
        setError("");
        setStatus("Address updated from the pin. You can add a house number or landmark.");
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (!mountedRef.current || seq !== reverseSeqRef.current) return;
        setStatus("Could not look up the address. Keeping the current one.");
      } finally {
        if (reverseAbortRef.current === controller) {
          reverseAbortRef.current = null;
        }
      }
    };

    const elapsed = Date.now() - lastNominatimAtRef.current;
    const waitMs = Math.max(0, NOMINATIM_MIN_INTERVAL_MS - elapsed);

    if (waitMs > 0) {
      reverseTimerRef.current = window.setTimeout(() => {
        reverseTimerRef.current = null;
        runLookup();
      }, waitMs);
    } else {
      runLookup();
    }
  });

  const placeOrMoveMarker = useRef((coords, shouldPan = false, zoom = null) => {
    const map = mapRef.current;
    if (!map) return;

    if (!coords) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    if (markerRef.current) {
      markerRef.current.setLatLng(coords);
    } else {
      const marker = L.marker(coords, {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        skipNextPanRef.current = true;
        setError("");
        setStatus("Pin adjusted. Looking up address…");
        onChangeRef.current?.(pos.lat.toFixed(6), pos.lng.toFixed(6));
        reverseGeocode.current(pos.lat, pos.lng);
      });
      markerRef.current = marker;
    }

    if (shouldPan) {
      const nextZoom = zoom ?? Math.max(map.getZoom(), PIN_ZOOM);
      map.setView(coords, nextZoom);
    }
  });

  // Initialise Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const initial = parseCoordPair(lat, lng);
    const map = L.map(el, {
      center: initial || DEFAULT_CENTER,
      zoom: initial ? PIN_ZOOM : DEFAULT_ZOOM,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    if (initial) {
      placeOrMoveMarker.current(initial, false);
    }

    map.on("click", (e) => {
      const { lat: nextLat, lng: nextLng } = e.latlng;
      skipNextPanRef.current = true;
      placeOrMoveMarker.current([nextLat, nextLng], false);
      setError("");
      setStatus("Pin dropped. Looking up address…");
      onChangeRef.current?.(nextLat.toFixed(6), nextLng.toFixed(6));
      reverseGeocode.current(nextLat, nextLng);
    });

    // Ensure proper sizing inside modals and on mobile viewport changes
    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    if (resizeObserver) resizeObserver.observe(el);

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 200);

    const cancelLookup = cancelReverseGeocode.current;
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      cancelLookup();
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Intentionally run once on mount; external lat/lng updates sync below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync marker when lat/lng props change (including clearing the form)
  useEffect(() => {
    const coords = parseCoordPair(lat, lng);
    if (!coords) {
      cancelReverseGeocode.current();
      placeOrMoveMarker.current(null, false);
      return;
    }

    if (skipNextPanRef.current) {
      skipNextPanRef.current = false;
      placeOrMoveMarker.current(coords, false);
    } else {
      placeOrMoveMarker.current(coords, true);
    }
  }, [lat, lng]);

  function handleUseGps() {
    if (!navigator.geolocation) {
      setError("GPS is not supported by your browser. Search or click the map instead.");
      setStatus("");
      return;
    }

    setLocating(true);
    setError("");
    setStatus("Finding your location…");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLng = pos.coords.longitude.toFixed(6);
        const metres = Math.round(pos.coords.accuracy);

        skipNextPanRef.current = true;
        placeOrMoveMarker.current([pos.coords.latitude, pos.coords.longitude], true, GPS_ZOOM);
        onChangeRef.current?.(nextLat, nextLng);

        if (metres > 100) {
          setStatus(
            `GPS accuracy is about ${metres} m (worse than 100 m). Please drag the pin or zoom in to adjust the exact spot.`
          );
        } else {
          setStatus(`GPS accuracy is about ${metres} m. Check the pin position.`);
        }
        reverseGeocode.current(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setLocating(false);
        setStatus("");
        if (err.code === 1) {
          setError(
            "Location permission was denied. Please allow location access, or search / click the map."
          );
        } else if (err.code === 2) {
          setError("Could not determine your location. Please search or click the map.");
        } else if (err.code === 3) {
          setError("GPS request timed out. Please try again, or search / click the map.");
        } else {
          setError("Could not fetch GPS coordinates. Please search or click the map.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      }
    );
  }

  async function handleSearch() {
    const trimmed = query.trim();
    if (!trimmed) {
      setError("Enter a place, street, or landmark in India to search.");
      setStatus("");
      return;
    }

    setSearching(true);
    setError("");
    setStatus("");

    try {
      lastNominatimAtRef.current = Date.now();
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=1&q=${encodeURIComponent(
        trimmed
      )}`;
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setError("No matching location found in India. Try adding a city or landmark.");
        return;
      }

      const match = data[0];
      const nextLatNum = Number(match.lat);
      const nextLngNum = Number(match.lon);
      if (!Number.isFinite(nextLatNum) || !Number.isFinite(nextLngNum)) {
        setError("Search returned invalid coordinates. Please try another query.");
        return;
      }

      const nextLat = nextLatNum.toFixed(6);
      const nextLng = nextLngNum.toFixed(6);
      skipNextPanRef.current = true;
      placeOrMoveMarker.current([nextLatNum, nextLngNum], true, PIN_ZOOM);
      onChangeRef.current?.(nextLat, nextLng);
      setStatus(`Found: ${match.display_name}. Drag the pin if you need to adjust.`);
      reverseGeocode.current(nextLatNum, nextLngNum);
    } catch {
      setError("Search failed. Please check your connection and try again.");
    } finally {
      setSearching(false);
    }
  }

  function handleSearchKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (!searching) {
        handleSearch();
      }
    }
  }

  const hasLocation = parseCoordPair(lat, lng) !== null;

  return (
    <div className="location-picker">
      <div className="location-picker-controls">
        <div className="location-picker-search">
          <IconSearch size={15} />
          <input
            type="text"
            className="location-picker-search-input"
            placeholder="Search area, street, or landmark in India…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            aria-label="Search location in India"
          />
          <button
            type="button"
            className="btn btn--soft btn--sm"
            onClick={handleSearch}
            disabled={searching}
          >
            {searching ? "Searching…" : "Search"}
          </button>
        </div>

        <button
          type="button"
          className="btn btn--soft btn--sm"
          onClick={handleUseGps}
          disabled={locating}
        >
          <IconNavigation size={13} />
          {locating ? "Finding you…" : "Use GPS"}
        </button>
      </div>

      <div
        ref={containerRef}
        className="location-picker-map"
        role="application"
        aria-label="Map location picker"
      />

      <div className="location-picker-footer">
        <span className={`location-picker-coords ${hasLocation ? "is-set" : ""}`}>
          <IconMapPin size={13} />
          {hasLocation ? (
            <span className="mono">
              {Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}
            </span>
          ) : (
            <span>Click the map, search, or use GPS to pin a location</span>
          )}
        </span>
      </div>

      {error && (
        <div className="location-picker-msg is-error" role="alert">
          {error}
        </div>
      )}
      {!error && status && (hasLocation || locating) && (
        <div className="location-picker-msg is-info" role="status">
          {status}
        </div>
      )}
    </div>
  );
}
