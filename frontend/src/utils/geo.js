// Small helpers for distances and directions. No network calls.

const toRad = (deg) => (deg * Math.PI) / 180;

// Straight-line distance in kilometres between two points (haversine).
export function distanceKm(lat1, lng1, lat2, lng2) {
    const raw = [lat1, lng1, lat2, lng2];
    if (raw.some((v) => v === null || v === undefined || v === '')) return null;
    const values = raw.map(Number);
    if (values.some((v) => Number.isNaN(v))) return null;
    const [a1, o1, a2, o2] = values;
    const dLat = toRad(a2 - a1);
    const dLng = toRad(o2 - o1);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatKm(km) {
    if (km === null || km === undefined) return '';
    return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

// A link that opens turn-by-turn directions to a point in Google Maps.
export function directionsUrl(lat, lng) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
