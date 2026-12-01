import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import { SELLER_TYPES } from '../../constants/sellerTypes';
import layout from './BuyerOrders.module.css';
import auth from '../Auth.module.css';
import extras from '../RegisterExtras.module.css';
import styles from './StartSelling.module.css';

export default function StartSelling() {
    const { user, updateUser } = useAuth();
    const navigate = useNavigate();
    const [sellerType, setSellerType] = useState('INDIVIDUAL');
    const [businessName, setBusinessName] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const isBusiness = sellerType !== 'INDIVIDUAL';

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (busy) return;

        setError('');

        if (isBusiness && businessName.trim().length < 2) {
            setError('Enter your business or trading name.');
            return;
        }

        setBusy(true);

        try {
            const payload = { sellerType };
            if (isBusiness) payload.businessName = businessName.trim();

            const response = await axiosInstance.post('/api/users/me/start-selling', payload);

            // The account is now a seller. Update the saved sign-in so the menus change at once.
            updateUser({ role: response.data.role });
            navigate('/seller/dashboard');
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Could not open your seller profile. Please try again.'
            );
            setBusy(false);
        }
    };

    return (
        <div className={layout.layout}>
            <Sidebar role={user?.role} />

            <div className={layout.main}>
                <TopBar />

                <div className={layout.content}>
                    <div className={layout.pageHeader}>
                        <div>
                            <h1 className={layout.pageTitle}>Start selling</h1>
                            <p className={layout.pageSubtitle}>
                                Open a seller profile on your account.
                            </p>
                        </div>
                    </div>

                    <form className={styles.panel} onSubmit={handleSubmit} noValidate>
                        <p className={styles.keep}>
                            You keep your buyer access. After this, you land in Business
                            Management, and a button there takes you back to the shop.
                        </p>

                        {error && <div className={auth.error}>{error}</div>}

                        <span className={extras.typeLabel}>How do you sell?</span>

                        <div className={extras.typeGrid} role="radiogroup" aria-label="Seller type">
                            {SELLER_TYPES.map(option => (
                                <label
                                    key={option.value}
                                    className={`${extras.typeOption} ${
                                        sellerType === option.value ? extras.typeOptionActive : ''
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="sellerType"
                                        value={option.value}
                                        checked={sellerType === option.value}
                                        onChange={event => setSellerType(event.target.value)}
                                        disabled={busy}
                                    />
                                    <span>
                                        <span className={extras.typeTitle}>{option.title}</span>
                                        <span className={extras.typeText}>{option.text}</span>
                                        <span className={extras.typeText}>
                                            To get paid you will need: {option.needs}.
                                        </span>
                                    </span>
                                </label>
                            ))}
                        </div>

                        {isBusiness && (
                            <div className={auth.field} style={{ marginTop: 14 }}>
                                <label className={auth.label} htmlFor="start-selling-name">
                                    Business or trading name
                                </label>
                                <input
                                    id="start-selling-name"
                                    className={auth.input}
                                    type="text"
                                    maxLength={150}
                                    placeholder="e.g. Thabo's Electronics"
                                    value={businessName}
                                    onChange={event => setBusinessName(event.target.value)}
                                    disabled={busy}
                                />
                            </div>
                        )}

                        <p className={extras.hint}>
                            You can list items straight away. Verification is needed before
                            payouts and higher limits.
                        </p>

                        <div className={styles.actions}>
                            <button
                                type="button"
                                className={styles.cancel}
                                onClick={() => navigate('/buyer/dashboard')}
                                disabled={busy}
                            >
                                Cancel
                            </button>
                            <button type="submit" className={styles.go} disabled={busy}>
                                {busy ? 'Opening...' : 'Open my seller profile'}
                            </button>
                        </div>
                    </form>

                    <div style={{ height: '72px' }} />
                </div>
            </div>

            <BottomNav role={user?.role} />
        </div>
    );
}