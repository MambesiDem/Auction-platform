import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import { auctionDate } from '../../utils/auctionLifecycle';
import { DriverLayout } from './driverParts';
import styles from './DriverUi.module.css';

const rand = (value) =>
    `R${Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const dateText = (value) => {
    const date = value ? auctionDate(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-ZA') : '';
};

export default function DriverEarnings() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const response = await axiosInstance.get('/api/deliveries/my-earnings');
            setData(response.data);
            setError('');
        } catch (err) {
            setError('Could not load your earnings. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const totals = data?.totals;
    const items = data?.items || [];

    return (
        <DriverLayout loading={loading}>
            <div className={styles.pageHeader}>
                <div>
                    <h1 className={styles.pageTitle}>Earnings</h1>
                    <p className={styles.pageSubtitle}>
                        What you earned for each completed delivery
                    </p>
                </div>

                <button type="button" className={styles.ghostBtn} onClick={load}>
                    Refresh
                </button>
            </div>

            {error && (
                <div className={styles.errorBar}>
                    <span>{error}</span>
                    <button type="button" className={styles.ghostBtn} onClick={load}>
                        Try again
                    </button>
                </div>
            )}

            {totals && (
                <div className={styles.stats}>
                    <div className={styles.statStatic}>
                        <span className={styles.statValue}>{rand(totals.earned)}</span>
                        <span className={styles.statLabel}>Total earned</span>
                    </div>
                    <div className={styles.statStatic}>
                        <span className={styles.statValue}>{rand(totals.unpaid)}</span>
                        <span className={styles.statLabel}>Waiting to be paid out</span>
                    </div>
                    <div className={styles.statStatic}>
                        <span className={styles.statValue}>{totals.jobs}</span>
                        <span className={styles.statLabel}>
                            Completed deliver{totals.jobs === 1 ? 'y' : 'ies'}
                        </span>
                    </div>
                </div>
            )}

            {items.length === 0 ? (
                <div className={styles.empty}>
                    <div className={styles.emptyIcon}>💰</div>
                    <h3 className={styles.emptyTitle}>No earnings yet</h3>
                    <p className={styles.emptySub}>
                        When you complete a delivery, what you earned for it appears here.
                    </p>
                </div>
            ) : (
                <div className={styles.list}>
                    {items.map(item => (
                        <div key={item.id} className={styles.card}>
                            <div className={styles.cardTop}>
                                <div className={styles.cardIcon} aria-hidden="true">💰</div>

                                <div className={styles.cardInfo}>
                                    <h3 className={styles.cardTitle}>{item.title || 'Parcel'}</h3>
                                    <p className={styles.cardMeta}>
                                        {dateText(item.createdAt)}
                                        {item.distanceKm != null && ` · ${item.distanceKm} km`}
                                    </p>

                                    <div className={styles.money}>
                                        <div className={styles.moneyItem}>
                                            <span className={styles.moneyLabel}>Delivery price</span>
                                            <span className={styles.moneyValue}>{rand(item.deliveryPrice)}</span>
                                        </div>
                                        <div className={styles.moneyItem}>
                                            <span className={styles.moneyLabel}>Your share</span>
                                            <span className={`${styles.moneyValue} ${styles.moneyShare}`}>
                                                {rand(item.driverAmount)}
                                            </span>
                                        </div>
                                        <div className={styles.moneyItem}>
                                            <span className={styles.moneyLabel}>Platform share</span>
                                            <span className={`${styles.moneyValue} ${styles.moneyPlatform}`}>
                                                {rand(item.platformAmount)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className={styles.cardRight}>
                                    <span className={`${styles.statusBadge} ${
                                        item.status === 'PAID' ? styles.statusDelivered : styles.statusPending
                                    }`}>
                                        {item.status === 'PAID' ? 'Paid out' : 'Waiting for payout'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <p className={styles.pageSubtitle}>
                Payouts to drivers are switched on together with driver verification.
                Until then, earnings are recorded here.
            </p>
        </DriverLayout>
    );
}