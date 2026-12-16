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
    // Counter sales are for businesses. Individual sellers sell online.
    { to: '/seller/sales', icon: 'coin', label: 'Sales', businessOnly: true, roles: ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER', 'SALES'] },
    // Individuals see "My Items". Businesses see "Products & Listings".
    { to: '/seller/items', icon: 'bag', label: 'My Items', businessLabel: 'Products & Listings' },
    // Businesses see the whole stock picture. Individuals reach it from My Items.
    { to: '/seller/inventory', icon: 'tag', label: 'Inventory', businessOnly: true },
    // Stock that is kept but not for sale yet.
    { to: '/seller/storage', icon: 'package', label: 'Storage', businessOnly: true, roles: ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER'] },
    // Only shown to businesses. An individual seller has a single pickup location on their profile.
    { to: '/seller/branches', icon: 'store', label: 'Branches', businessOnly: true, roles: ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER'] },
    // Individuals see "Earnings". Businesses see "Finances".
    { to: '/seller/finances', icon: 'card', label: 'Earnings', businessLabel: 'Finances', roles: ['OWNER', 'ADMINISTRATOR'] },
    { to: '/seller/analytics', icon: 'chart', label: 'Analytics' },
    // Only the owner manages who works for the store.
    { to: '/seller/team', icon: 'user-plus', label: 'Team', businessOnly: true, roles: ['OWNER'] },
    { to: '/seller/profile', icon: 'user', label: 'Store profile', roles: ['OWNER', 'ADMINISTRATOR'] },
];

// Plain names for the role shown under the store name.
const ROLE_NAMES = {
    ADMINISTRATOR: 'Administrator',
    STORE_MANAGER: 'Store manager',
    SALES: 'Sales',
    VIEWER: 'Viewer (view only)',
};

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
// storeRole: what the person is in the store they are working in. Pages their role cannot use are left out.
export function menuFor(role, pathname, { hasBranches = false, storeRole = 'OWNER' } = {}) {
    if (role === 'DRIVER') return driverLinks;
    if (role === 'SELLER') {
        if (isShopPath(pathname)) return buyerLinks;
        return sellerLinks
            .filter(link => !link.businessOnly || hasBranches)
            .filter(link => !link.roles || link.roles.includes(storeRole))
            .map(link => (hasBranches && link.businessLabel ? { ...link, label: link.businessLabel } : link));
    }
    return buyerLinks;
}

export default function Sidebar({ role }) {
    const [unread, setUnread] = useState(0);
    const [hasBranches, setHasBranches] = useState(
        () => sessionStorage.getItem('hasBranches') === 'true'
    );
    const [storeRole, setStoreRole] = useState(
        () => sessionStorage.getItem('storeRole') || 'OWNER'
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

    // Businesses get a Branches page. Individual sellers do not. Staff see only what their role allows.
    useEffect(() => {
        if (role !== 'SELLER') return;
        axiosInstance.get('/api/seller-profiles/mine')
            .then(res => {
                const business = res.data.some(p => p.sellerType !== 'INDIVIDUAL');
                sessionStorage.setItem('hasBranches', String(business));
                setHasBranches(business);
                const mineRole = (res.data[0] && res.data[0].memberRole) || 'OWNER';
                sessionStorage.setItem('storeRole', mineRole);
                setStoreRole(mineRole);
            })
            .catch(() => {});
    }, [role]);

    if (topNav) return null;

    const links = menuFor(role, pathname, { hasBranches, storeRole });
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

            {business && storeRole !== 'OWNER' && (
                <div className={styles.roleTag}>Your role here: {ROLE_NAMES[storeRole] || storeRole}</div>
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