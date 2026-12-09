import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import styles from './LocationBar.module.css';

const STORAGE_KEY = 'connsb.location';

const readShared = () => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {
        return null;
    }
};

const writeShared = (value) => {
    try {
        if (value) localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
        else localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
        // Private browsing can block storage. The location then lasts until the page closes.
    }
};

// Turns coordinates into a place name such as "Gqeberha, Eastern Cape".
// Uses a free lookup service that needs no account. If it fails, the bar still works.
async function placeName(latitude, longitude) {
    try {
        const url = 'https://api.bigdatacloud.net/data/reverse-geocode-client'
            + `?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`;
        const response = await fetch(url);
        if (!response.ok) return '';
        const data = await response.json();
        return [data.locality || data.city, data.principalSubdivision].filter(Boolean).join(', ');
    } catch (e) {
        return '';
    }
}

const PinIcon = () => (
    <svg className={styles.pin} width="16" height="16" viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true">
        <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
        <circle cx="12" cy="10" r="2.5" />
    </svg>
);

// "Where am I shopping?" The delivery address wins. Without one, the buyer can
// share their current location, or add an address.
export default function LocationBar() {
    const { user } = useAuth();
    const canHaveAddress = user?.role === 'BUYER' || user?.role === 'SELLER';
    const [address, setAddress] = useState(null);
    const [loaded, setLoaded] = useState(!canHaveAddress);
    const [shared, setShared] = useState(readShared);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!canHaveAddress) {
            setAddress(null);
            setLoaded(true);
            return;
        }
        axiosInstance.get('/api/addresses')
            .then(res => {
                const list = res.data || [];
                setAddress(list.find(item => item.isDefault) || list[0] || null);
            })
            .catch(() => setAddress(null))
            .finally(() => setLoaded(true));
    }, [canHaveAddress]);

    const share = useCallback(() => {
        if (!navigator.geolocation) {
            setMessage('Your browser cannot share a location.');
            return;
        }
        setBusy(true);
        setMessage('');
        navigator.geolocation.getCurrentPosition(
            async position => {
                const latitude = Number(position.coords.latitude.toFixed(4));
                const longitude = Number(position.coords.longitude.toFixed(4));
                const name = await placeName(latitude, longitude);
                const value = { latitude, longitude, name };
                writeShared(value);
                setShared(value);
                setBusy(false);
            },
            error => {
                setBusy(false);
                setMessage(error.code === 1
                    ? 'Location access is blocked. Allow it in your browser settings, or add an address.'
                    : 'We could not find your location. Please try again.');
            },
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
        );
    }, []);

    const clear = () => {
        writeShared(null);
        setShared(null);
    };

    if (!loaded) return <div className={styles.bar} aria-hidden="true" />;

    const addressText = address
        ? [address.address?.suburb, address.address?.city].filter(Boolean).join(', ')
        : '';

    return (
        <div className={styles.bar}>
            <PinIcon />
            {address ? (
                <>
                    <span className={styles.text}>
                        Delivering to <strong>{addressText || address.label || 'your address'}</strong>
                    </span>
                    <Link to="/buyer/addresses" className={styles.action}>Change</Link>
                </>
            ) : shared ? (
                <>
                    <span className={styles.text}>
                        Your location: <strong>{shared.name || 'Shared from this device'}</strong>
                    </span>
                    <button type="button" className={styles.action} onClick={clear}>Clear</button>
                    {canHaveAddress && (
                        <Link to="/buyer/addresses" className={styles.action}>Add delivery address</Link>
                    )}
                </>
            ) : (
                <>
                    <span className={styles.text}>See what is close to you</span>
                    <button type="button" className={styles.action} onClick={share} disabled={busy}>
                        {busy ? 'Finding you...' : 'Use my current location'}
                    </button>
                    {canHaveAddress && (
                        <Link to="/buyer/addresses" className={styles.action}>Add an address</Link>
                    )}
                </>
            )}
            {message && <span className={styles.message} role="status">{message}</span>}
        </div>
    );
}
