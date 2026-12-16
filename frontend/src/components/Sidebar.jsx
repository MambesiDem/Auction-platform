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

// Only pages that exist are listed. A group folds several related pages into one row, and opens
// when you are on one of its pages. Pages a person's role or seller type cannot use are left out.
const MANAGERS = ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER'];

export const sellerLinks = [
    { to: '/seller/dashboard', icon: 'home', label: 'Overview' },
    { to: '/seller/orders', icon: 'package', label: 'Orders' },
    // Counter sales are for businesses. Individual sellers sell online.
    { to: '/seller/sales', icon: 'coin', label: 'Sales', businessOnly: true, roles: ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER', 'SALES'] },
    // Individuals see "My Items". Businesses see "Products & Listings".
    { to: '/seller/items', icon: 'bag', label: 'My Items', businessLabel: 'Products & Listings' },
    // The whole stock picture, for businesses. Individuals reach stock from My Items.
    {
        group: 'stock', icon: 'tag', label: 'Stock', businessOnly: true,
        children: [
            { to: '/seller/inventory', icon: 'tag', label: 'Inventory' },
            { to: '/seller/storage', icon: 'package', label: 'Storage', roles: MANAGERS },
            { to: '/seller/receive-stock', icon: 'package', label: 'Receive stock', roles: MANAGERS },
        ],
    },
    // Individuals see "Earnings". Businesses see "Finances".
    { to: '/seller/finances', icon: 'card', label: 'Earnings', businessLabel: 'Finances', roles: ['OWNER', 'ADMINISTRATOR'] },
    { to: '/seller/analytics', icon: 'chart', label: 'Analytics' },
    // The store itself. Branches and Team are for businesses. Only the owner manages the team.
    {
        group: 'store', icon: 'store', label: 'Store',
        children: [
            { to: '/seller/profile', icon: 'user', label: 'Store profile', roles: ['OWNER', 'ADMINISTRATOR'] },
            { to: '/seller/branches', icon: 'store', label: 'Branches', businessOnly: true, roles: MANAGERS },
            { to: '/seller/team', icon: 'user-plus', label: 'Team', businessOnly: true, roles: ['OWNER'] },
        ],
    },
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

        const allowed = link => (!link.businessOnly || hasBranches)
            && (!link.roles || link.roles.includes(storeRole));
        const named = link => (hasBranches && link.businessLabel ? { ...link, label: link.businessLabel } : link);

        return sellerLinks
            .filter(link => !link.businessOnly || hasBranches)
            .map(link => {
                if (!link.group) return allowed(link) ? named(link) : null;
                const children = link.children.filter(allowed).map(named);
                if (children.length === 0) return null;
                // A group with one page left is just that page.
                if (children.length === 1) return { ...children[0], icon: children[0].icon || link.icon };
                return { ...link, children };
            })
            .filter(Boolean);
    }
    return buyerLinks;
}

// A row that opens to show the pages inside it. It is open while you are on one of them.
function NavGroup({ group, pathname }) {
    const onPage = group.children.some(
        child => pathname === child.to || pathname.startsWith(`${child.to}/`)
    );
    const [open, setOpen] = useState(onPage);

    useEffect(() => {
        if (onPage) setOpen(true);
    }, [onPage]);

    return (
        <div>
            <button
                type="button"
                className={`${styles.navLink} ${styles.groupHead} ${onPage ? styles.groupActive : ''}`}
                aria-expanded={open}
                onClick={() => setOpen(current => !current)}
            >
                <span className={styles.navIcon}><Icon name={group.icon} size={18} /></span>
                <span className={styles.navLabel}>{group.label}</span>
                <span className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} aria-hidden="true" />
            </button>
            {open && (
                <div className={styles.subNav}>
                    {group.children.map(child => (
                        <NavLink
                            key={child.to}
                            to={child.to}
                            className={({ isActive }) =>
                                `${styles.subLink} ${isActive ? styles.subLinkActive : ''}`
                            }
                        >
                            {child.label}
                        </NavLink>
                    ))}
                </div>
            )}
        </div>
    );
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
                {links.map(link => (link.children ? (
                    <NavGroup key={link.group} group={link} pathname={pathname} />
                ) : (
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
                )))}
            </nav>

            {/* Stays in view however many pages the menu has. */}
            <div className={styles.modeSlot}>
                <ModeSwitch role={role} />
            </div>

            {!business && (
                <div className={styles.bottom}>
                    <div className={styles.localBadge}>
                        <p className={styles.localTitle}>Local people.<br/>Real opportunities.</p>
                        <p className={styles.localSub}>Support South African sellers and informal businesses.</p>
                        <button className={styles.learnMore}>Learn More →</button>
                    </div>
                </div>
            )}
        </aside>
    );
}