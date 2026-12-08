import { NavLink, useLocation } from 'react-router-dom';
import { isShopPath } from './ModeSwitch';
import styles from './BottomNav.module.css';

import Icon from './Icon';
const buyerItems = [
    { to: '/buyer/dashboard', icon: 'home', label: 'Home' },
    { to: '/buyer/browse', icon: 'search', label: 'Browse' },
    { to: '/buyer/bids', icon: 'bolt', label: 'Bids' },
    { to: '/buyer/orders', icon: 'package', label: 'Orders' },
    { to: '/buyer/profile', icon: 'user', label: 'Profile' },
];

// A seller who is shopping gets a way back to the business in the last slot.
const sellerShoppingItems = [
    { to: '/buyer/dashboard', icon: 'home', label: 'Home' },
    { to: '/buyer/browse', icon: 'search', label: 'Browse' },
    { to: '/buyer/bids', icon: 'bolt', label: 'Bids' },
    { to: '/buyer/orders', icon: 'package', label: 'Orders' },
    { to: '/seller/dashboard', icon: 'store', label: 'Business' },
];

// In the business menu, the Messages slot becomes the way into the shop.
// Branches are reached from the Profile page on a phone.
const sellerItems = [
    { to: '/seller/dashboard', icon: 'home', label: 'Home' },
    { to: '/seller/orders', icon: 'package', label: 'Orders' },
    { to: '/seller/products', icon: 'bag', label: 'Products' },
    { to: '/seller/listings', icon: 'tag', label: 'Auctions' },
    { to: '/buyer/dashboard', icon: 'cart', label: 'Shop' },
    { to: '/seller/profile', icon: 'user', label: 'Profile' },
];

const driverItems = [
    { to: '/driver/dashboard', icon: 'home', label: 'Home' },
    { to: '/driver/jobs', icon: 'truck', label: 'Jobs' },
    { to: '/driver/deliveries', icon: 'package', label: 'Deliveries' },
    { to: '/driver/earnings', icon: 'coin', label: 'Earnings' },
    { to: '/driver/profile', icon: 'user', label: 'Profile' },
];

const visitorItems = [
    { to: '/buyer/browse', icon: 'search', label: 'Browse' },
    { to: '/buyer/stores', icon: 'store', label: 'Stores' },
    { to: '/login', icon: 'key', label: 'Sign in' },
    { to: '/register', icon: 'user-plus', label: 'Sign up' },
];

export default function BottomNav({ role }) {
    const { pathname } = useLocation();

    let items = role ? buyerItems : visitorItems;
    if (role === 'DRIVER') items = driverItems;
    else if (role === 'SELLER') items = isShopPath(pathname) ? sellerShoppingItems : sellerItems;

    return (
        <nav className={styles.nav}>
            {items.map(item => (
                <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                        `${styles.item} ${isActive ? styles.itemActive : ''}`
                    }
                >
                    <span className={styles.icon}><Icon name={item.icon} size={20} /></span>
                    <span className={styles.label}>{item.label}</span>
                </NavLink>
            ))}
        </nav>
    );
}