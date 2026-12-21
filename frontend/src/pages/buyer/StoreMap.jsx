import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import MapView from '../../components/MapView';
import Icon from '../../components/Icon';
import styles from './StoreMap.module.css';

const km = (a, b) => {
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b[0] - a[0]);
    const dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
};

export default function StoreMap() {
    const navigate = useNavigate();
    const [pins, setPins] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [userPos, setUserPos] = useState(null);
    const [locating, setLocating] = useState(false);
    const [geoMessage, setGeoMessage] = useState('');

    useEffect(() => {
        let alive = true;
        axiosInstance.get('/api/public/store-map')
            .then((res) => { if (alive) setPins(res.data || []); })
            .catch(() => { if (alive) setError('The map could not be loaded. Please try again.'); })
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, []);

    const locate = () => {
        if (!navigator.geolocation) {
            setGeoMessage('Your browser cannot share your location.');
            return;
        }
        setLocating(true);
        setGeoMessage('');
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setUserPos([pos.coords.latitude, pos.coords.longitude]);
                setLocating(false);
            },
            () => {
                setLocating(false);
                setGeoMessage('We could not get your location. Allow location access and try again.');
            },
            { timeout: 10000 },
        );
    };

    const list = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = pins.filter((p) => !q || [p.storeName, p.locationName, p.suburb, p.city]
            .some((v) => (v || '').toLowerCase().includes(q)));
        const withDistance = filtered.map((p) => ({
            ...p,
            distance: userPos ? km(userPos, [p.latitude, p.longitude]) : null,
        }));
        if (userPos) withDistance.sort((a, b) => a.distance - b.distance);
        return withDistance;
    }, [pins, query, userPos]);

    return (
        <div className={styles.page}>
            <div className={styles.head}>
                <div>
                    <h1 className={styles.title}>Store map</h1>
                    <p className={styles.sub}>
                        Find stores you can collect from. Open a pin for the store page and directions.
                    </p>
                </div>
                <button type="button" className={styles.locateBtn} onClick={locate} disabled={locating}>
                    <Icon name="pin" size={16} /> {locating ? 'Locating...' : 'Stores near me'}
                </button>
            </div>
            {geoMessage && <p className={styles.notice}>{geoMessage}</p>}

            <div className={styles.layout}>
                <div className={styles.mapCol}>
                    <MapView
                        pins={list}
                        selectedId={selectedId}
                        onSelect={(p) => setSelectedId(p.locationId)}
                        userPos={userPos}
                        height={520}
                    />
                </div>

                <aside className={styles.listCol}>
                    <input
                        className={styles.search}
                        type="search"
                        placeholder="Search by store, suburb or city"
                        aria-label="Search stores on the map"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    {loading && <p className={styles.muted}>Loading stores...</p>}
                    {error && <p className={styles.error}>{error}</p>}
                    {!loading && !error && list.length === 0 && (
                        <p className={styles.muted}>
                            {pins.length === 0
                                ? 'No stores have shared a collection point yet.'
                                : 'No stores match that search.'}
                        </p>
                    )}
                    <ul className={styles.list}>
                        {list.map((p) => (
                            <li key={p.locationId}>
                                <button
                                    type="button"
                                    className={`${styles.item} ${selectedId === p.locationId ? styles.itemOn : ''}`}
                                    onClick={() => setSelectedId(p.locationId)}
                                >
                                    <span className={styles.itemName}>{p.storeName}</span>
                                    <span className={styles.itemSub}>
                                        {p.locationName} · {[p.suburb, p.city].filter(Boolean).join(', ')}
                                    </span>
                                    {p.distance != null && (
                                        <span className={styles.dist}>{p.distance.toFixed(1)} km away</span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className={styles.link}
                                    onClick={() => navigate(`/buyer/stores/${p.slug}`)}
                                >
                                    View store
                                </button>
                            </li>
                        ))}
                    </ul>
                </aside>
            </div>
        </div>
    );
}
