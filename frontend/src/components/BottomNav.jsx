import { NavLink, useLocation } from 'react-router-dom';
import { isShopPath } from './ModeSwitch';
import styles from './BottomNav.module.css';

const buyerItems = [
    { to: '/buyer/dashboard', icon: '🏠', label: 'Home' },
    { to: '/buyer/browse', icon: '🔍', label: 'Browse' },
    { to: '/buyer/bids', icon: '⚡', label: 'Bids' },
    { to: '/buyer/orders', icon: '📦', label: 'Orders' },
    { to: '/buyer/profile', icon: '👤', label: 'Profile' },
];

// A seller who is shopping gets a way back to the business in the last slot.
const sellerShoppingItems = [
    { to: '/buyer/dashboard', icon: '🏠', label: 'Home' },
    { to: '/buyer/browse', icon: '🔍', label: 'Browse' },
    { to: '/buyer/bids', icon: '⚡', label: 'Bids' },
    { to: '/buyer/orders', icon: '📦', label: 'Orders' },
    { to: '/seller/dashboard', icon: '🏪', label: 'Business' },
];

// In the business menu, the Messages slot becomes the way into the shop.
// Branches are reached from the Profile page on a phone.
const sellerItems = [
    { to: '/seller/dashboard', icon: '🏠', label: 'Home' },
    { to: '/seller/orders', icon: '📦', label: 'Orders' },
    { to: '/seller/products', icon: '🛍️', label: 'Products' },
    { to: '/seller/listings', icon: '🏷️', label: 'Auctions' },
    { to: '/buyer/dashboard', icon: '🛒', label: 'Shop' },
    { to: '/seller/profile', icon: '👤', label: 'Profile' },
];

const driverItems = [
    { to: '/driver/dashboard', icon: '🏠', label: 'Home' },
    { to: '/driver/jobs', icon: '🚚', label: 'Jobs' },
    { to: '/driver/deliveries', icon: '📦', label: 'Deliveries' },
    { to: '/driver/earnings', icon: '💰', label: 'Earnings' },
    { to: '/driver/profile', icon: '👤', label: 'Profile' },
];

const visitorItems = [
    { to: '/buyer/browse', icon: '🔍', label: 'Browse' },
    { to: '/buyer/stores', icon: '🏬', label: 'Stores' },
    { to: '/login', icon: '🔑', label: 'Sign in' },
    { to: '/register', icon: '✨', label: 'Sign up' },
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
                    <span className={styles.icon}>{item.icon}</span>
                    <span className={styles.label}>{item.label}</span>
                </NavLink>
            ))}
        </nav>
    );
}