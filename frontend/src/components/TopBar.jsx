import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axiosInstance from '../api/axiosInstance';
import { isShopPath } from './ModeSwitch';
import styles from './TopBar.module.css';
import guest from './GuestBar.module.css';

const BROWSE = '/';

// The few places a shopper goes every day. Everything else lives in the account menu.
const SHOP_LINKS = [
    { to: BROWSE, icon: '🏠', label: 'Home' },
    { to: '/buyer/stores', icon: '🔍', label: 'Stores' },
    { to: '/buyer/bids', icon: '⚡', label: 'My Bids' },
    { to: '/buyer/watchlist', icon: '❤️', label: 'Watchlist' },
    { to: '/buyer/orders', icon: '📦', label: 'Orders' },
];

export default function TopBar() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const timer = useRef(null);
    const menuRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [unread, setUnread] = useState(0);

    const role = user?.role;
    // Only people who can shop have a shop to search. Drivers and admins do not.
    // Visitors (no account yet) can browse too.
    const canShop = !user || role === 'BUYER' || role === 'SELLER';
    // A seller in business mode keeps the sidebar. A buyer, or a seller who is shopping, gets the top navigation.
    const shopping = !user || role === 'BUYER' || (role === 'SELLER' && isShopPath(pathname));
    // Visitors only see the places that need no account.
    const links = user ? SHOP_LINKS : SHOP_LINKS.filter(l => l.to === BROWSE || l.to === '/buyer/stores');

    const onBrowse = pathname === BROWSE;
    const urlQuery = params.get('q') || '';
    const [text, setText] = useState(urlQuery);

    // While the top navigation is on screen, the page sidebar steps aside (see TopBar.module.css).
    useLayoutEffect(() => {
        if (!shopping) return undefined;
        document.body.classList.add('has-shop-topbar');
        return () => document.body.classList.remove('has-shop-topbar');
    }, [shopping]);

    // Keep the search box in step with the address (back button, "Clear filters").
    useEffect(() => { setText(urlQuery); }, [urlQuery]);
    useEffect(() => () => clearTimeout(timer.current), []);

    // Unread messages badge.
    useEffect(() => {
        if (!shopping || !user) return;
        axiosInstance.get('/api/messages/unread')
            .then(res => setUnread(res.data.count || 0))
            .catch(() => {});
    }, [shopping, user, pathname]);

    // Account menu: close on page change, outside click and Escape.
    useEffect(() => { setMenuOpen(false); }, [pathname]);
    useEffect(() => {
        if (!menuOpen) return undefined;
        const onDown = e => {
            if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
        };
        const onKey = e => { if (e.key === 'Escape') setMenuOpen(false); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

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

    let profilePath = null;
    if (shopping) profilePath = '/buyer/profile';
    else if (role === 'SELLER') profilePath = '/seller/profile';
    else if (role === 'DRIVER') profilePath = '/driver/profile';

    const signOut = () => {
        logout();
        navigate('/');
    };

    return (
        <header className={`${styles.topbar} ${shopping ? styles.shopbar : ''}`}>
            {shopping && (
                <>
                    <Link to={BROWSE} className={styles.brand} aria-label="ConnSB home">
                        <span className={styles.brandIcon}>C</span>
                        <span className={styles.brandText}>ConnSB</span>
                    </Link>

                    <nav className={styles.nav} aria-label="Main">
                        {links.map(link => (
                            <NavLink
                                key={link.to}
                                to={link.to}
                                end={link.to === '/'}
                                className={({ isActive }) =>
                                    `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                                }
                            >
                                <span className={styles.navIcon}>{link.icon}</span>
                                <span className={styles.navLabel}>{link.label}</span>
                            </NavLink>
                        ))}
                    </nav>
                </>
            )}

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
                {shopping && user && (
                    <>
                        <Link
                            to="/buyer/messages"
                            className={styles.iconBtn}
                            title="Messages"
                            aria-label="Messages"
                        >
                            ✉️
                            {unread > 0 && (
                                <span className={styles.badge}>{unread > 9 ? '9+' : unread}</span>
                            )}
                        </Link>

                        {role === 'SELLER' ? (
                            <Link to="/seller/dashboard" className={styles.sellBtn}>🏪 Business</Link>
                        ) : (
                            <Link to="/buyer/start-selling" className={styles.sellBtn}>Sell</Link>
                        )}
                    </>
                )}

                {!user && (
                    <div className={guest.wrap}>
                        <Link to="/login" className={guest.signIn}>Sign in</Link>
                        <Link to="/register" className={guest.signUp}>Sign up</Link>
                    </div>
                )}

                {user && <div className={styles.account} ref={menuRef}>
                    <button
                        type="button"
                        className={styles.avatar}
                        onClick={() => setMenuOpen(open => !open)}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        title="Account"
                    >
                        {initials}
                    </button>

                    {menuOpen && (
                        <div className={styles.menu} role="menu">
                            <div className={styles.menuHead}>
                                <div className={styles.menuName}>{user?.fullName}</div>
                                {user?.email && <div className={styles.menuEmail}>{user.email}</div>}
                            </div>
                            {profilePath && (
                                <Link role="menuitem" to={profilePath} className={styles.menuItem}>
                                    👤 Profile
                                </Link>
                            )}
                            {shopping && (
                                <Link role="menuitem" to="/buyer/dashboard" className={styles.menuItem}>
                                    📊 My activity
                                </Link>
                            )}
                            {shopping && (
                                <Link role="menuitem" to="/buyer/addresses" className={styles.menuItem}>
                                    📍 Addresses
                                </Link>
                            )}
                            <button
                                type="button"
                                role="menuitem"
                                className={`${styles.menuItem} ${styles.menuDanger}`}
                                onClick={signOut}
                            >
                                ↩ Sign out
                            </button>
                        </div>
                    )}
                </div>}
            </div>
        </header>
    );
}