import { lazy, Suspense, useMemo, useState } from 'react';
import { directionsUrl, distanceKm, formatKm } from '../../utils/geo';
import { jobTitle } from './driverParts';
import useMyPosition from './useMyPosition';
import { stopPin } from './stopPin';
import styles from './DriverUi.module.css';
import card from './DeliveryCard.module.css';

const StopMap = lazy(() => import('./StopMap'));

// Where the driver goes next for every active delivery: the pickup until the parcel is collected, then the drop-off.
export function nextStopOf(delivery) {
    if (delivery.status === 'ACCEPTED') {
        const a = delivery.pickupAddress;
        return a && a.latitude != null ? { kind: 'pickup', lat: a.latitude, lng: a.longitude, label: delivery.pickupLocationName || delivery.pickupArea } : null;
    }
    if (delivery.status === 'PICKED_UP' || delivery.status === 'IN_TRANSIT') {
        const a = delivery.dropoffAddress;
        return a && a.latitude != null ? { kind: 'dropoff', lat: a.latitude, lng: a.longitude, label: delivery.dropoffRecipientName || delivery.dropoffArea } : null;
    }
    return null;
}

export default function NextStops({ deliveries }) {
    const { pos, state, ask } = useMyPosition();
    const [selected, setSelected] = useState(null);

    const stops = useMemo(() => deliveries
        .map(d => ({ d, stop: nextStopOf(d) }))
        .filter(x => x.stop)
        .map(x => ({
            ...x,
            km: pos ? distanceKm(pos[0], pos[1], x.stop.lat, x.stop.lng) : null,
        }))
        .sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)), [deliveries, pos]);

    if (stops.length === 0) return null;

    const pins = stops.map(({ d, stop }) =>
        stopPin(d.id, stop.kind, jobTitle(d), stop.lat, stop.lng, stop.label));

    return (
        <section className={styles.section}>
            <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>Your next stops</span>
                <button type="button" className={styles.ghostBtn} onClick={ask} disabled={state === 'asking'}>
                    {state === 'asking' ? 'Finding you...' : pos ? 'Update my location' : 'Show where I am'}
                </button>
            </div>

            <Suspense fallback={<div className={styles.loading}>Loading map...</div>}>
                <StopMap
                    pins={pins}
                    userPos={pos}
                    selectedId={selected}
                    onSelect={(pin) => setSelected(pin.locationId)}
                />
            </Suspense>

            {state === 'denied' && <p className={card.hidden} style={{ marginTop: 8 }}>Location is blocked in your browser, so your position is not shown. The stops and directions still work.</p>}
            {state === 'unavailable' && <p className={card.hidden} style={{ marginTop: 8 }}>Could not find your position. The stops and directions still work.</p>}

            <div style={{ marginTop: 12 }}>
                {stops.map(({ d, stop, km }, i) => (
                    <div key={d.id} className={card.row}>
                        <span className={card.rowLabel}>
                            {i === 0 && stops.length > 1 && pos ? 'Closest: ' : ''}
                            {stop.kind === 'pickup' ? 'Pickup' : 'Drop-off'} · {jobTitle(d)}
                            {stop.label ? ` · ${stop.label}` : ''}
                        </span>
                        <span className={card.rowValue}>
                            {km != null && <>{formatKm(km)} away · </>}
                            <a href={directionsUrl(stop.lat, stop.lng)} target="_blank" rel="noopener noreferrer">Directions</a>
                        </span>
                    </div>
                ))}
            </div>
            <p className={card.hidden} style={{ marginTop: 8 }}>
                Your position stays in your browser. ConnSB does not save it.
            </p>
        </section>
    );
}
