import { useCallback, useEffect, useRef, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';

const SEND_EVERY_MS = 10000;

/**
 * Lets a driver share their live position for their active deliveries.
 * Nothing is shared until the driver turns it on, and it stops when they turn it off, leave the page or finish.
 * Browsers only give a position while the page is open, so the driver must keep this page open.
 */
export default function useShareLocation(deliveryIds) {
    const [sharing, setSharing] = useState(false);
    const [state, setState] = useState('off'); // off | starting | live | denied | unavailable | error
    const [lastSent, setLastSent] = useState(null);
    const latest = useRef(null);
    const idsRef = useRef(deliveryIds);
    idsRef.current = deliveryIds;
    const key = deliveryIds.join(',');

    const stop = useCallback(() => {
        setSharing(false);
        setState('off');
    }, []);

    const start = useCallback(() => {
        if (!navigator.geolocation) {
            setState('unavailable');
            return;
        }
        setState('starting');
        setSharing(true);
    }, []);

    useEffect(() => {
        if (!sharing) return undefined;

        const watchId = navigator.geolocation.watchPosition(
            (p) => {
                latest.current = { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy };
            },
            (err) => {
                setSharing(false);
                setState(err.code === 1 ? 'denied' : 'unavailable');
            },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
        );

        const send = async () => {
            const position = latest.current;
            const ids = idsRef.current;
            if (!position || ids.length === 0) return;
            try {
                await Promise.all(ids.map(id => axiosInstance.post(`/api/deliveries/${id}/location`, position)));
                setLastSent(new Date());
                setState('live');
            } catch {
                setState('error');
            }
        };
        send();
        const timer = setInterval(send, SEND_EVERY_MS);
        const first = setTimeout(send, 2500); // the first position often arrives just after start

        return () => {
            navigator.geolocation.clearWatch(watchId);
            clearInterval(timer);
            clearTimeout(first);
            latest.current = null;
        };
    }, [sharing]);

    // When the last active delivery finishes there is nothing left to share.
    useEffect(() => {
        if (sharing && key === '') stop();
    }, [sharing, key, stop]);

    return { sharing, state, lastSent, start, stop };
}
