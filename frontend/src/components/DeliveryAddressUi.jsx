import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import { formatAddress } from './AddressFields';
import styles from './DeliveryAddressUi.module.css';

export function saveDropoff(orderId, userAddressId) {
    return axiosInstance.put(`/api/orders/${orderId}/dropoff-address`, { userAddressId });
}

export function savePickup(orderId, locationId) {
    return axiosInstance.put(`/api/orders/${orderId}/pickup-location`, { locationId });
}

// The buyer's saved addresses. The default one is chosen first.
export function useSavedAddresses() {
    const [addresses, setAddresses] = useState([]);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        let alive = true;
        axiosInstance.get('/api/addresses')
            .then(response => { if (alive) setAddresses(response.data || []); })
            .catch(() => { if (alive) setAddresses([]); })
            .finally(() => { if (alive) setLoaded(true); });
        return () => { alive = false; };
    }, []);

    return { addresses, loaded };
}

// The seller's store locations that allow collection.
export function useCollectionLocations(enabled = true) {
    const [locations, setLocations] = useState([]);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        if (!enabled) return undefined;
        let alive = true;

        (async () => {
            try {
                const mine = await axiosInstance.get('/api/seller-profiles/mine');
                const list = Array.isArray(mine.data) ? mine.data : (mine.data?.profiles || [mine.data]);
                const profile = list.find(Boolean);
                if (!profile?.id) return;

                const response = await axiosInstance.get(`/api/seller-profiles/${profile.id}/locations`);
                if (alive) {
                    setLocations((response.data || []).filter(item => item.collectionAvailable !== false));
                }
            } catch {
                if (alive) setLocations([]);
            } finally {
                if (alive) setLoaded(true);
            }
        })();

        return () => { alive = false; };
    }, [enabled]);

    return { locations, loaded };
}

export function AddressSelect({ addresses, loaded, value, onChange, disabled, id = 'dropoff-select' }) {
    useEffect(() => {
        if (loaded && !value && addresses.length > 0) {
            const preferred = addresses.find(item => item.isDefault) || addresses[0];
            onChange(preferred.id);
        }
    }, [loaded, value, addresses, onChange]);

    return (
        <div className={styles.wrap}>
            <label className={styles.label} htmlFor={id}>Deliver to</label>

            {loaded && addresses.length === 0 ? (
                <p className={styles.hint}>
                    You have no saved address yet. <Link to="/buyer/addresses">Add one</Link> so
                    the driver knows where to go.
                </p>
            ) : (
                <select
                    id={id}
                    className={styles.select}
                    value={value || ''}
                    onChange={event => onChange(event.target.value)}
                    disabled={disabled || !loaded}
                >
                    {addresses.map(item => (
                        <option key={item.id} value={item.id}>
                            {item.label} · {formatAddress(item.address)}
                        </option>
                    ))}
                </select>
            )}
        </div>
    );
}

export function LocationSelect({ locations, loaded, value, onChange, disabled }) {
    useEffect(() => {
        if (loaded && !value && locations.length > 0) {
            const preferred = locations.find(item => item.isDefault) || locations[0];
            onChange(preferred.id);
        }
    }, [loaded, value, locations, onChange]);

    if (loaded && locations.length === 0) {
        return (
            <p className={styles.hint}>
                No store location allows collection yet. Add one on your seller profile.
            </p>
        );
    }

    return (
        <div className={styles.wrap}>
            <label className={styles.label} htmlFor="pickup-select">Collect from</label>
            <select
                id="pickup-select"
                className={styles.select}
                value={value || ''}
                onChange={event => onChange(event.target.value)}
                disabled={disabled || !loaded}
            >
                {locations.map(item => (
                    <option key={item.id} value={item.id}>
                        {item.name} · {formatAddress(item.address)}
                    </option>
                ))}
            </select>
        </div>
    );
}

// Shown on a buyer's order while the address can still change.
export function OrderDropoff({ order, onSaved }) {
    const editable = order.status === 'AWAITING_PAYMENT' || order.status === 'PREPARATION';
    const { addresses, loaded } = useSavedAddresses();
    const [choice, setChoice] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });

    const save = useCallback(async () => {
        if (!choice || busy) return;
        setBusy(true);
        setMessage({ type: '', text: '' });

        try {
            await saveDropoff(order.orderId || order.id, choice);
            setMessage({ type: 'ok', text: 'Delivery address saved.' });
            if (onSaved) onSaved();
        } catch (err) {
            setMessage({
                type: 'error',
                text: err.response?.data?.message || 'Could not save the address.',
            });
        } finally {
            setBusy(false);
        }
    }, [choice, busy, order, onSaved]);

    if (!editable && !order.dropoffAddress) return null;

    if (!editable) {
        return (
            <p className={styles.current}>
                Delivery to: {formatAddress(order.dropoffAddress)}
            </p>
        );
    }

    return (
        <div>
            {order.dropoffAddress && (
                <p className={styles.current}>
                    Delivery to: {formatAddress(order.dropoffAddress)}
                </p>
            )}

            <AddressSelect
                id={`dropoff-${order.orderId || order.id}`}
                addresses={addresses}
                loaded={loaded}
                value={choice}
                onChange={setChoice}
                disabled={busy}
            />

            {addresses.length > 0 && (
                <div className={styles.row}>
                    <button
                        type="button"
                        className={styles.saveBtn}
                        onClick={save}
                        disabled={busy || !choice}
                    >
                        {busy ? 'Saving...' : order.dropoffAddress ? 'Change address' : 'Save address'}
                    </button>
                </div>
            )}

            {message.text && (
                <p className={message.type === 'ok' ? styles.ok : styles.error} role="status">
                    {message.text}
                </p>
            )}
        </div>
    );
}