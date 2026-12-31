import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiRequest } from "../lib/api";

export default function LiveMap({ donationId, token, isVolunteer = false }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const fitted = useRef(false);
  const [info, setInfo] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [gpsError, setGpsError] = useState("");

  // create the map once
  useEffect(() => {
    map.current = L.map(box.current).setView([23.49, 80.11], 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    fitted.current = false;
    return () => map.current.remove();
  }, []);

  // fetch locations every 5 seconds
  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const data = await apiRequest(`/pickups/${donationId}/track`, { token });
        if (active) { setInfo(data); setError(""); }
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    poll();
    const timer = setInterval(poll, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [donationId, token]);

  // draw markers
  useEffect(() => {
    if (!info) return;
    layer.current.clearLayers();
    const points = [];
    [[info.donor, "Donor", "orange"],
     [info.ngo, "NGO", "green"],
     [info.volunteer, "Volunteer", "blue"]].forEach(([p, label, color]) => {
      if (!p) return;
      points.push([p.lat, p.lng]);
      L.circleMarker([p.lat, p.lng], { radius: 9, color, fillOpacity: 0.8 })
        .bindTooltip(label, { permanent: true })
        .addTo(layer.current);
    });
    if (!fitted.current) {
      map.current.fitBounds(points, { padding: [30, 30], maxZoom: 15 });
      fitted.current = true;
    }
  }, [info]);

  // volunteer sends own location
  useEffect(() => {
    if (!sharing) return;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        if (Date.now() - last < 5000) return;
        last = Date.now();
        try {
          await apiRequest(`/pickups/${donationId}/location`, {
            method: "POST",
            token,
            body: { latitude: coords.latitude, longitude: coords.longitude },
          });
          setGpsError("");
        } catch (err) {
          setGpsError(err.message);
        }
      },
      () => { setGpsError("Please allow location access"); setSharing(false); },
      { enableHighAccuracy: true }
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [sharing, donationId, token]);

  const target = info && (info.status === "assigned" ? info.donor : info.ngo);

    function useGps() {
    if (!navigator.geolocation) return setMessage("GPS not supported");
    setMessage("Finding you…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        change.current(coords.latitude.toFixed(6), coords.longitude.toFixed(6));
        const metres = Math.round(coords.accuracy);
        setMessage(
          metres > 100
            ? `Only accurate to about ${metres} m. Please drag the pin.`
            : `Accurate to about ${metres} m. Check the pin.`
        );
      },
      () => setMessage("Could not get location. Allow access or use the map."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  return (
    <div>
      <div ref={box} style={{ height: 250, isolation: "isolate" }} />
      {info?.volunteer && (
        <small>Last updated: {new Date(info.volunteer.at).toLocaleTimeString()}</small>
      )}
      {(error || gpsError) && <p>{gpsError || error}</p>}
      {isVolunteer && (
        <div className="card-actions">
          <button type="button" className="btn btn--soft" onClick={useGps}>Use GPS</button>
          <button type="button" className="btn btn--soft btn--sm"
                  onClick={() => setSharing(!sharing)}>
            {sharing ? "Stop sharing" : "Share my location"}
          </button>
          {target && (
            <a className="btn btn--primary btn--sm" target="_blank" rel="noreferrer"
               href={`https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lng}`}>
              Navigate to {info.status === "assigned" ? "donor" : "NGO"}
            </a>
          )}
        </div>
      )}
    </div>
  );
}