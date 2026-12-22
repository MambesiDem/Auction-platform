import { useCallback, useState } from 'react';

// The driver's position, asked for only when they tap a button. It is kept in memory only: not sent to ConnSB, not saved.
export default function useMyPosition() {
    const [pos, setPos] = useState(null);
    const [state, setState] = useState('idle'); // idle | asking | ready | denied | unavailable

    const ask = useCallback(() => {
        if (!navigator.geolocation) {
            setState('unavailable');
            return;
        }
        setState('asking');
        navigator.geolocation.getCurrentPosition(
            (p) => {
                setPos([p.coords.latitude, p.coords.longitude]);
                setState('ready');
            },
            (err) => setState(err.code === 1 ? 'denied' : 'unavailable'),
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
        );
    }, []);

    return { pos, state, ask };
}
