import { useState, useEffect, useLayoutEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import ModeSwitch, { isShopPath } from './ModeSwitch';
import styles from './Sidebar.module.css';

import Icon from './Icon';
export const buyerLinks = [
    { to: '/', icon: 'home', label: 'Home' },
    { to: '/buyer/dashboard', icon: 'chart', label: 'My activity' },
    { to: '/buyer/bids', icon: 'bolt', label: 'My Bids' },
    { to: '/buyer/watchlist', icon: 'heart', label: 'Watchlist' },
    { to: '/buyer/orders', icon: 'package', label: 'Orders' },
    { to: '/buyer/messages', icon: 'mail', label: 'Messages', showBadge: true },
    { to: '/buyer/searches', icon: 'bookmark', label: 'Saved Searches' },
    { to: '/buyer/payments', icon: 'card', label: 'Payments' },
    { to: '/buyer/profile', icon: 'user', label: 'Profile' },
    { to: '/buyer/addresses', icon: 'pin', label: 'Addresses' },
    { to: '/buyer/settings', icon: 'settings', label: 'Settings' },
];

// Only pages that exist are listed. Messages, Payments and Settings return when they are built.
export const sellerLinks = [
    { to: '/seller/dashboard', icon: 'home', label: 'Overview' },
    { to: '/seller/orders', icon: 'package', label: 'Orders' },
    { to: '/seller/sales', icon: 'coin', label: 'Sales' },
    // Individuals see "My Items". Businesses see "Products & Listings".
    { to: '/seller/items', icon: 'bag', label: 'My Items', businessLabel: 'Products & Listings' },
    // Businesses see the whole stock picture. Individuals reach it from My Items.
    { to: '/seller/inventory', icon: 'tag', label: 'Inventory', businessOnly: true },
    // Only shown to businesses. An individual seller has a single pickup location on their profile.
    { to: '/seller/branches', icon: 'store', label: 'Branches', businessOnly: true },
    // Individuals see "Earnings". Businesses see "Finances".
    { to: '/seller/finances', icon: 'card', label: 'Earnings', businessLabel: 'Finances' },
    { to: '/seller/analytics', icon: 'chart', label: 'Analytics' },
    { to: '/seller/profile', icon: 'user', label: 'Store profile' },
];

export const driverLinks = [
    { to: '/driver/dashboard', icon: 'home', label: 'Home' },
    { to: '/driver/jobs', icon: 'truck', label: 'Available Jobs' },
    { to: '/driver/deliveries', icon: 'package', label: 'My Deliveries' },
    { to: '/driver/earnings', icon: 'coin', label: 'Earnings' },
    { to: '/driver/profile', icon: 'user', label: 'Profile' },
    { to: '/driver/settings', icon: 'settings', label: 'Settings' },
];

// One place decides which menu a person sees. A seller who is shopping sees the shop menu.
// hasBranches: the seller runs a business, so the Branches page is shown.
export function menuFor(role, pathname, { hasBranches = false } = {}) {
    if (role === 'DRIVER') return driverLinks;
    if (role === 'SELLER') {
        if (isShopPath(pathname)) return buyerLinks;
        return sellerLinks
            .filter(link => !link.businessOnly || hasBranches)
            .map(link => (hasBranches && link.businessLabel ? { ...link, label: link.businessLabel } : link));
    }
    return buyerLinks;
}

export default function Sidebar({ role }) {
    const [unread, setUnread] = useState(0);
    const [hasBranches, setHasBranches] = useState(
        () => sessionStorage.getItem('hasBranches') === 'true'
    );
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

    // The stores this person belongs to, and the one they are working in.
    const [stores, setStores] = useState([]);
    const [activeId, setActiveId] = useState(null);

    // Businesses get a Branches page. Individual sellers do not. This follows the active store.
    useEffect(() => {
        if (role !== 'SELLER') return;
        Promise.all([
            axiosInstance.get('/api/seller-profiles/mine'),
            axiosInstance.get('/api/seller-profiles/active'),
        ])
            .then(([mine, active]) => {
                const current = mine.data.find(p => p.id === active.data.profileId) || mine.data[0];
                const business = !!current && current.sellerType !== 'INDIVIDUAL';
                sessionStorage.setItem('hasBranches', String(business));
                setHasBranches(business);
                setStores(mine.data);
                setActiveId(current ? current.id : null);
            })
            .catch(() => {});
    }, [role]);

    const switchStore = async (id) => {
        try {
            await axiosInstance.put('/api/seller-profiles/active', { profileId: id });
            // Every page reads the active store, so a fresh load is the simplest way to be sure.
            window.location.assign('/seller/dashboard');
        } catch (err) {
            // Stay where we are. The select shows the store that is still active.
        }
    };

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

            {business && stores.length > 1 && (
                <div className={styles.storeSwitch}>
                    <label className={styles.storeLabel} htmlFor="active-store">Working in</label>
                    <select
                        id="active-store"
                        className={styles.storeSelect}
                        value={activeId || ''}
                        onChange={e => switchStore(e.target.value)}
                    >
                        {stores.map(store => (
                            <option key={store.id} value={store.id}>{store.displayName}</option>
                        ))}
                    </select>
                </div>
            )}

            <nav className={styles.nav}>
                {links.map(link => (
                    <NavLink
                        key={link.to}
                        to={link.to}
                        end={link.to === '/'}
                        className={({ isActive }) =>
                            `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
                        }
                    >
                        <span className={styles.navIcon}><Icon name={link.icon} size={18} /></span>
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