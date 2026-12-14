import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
export function validLocation(p) {
  return (
    Number.isFinite(p?.latitude) &&
    Number.isFinite(p?.longitude) &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
}
export function useOwnLocation(enabled) {
  const [point, setPoint] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setPoint(null);
    setError("");
    if (!enabled) return;
    if (!navigator.geolocation) {
      setError("GPS unavailable");
      return;
    }
    let alive = true;
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (alive) {
          setPoint({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            updatedAt: new Date().toISOString(),
          });
          setError("");
        }
      },
      () => {
        if (alive) {
          setPoint(null);
          setError("Allow GPS access to see your own location.");
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => {
      alive = false;
      navigator.geolocation.clearWatch(id);
    };
  }, [enabled]);
  return { point: enabled ? point : null, error };
}
const icon = (color, letter) =>
  L.divIcon({
    className: "",
    html: `<span style="display:grid;place-items:center;width:30px;height:30px;border:3px solid white;border-radius:50%;background:${color};color:white;font-weight:bold;box-shadow:0 2px 6px #0005">${letter}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
const blue = icon("#2563eb", "A"),
  green = icon("#27834d", "B");
function Fit({ a, b }) {
  const map = useMap();
  useEffect(() => {
    const points = [a, b]
      .filter(validLocation)
      .map((p) => [p.latitude, p.longitude]);
    if (points.length) {
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    }
  }, [map, a?.latitude, a?.longitude, b?.latitude, b?.longitude]);
  return null;
}
export default function DeliveryTrackingMap({
  location,
  buyerLocation,
  buyerLabel = "Buyer location",
  agentLabel = "Delivery agent",
}) {
  const a = validLocation(location) ? location : null,
    b = validLocation(buyerLocation) ? buyerLocation : null;
  if (!a && !b)
    return <p className="text-sm text-[#718073]">Waiting for GPS locations.</p>;
  const center = a || b;
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl border border-[#DCE5D7] relative z-0">
        <MapContainer
          center={[center.latitude, center.longitude]}
          zoom={16}
          scrollWheelZoom={false}
          style={{ height: "clamp(260px, 45vh, 380px)", width: "100%" }}
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Fit a={a} b={b} />
          {[
            [a, blue, agentLabel, "#2563eb"],
            [b, green, buyerLabel, "#27834d"],
          ].map(
            ([point, marker, label, color], i) =>
              point && (
                <Marker
                  key={i}
                  position={[point.latitude, point.longitude]}
                  icon={marker}
                >
                  <Popup>{label}</Popup>
                </Marker>
              ),
          )}
          {[a, b].map(
            (point, i) =>
              point &&
              Number.isFinite(point.accuracy) &&
              point.accuracy > 0 && (
                <Circle
                  key={i}
                  center={[point.latitude, point.longitude]}
                  radius={point.accuracy}
                  pathOptions={{
                    color: i ? "#27834d" : "#2563eb",
                    fillOpacity: 0.08,
                  }}
                />
              ),
          )}
        </MapContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-xs">
        <span className="text-blue-700">
          ● {agentLabel}
          {!a ? " — unavailable" : ""}
        </span>
        <span className="text-green-800">
          ● {buyerLabel}
          {!b ? " — unavailable" : ""}
        </span>
      </div>
    </div>
  );
}
