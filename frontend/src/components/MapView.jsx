import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// South Africa, used when there is nothing to centre on yet.
const SA_CENTER = [-29.0, 24.5];
const SA_ZOOM = 5;

const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

const pinIcon = (active, color) => L.divIcon({
    className: '',
    html: `<span style="display:block;width:22px;height:22px;border-radius:50% 50% 50% 0;
        transform:rotate(-45deg);background:${color || (active ? '#00C853' : '#1A2B4A')};
        border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4)"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 22],
    popupAnchor: [0, -22],
});

const popupHtml = (pin) => {
    const place = [pin.suburb, pin.city].filter(Boolean).join(', ');
    const directions =
        `https://www.google.com/maps/dir/?api=1&destination=${pin.latitude},${pin.longitude}`;
    return `<div style="min-width:170px;font-family:inherit">
        <strong>${esc(pin.storeName)}</strong>
        ${pin.verified ? '<span style="color:#00A846"> · Verified</span>' : ''}<br/>
        <span>${esc(pin.locationName)}</span><br/>
        <span style="color:#6B7280">${esc(place)}</span>
        ${pin.openingHours ? `<br/><span style="color:#6B7280">${esc(pin.openingHours)}</span>` : ''}
        <div style="margin-top:8px;display:flex;gap:12px">
            <a href="/buyer/stores/${encodeURIComponent(pin.slug)}">Open store</a>
            <a href="${directions}" target="_blank" rel="noopener noreferrer">Directions</a>
        </div></div>`;
};

/**
 * A map built on Leaflet and OpenStreetMap (no account or key needed).
 *
 * pins        pins to show: { locationId, latitude, longitude, ... }. Store pins also carry slug, storeName, locationName.
 *              A pin may carry `html` (already escaped) to replace the store popup, and `color` for the marker.
 * selectedId  the pin to highlight and fly to
 * onSelect    called with a pin when its marker is clicked
 * userPos     [lat, lng] shown as a blue dot (labelled with userLabel; fitUser keeps it in view)
 * pickMode    when true a click on the map calls onPick(lat, lng) and shows a single marker at `picked`
 */
export default function MapView({
    pins = [], selectedId = null, onSelect, userPos = null,
    pickMode = false, picked = null, onPick, height = 420,
    userLabel = 'You are here', fitUser = false,
}) {
    const elRef = useRef(null);
    const mapRef = useRef(null);
    const layerRef = useRef(null);
    const markersRef = useRef({});
    const fittedRef = useRef(false);
    const fittedUserRef = useRef(false);
    const onPickRef = useRef(onPick);
    const onSelectRef = useRef(onSelect);
    onPickRef.current = onPick;
    onSelectRef.current = onSelect;

    useEffect(() => {
        const map = L.map(elRef.current, { scrollWheelZoom: false }).setView(SA_CENTER, SA_ZOOM);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);
        layerRef.current = L.layerGroup().addTo(map);
        map.on('click', (e) => {
            if (onPickRef.current) onPickRef.current(e.latlng.lat, e.latlng.lng);
        });
        mapRef.current = map;
        // The container may still be settling its size when the map is created.
        const t = setTimeout(() => map.invalidateSize(), 150);
        return () => { clearTimeout(t); map.remove(); mapRef.current = null; };
    }, []);

    useEffect(() => {
        const map = mapRef.current;
        const layer = layerRef.current;
        if (!map || !layer) return;
        layer.clearLayers();
        markersRef.current = {};
        const points = [];

        if (pickMode) {
            if (picked) {
                L.marker(picked, { icon: pinIcon(true) }).addTo(layer);
                points.push(picked);
            }
        } else {
            pins.forEach((pin) => {
                const m = L.marker([pin.latitude, pin.longitude], { icon: pinIcon(false, pin.color) })
                    .bindPopup(pin.html || popupHtml(pin))
                    .addTo(layer);
                m.on('click', () => onSelectRef.current && onSelectRef.current(pin));
                markersRef.current[pin.locationId] = m;
                points.push([pin.latitude, pin.longitude]);
            });
        }
        if (userPos) {
            L.circleMarker(userPos, {
                radius: 8, color: '#fff', weight: 3, fillColor: '#2563EB', fillOpacity: 1,
            }).bindTooltip(userLabel).addTo(layer);
            if (fitUser) points.push(userPos);
        }

        const needsFit = !fittedRef.current || (fitUser && userPos && !fittedUserRef.current);
        if (needsFit && points.length > 0) {
            fittedRef.current = true;
            if (userPos) fittedUserRef.current = true;
            if (points.length === 1) map.setView(points[0], 15);
            else map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
        }
    }, [pins, picked, pickMode, userPos, userLabel, fitUser]);

    useEffect(() => {
        const map = mapRef.current;
        const marker = selectedId && markersRef.current[selectedId];
        if (!map || !marker) return;
        map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: 0.6 });
        marker.openPopup();
    }, [selectedId]);

    // Move to the user once their position is known and nothing else is pinned.
    useEffect(() => {
        const map = mapRef.current;
        if (map && userPos && pins.length === 0 && !pickMode) map.setView(userPos, 12);
    }, [userPos, pins.length, pickMode]);

    return (
        <div
            ref={elRef}
            role="application"
            aria-label={pickMode ? 'Map: click to place the pin' : 'Map'}
            style={{ height, width: '100%', borderRadius: 12, overflow: 'hidden', zIndex: 0 }}
        />
    );
}
