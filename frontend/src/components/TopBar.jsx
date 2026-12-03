import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import styles from './TopBar.module.css';

const BROWSE = '/buyer/browse';

export default function TopBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const timer = useRef(null);

    const onBrowse = pathname === BROWSE;
    const urlQuery = params.get('q') || '';
    const [text, setText] = useState(urlQuery);

    // Only people who can shop have a shop to search. Drivers and admins do not.
    const canShop = user?.role === 'BUYER' || user?.role === 'SELLER';

    // Keep the box in step with the address (back button, "Clear filters").
    useEffect(() => { setText(urlQuery); }, [urlQuery]);
    useEffect(() => () => clearTimeout(timer.current), []);

    const go = (value, replace) => {
        const q = value.trim();
        // On Browse keep the other settings (like the Buy Now tab); elsewhere start clean.
        const next = new URLSearchParams(onBrowse ? params : undefined);
        if (q) next.set('q', q); else next.delete('q');
        const qs = next.toString();
        navigate(qs ? `${BROWSE}?${qs}` : BROWSE, { replace });
    };

    const handleChange = e => {
        const value = e.target.value;
        setText(value);
        // Live results only on the Browse page. Other pages wait for Enter.
        if (onBrowse) {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go(value, true), 250);
        }
    };

    const handleSubmit = e => {
        e.preventDefault();
        clearTimeout(timer.current);
        go(text, onBrowse);
    };

    const initials = user?.fullName
        ?.split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    return (
        <header className={styles.topbar}>
            {canShop ? (
                <form className={styles.search} onSubmit={handleSubmit} role="search">
                    <span className={styles.searchIcon}>🔍</span>
                    <input
                        type="text"
                        aria-label="Search"
                        placeholder="Search for items or categories..."
                        className={styles.searchInput}
                        value={text}
                        onChange={handleChange}
                    />
                </form>
            ) : (
                <div style={{ flex: 1 }} />
            )}

            <div className={styles.right}>
                <div className={styles.location}>
                    <span>📍</span>
                    <span className={styles.locationText}>South Africa</span>
                    <span className={styles.chevron}>▾</span>
                </div>

                <button className={styles.notifBtn}>
                    🔔
                    <span className={styles.notifBadge}>3</span>
                </button>

                <div
                    className={styles.avatar}
                    onClick={() => {
                        logout();
                        navigate('/login');
                    }}
                    title="Sign out"
                >
                    {initials}
                </div>

                <div className={styles.userName}>
                    {user?.fullName?.split(' ')[0]} {user?.fullName?.split(' ')[1]?.[0]}.
                </div>
            </div>
        </header>
    );
}