import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import { distanceKm, formatKm } from '../utils/geo';
import { stopPin } from '../pages/driver/stopPin';

const StopMap = lazy(() => import('../pages/driver/StopMap'));

const POLL_MS = 10000;
const TRACKED = ['ACCEPTED', 'PICKED_UP', 'IN_TRANSIT'];

const WHY = {
    NOT_SHARING: 'The driver has not switched on live location yet. This map updates by itself when they do.',
    STALE: 'The driver’s location has not updated for a while. They may have lost signal.',
    NOT_ACTIVE: '',
};

/**
 * Shows where the driver is, on a map, while a delivery is active.
 *
 * deliveryId  the delivery to follow
 * status      the delivery's status; nothing is shown unless a driver has accepted and it is not finished
 * target      { kind: 'pickup' | 'dropoff', lat, lng, label } the place the driver is heading to
 */
export default function LiveTrack({ deliveryId, status, target }) {
    const [data, setData] = useState(null);
    const [failed, setFailed] = useState(false);
    const [open, setOpen] = useState(false);
    const active = TRACKED.includes(status);

    const load = useCallback(async () => {
        try {
            const res = await axiosInstance.get(`/api/deliveries/${deliveryId}/location`);
            setData(res.data);
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, [deliveryId]);

    // Only poll while the map is open and the page is visible.
    useEffect(() => {
        if (!active || !open) return undefined;
        load();
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') load();
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [active, open, load]);

    const lat = data?.available ? data.latitude : null;
    const lng = data?.available ? data.longitude : null;
    const driverPos = useMemo(() => (lat != null && lng != null ? [lat, lng] : null), [lat, lng]);
    const tKind = target?.kind;
    const tLat = target?.lat;
    const tLng = target?.lng;
    const tLabel = target?.label;
    const pins = useMemo(
        () => (tLat != null && tLng != null ? [stopPin(`${deliveryId}-target`, tKind, tLabel || '', tLat, tLng)] : []),
        [deliveryId, tKind, tLat, tLng, tLabel],
    );
    if (!active) return null;

    const km = driverPos && target && target.lat != null
        ? distanceKm(driverPos[0], driverPos[1], target.lat, target.lng)
        : null;

    return (
        <div style={{ margin: '12px 0', border: '0.5px solid var(--border)', borderRadius: 12, overflow: 'hidden', background: 'var(--white)' }}>
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-expanded={open}
                style={{ width: '100%', textAlign: 'left', padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer',
                         fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: 'var(--navy)', display: 'flex', justifyContent: 'space-between' }}
            >
                <span>Track the driver on the map</span>
                <span aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>

            {open && (
                <div style={{ padding: '0 16px 16px' }}>
                    {failed && <p style={{ fontSize: 12, color: '#B91C1C', margin: '0 0 8px' }}>Could not load the driver’s location. Trying again…</p>}

                    {data && !data.available && WHY[data.reason] && (
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 8px' }}>{WHY[data.reason]}</p>
                    )}

                    {driverPos && (
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 8px' }}>
                            Live location, updated {data.ageSeconds < 5 ? 'just now' : `${data.ageSeconds} seconds ago`}
                            {km != null && <> · about {formatKm(km)} in a straight line from the {target.kind === 'pickup' ? 'pickup' : 'drop-off'}</>}.
                        </p>
                    )}

                    <Suspense fallback={<p style={{ fontSize: 12 }}>Loading map...</p>}>
                        <StopMap pins={pins} userPos={driverPos} height={280} userLabel="Your driver" fitUser />
                    </Suspense>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', margin: '8px 0 0' }}>
                        The blue dot is the driver. It is shown only during this delivery.
                    </p>
                </div>
            )}
        </div>
    );
}
