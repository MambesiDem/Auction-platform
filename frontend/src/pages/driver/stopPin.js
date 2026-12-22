import { directionsUrl } from '../../utils/geo';

const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));

const PICKUP = '#00A846';
const DROPOFF = '#1A2B4A';

// Builds a map pin for a stop. `precise` stops come from the full address; the rest are rounded to about 1 km.
export function stopPin(id, kind, title, lat, lng, extra) {
    const colour = kind === 'pickup' ? PICKUP : DROPOFF;
    return {
        locationId: id,
        latitude: Number(lat),
        longitude: Number(lng),
        color: colour,
        html: `<div style="min-width:160px;font-family:inherit">
            <strong>${esc(kind === 'pickup' ? 'Pickup' : 'Drop-off')}</strong><br/>
            <span>${esc(title)}</span>
            ${extra ? `<br/><span style="color:#6B7280">${esc(extra)}</span>` : ''}
            <div style="margin-top:8px"><a href="${directionsUrl(lat, lng)}" target="_blank" rel="noopener noreferrer">Directions</a></div></div>`,
    };
}
