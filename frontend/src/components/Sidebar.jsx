import { useState, useEffect, useLayoutEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import ModeSwitch, { isShopPath } from './ModeSwitch';
import styles from './Sidebar.module.css';

export const buyerLinks = [
    { to: '/buyer/dashboard', icon: '🏠', label: 'Home' },
    { to: '/buyer/browse', icon: '🔍', label: 'Browse' },
    { to: '/buyer/bids', icon: '⚡', label: 'My Bids' },
    { to: '/buyer/watchlist', icon: '❤️', label: 'Watchlist' },
    { to: '/buyer/orders', icon: '📦', label: 'Orders' },
    { to: '/buyer/messages', icon: '✉️', label: 'Messages', showBadge: true },
    { to: '/buyer/searches', icon: '🔖', label: 'Saved Searches' },
    { to: '/buyer/payments', icon: '💳', label: 'Payments' },
    { to: '/buyer/profile', icon: '👤', label: 'Profile' },
    { to: '/buyer/addresses', icon: '📍', label: 'Addresses' },
    { to: '/buyer/settings', icon: '⚙️', label: 'Settings' },
];

export const sellerLinks = [
    { to: '/seller/dashboard', icon: '🏠', label: 'Overview' },
    { to: '/seller/orders', icon: '📦', label: 'Orders' },
    { to: '/seller/products', icon: '🛍️', label: 'Products' },
    // Only shown to businesses. An individual seller has a single pickup location on their profile.
    { to: '/seller/branches', icon: '🏬', label: 'Branches', businessOnly: true },
    { to: '/seller/listings', icon: '🏷️', label: 'Auctions' },
    { to: '/seller/analytics', icon: '📊', label: 'Analytics' },
    { to: '/seller/messages', icon: '✉️', label: 'Messages', showBadge: true },
    { to: '/seller/payments', icon: '💳', label: 'Payments' },
    { to: '/seller/profile', icon: '👤', label: 'Profile' },
    { to: '/seller/settings', icon: '⚙️', label: 'Settings' },
];

export const driverLinks = [
    { to: '/driver/dashboard', icon: '🏠', label: 'Home' },
    { to: '/driver/jobs', icon: '🚚', label: 'Available Jobs' },
    { to: '/driver/deliveries', icon: '📦', label: 'My Deliveries' },
    { to: '/driver/earnings', icon: '💰', label: 'Earnings' },
    { to: '/driver/profile', icon: '👤', label: 'Profile' },
    { to: '/driver/settings', icon: '⚙️', label: 'Settings' },
];

// One place decides which menu a person sees. A seller who is shopping sees the shop menu.
// hasBranches: the seller runs a business, so the Branches page is shown.
export function menuFor(role, pathname, { hasBranches = false } = {}) {
    if (role === 'DRIVER') return driverLinks;
    if (role === 'SELLER') {
        if (isShopPath(pathname)) return buyerLinks;
        return sellerLinks.filter(link => !link.businessOnly || hasBranches);
    }
    return buyerLinks;
}

export default function Sidebar({ role }) {
    const [unread, setUnread] = useState(0);
    const [hasBranches, setHasBranches] = useState(false);
    const { pathname } = useLocation();

    // Visitors and shoppers use the top navigation, so they never get this sidebar.
    const topNav = !role || role === 'BUYER' || (role === 'SELLER' && isShopPath(pathname));

    // Pages leave room for the sidebar unless this class is set. Setting it here, from the
    // sidebar itself, means the room is never reserved, not even while a page is loading.
    useLayoutEffect(() => {
        if (!topNav) return undefined;
        document.body.classList.add('has-shop-topbar');
        return () => document.body.classList.remove('has-shop-topbar');
    }, [topNav]);

    useEffect(() => {
        if (!role) return;
        axiosInstance.get('/api/messages/unread')
            .then(res => setUnread(res.data.count || 0))
            .catch(() => {});
    }, [role]);

    // Businesses get a Branches page. Individual sellers do not.
    useEffect(() => {
        if (role !== 'SELLER') return;
        axiosInstance.get('/api/seller-profiles/mine')
            .then(res => setHasBranches(res.data.some(p => p.sellerType !== 'INDIVIDUAL')))
            .catch(() => {});
    }, [role]);

    if (topNav) return null;

    const links = menuFor(role, pathname, { hasBranches });
    const business = role === 'SELLER' && !isShopPath(pathname);
    // The shop menu. The top bar hides this sidebar when it shows the top navigation instead.
    const shopping = role === 'BUYER' || (role === 'SELLER' && isShopPath(pathname));

    return (
        <aside
            className={`${styles.sidebar} ${business ? styles.business : ''}`}
            data-shop-sidebar={shopping ? 'true' : undefined}
        >
            <div className={styles.logo}>
                <div className={styles.logoIcon}>C</div>
                <div>
                    <div className={styles.logoText}>ConnSB</div>
                    <div className={styles.logoTagline}>Buy. Bid. Sell. Deliver.</div>
                </div>
            </div>

            {business && (
                <div className={styles.businessTag}>Business Management</div>
            )}

            <nav className={styles.nav}>
                {links.map(link => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        className={({ isActive }) =>
                            `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                        }
                    >
                        <span className={styles.navIcon}>{link.icon}</span>
                        <span className={styles.navLabel}>{link.label}</span>
                        {link.showBadge && unread > 0 && (
                            <span className={styles.navBadge}>{unread}</span>
                        )}
                    </NavLink>
                ))}
            </nav>

            <ModeSwitch role={role} />

            <div className={styles.bottom}>
                <div className={styles.localBadge}>
                    <p className={styles.localTitle}>Local people.<br/>Real opportunities.</p>
                    <p className={styles.localSub}>Support South African sellers and informal businesses.</p>
                    <button className={styles.learnMore}>Learn More →</button>
                </div>
            </div>
        </aside>
    );
}