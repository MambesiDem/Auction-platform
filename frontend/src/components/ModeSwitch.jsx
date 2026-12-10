import { useNavigate, useLocation } from 'react-router-dom';
import styles from './ModeSwitch.module.css';

// Pages that belong to the shop. A seller sees the shop menu here.
export function isShopPath(pathname) {
    return pathname === '/' || pathname.startsWith('/buyer') || pathname.startsWith('/payment');
}

// The button that moves a seller between Business Management and the shop,
// and offers "Start selling" to buyers.
export default function ModeSwitch({ role }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();

    if (role === 'SELLER') {
        const shopping = isShopPath(pathname);

        return (
            <div className={styles.wrap}>
                {shopping ? (
                    <button
                        type="button"
                        className={styles.primary}
                        onClick={() => navigate('/seller/dashboard')}
                    >
                        Back to Business
                    </button>
                ) : (
                    <button
                        type="button"
                        className={styles.primary}
                        onClick={() => navigate('/')}
                    >
                        Shop as a buyer
                    </button>
                )}
                <p className={styles.sub}>
                    {shopping ? 'Manage your listings and orders' : 'Browse, buy and bid'}
                </p>
            </div>
        );
    }

    if (role === 'BUYER') {
        return (
            <div className={styles.wrap}>
                <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => navigate('/buyer/start-selling')}
                >
                    Start selling
                </button>
                <p className={styles.sub}>Open a seller profile</p>
            </div>
        );
    }

    return null;
}