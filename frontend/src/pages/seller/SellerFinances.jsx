import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import { paymentLabel } from '../../api/transactions';
import styles from './SellerFinances.module.css';

const money = (value) => `R${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
})}`;

const PERIODS = [
    ['today', 'Today'],
    ['7', 'Last 7 days'],
    ['month', 'This month'],
    ['30', 'Last 30 days'],
    ['all', 'All time'],
];

const periodStart = (period) => {
    if (period === 'all') return null;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (period === 'month') start.setDate(1);
    else if (period !== 'today') start.setDate(start.getDate() - (Number(period) - 1));
    return start;
};

// Online payments that count as money earned: confirmed by the provider and not refunded.
const EARNED = ['HELD', 'RELEASE_REQUESTED', 'RELEASED'];

const sum = (items, pick) => items.reduce((total, item) => total + (pick(item) || 0), 0);

// Sales, commission and payouts. Individuals see this page as "Earnings".
export default function SellerFinances() {
    const [period, setPeriod] = useState('month');
    const [payments, setPayments] = useState([]);
    const [inPerson, setInPerson] = useState([]);
    const [verified, setVerified] = useState(true);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setError('');
        try {
            const [paymentsRes, profilesRes] = await Promise.all([
                axiosInstance.get('/api/payments/my-earnings'),
                axiosInstance.get('/api/seller-profiles/mine'),
            ]);
            setPayments(paymentsRes.data || []);
            setVerified((profilesRes.data || []).some(profile => profile.verificationLevel > 0));

            // In-person sales, newest first. Stop paging once a page has no more.
            const sales = [];
            for (let page = 0; page < 50; page += 1) {
                const res = await axiosInstance.get('/api/in-person-sales/mine', { params: { page, size: 100 } });
                const items = res.data.content || res.data || [];
                sales.push(...items);
                if (items.length < 100) break;
            }
            setInPerson(sales.filter(sale => sale.status === 'COMPLETED'));
        } catch (err) {
            setError('Could not load your finances. Please try again.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const view = useMemo(() => {
        const start = periodStart(period);
        const inPeriod = (date) => !start || (date && new Date(date) >= start);
        const online = payments.filter(p => EARNED.includes(p.status) && inPeriod(p.paidAt));
        const person = inPerson.filter(sale => inPeriod(sale.createdAt));
        const refunded = payments.filter(p => p.status === 'REFUNDED' && inPeriod(p.paidAt));
        return {
            online,
            onlineGross: sum(online, p => p.totalAmount),
            commission: sum(online, p => p.commissionAmount),
            onlineNet: sum(online, p => p.sellerAmount),
            personCount: person.length,
            personTotal: sum(person, sale => Number(sale.total)),
            refundedTotal: sum(refunded, p => p.totalAmount),
            // Where the money is now, across all time.
            waiting: sum(payments.filter(p => p.status === 'HELD'), p => p.sellerAmount),
            ready: sum(payments.filter(p => p.status === 'RELEASE_REQUESTED'), p => p.sellerAmount),
            paid: sum(payments.filter(p => p.status === 'RELEASED'), p => p.sellerAmount),
        };
    }, [payments, inPerson, period]);

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <h1 className={styles.pageTitle}>Finances</h1>
                <p className={styles.pageSubtitle}>What you sold, what we kept as commission, and what has been paid to you.</p>

                {!verified && (
                    <div className={styles.notice}>
                        Your online earnings are paid out once your store is verified and your payout details are saved.{' '}
                        <Link to="/seller/profile">Go to Store profile</Link>
                    </div>
                )}
                {error && <div className={styles.error}>{error}</div>}

                <div className={styles.periods} role="group" aria-label="Period">
                    {PERIODS.map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            className={`${styles.period} ${period === value ? styles.periodActive : ''}`}
                            onClick={() => setPeriod(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {loading ? <p className={styles.muted}>Loading…</p> : (
                    <>
                        <div className={styles.cards}>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>Online sales</span>
                                <span className={styles.cardValue}>{money(view.onlineGross)}</span>
                                <span className={styles.cardNote}>{view.online.length} paid order{view.online.length === 1 ? '' : 's'}</span>
                            </div>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>Commission</span>
                                <span className={styles.cardValue}>{money(view.commission)}</span>
                                <span className={styles.cardNote}>Kept by ConnSB on online sales</span>
                            </div>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>You earn online</span>
                                <span className={styles.cardValue}>{money(view.onlineNet)}</span>
                                <span className={styles.cardNote}>After commission</span>
                            </div>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>In-person sales</span>
                                <span className={styles.cardValue}>{money(view.personTotal)}</span>
                                <span className={styles.cardNote}>{view.personCount} sale{view.personCount === 1 ? '' : 's'} · no commission</span>
                            </div>
                        </div>

                        {view.refundedTotal > 0 && (
                            <p className={styles.muted}>Refunded to buyers in this period: {money(view.refundedTotal)} (not counted above).</p>
                        )}

                        <h2 className={styles.sectionTitle}>Where your online money is</h2>
                        <div className={styles.cards}>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>Waiting for delivery</span>
                                <span className={styles.cardValue}>{money(view.waiting)}</span>
                                <span className={styles.cardNote}>Paid by the buyer, order not yet delivered</span>
                            </div>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>Payout coming</span>
                                <span className={styles.cardValue}>{money(view.ready)}</span>
                                <span className={styles.cardNote}>Delivered, waiting for the bank transfer</span>
                            </div>
                            <div className={styles.card}>
                                <span className={styles.cardLabel}>Paid to you</span>
                                <span className={styles.cardValue}>{money(view.paid)}</span>
                                <span className={styles.cardNote}>All time</span>
                            </div>
                        </div>

                        <h2 className={styles.sectionTitle}>Online orders in this period</h2>
                        {view.online.length === 0 ? (
                            <div className={styles.empty}>No paid online orders in this period.</div>
                        ) : (
                            <div className={styles.list}>
                                {view.online.map(p => (
                                    <div key={p.id} className={styles.row}>
                                        <div className={styles.rowMain}>
                                            <span className={styles.rowTitle}>{p.auctionTitle}</span>
                                            <span className={styles.muted}>
                                                {p.paidAt ? new Date(p.paidAt).toLocaleDateString() : ''} · {paymentLabel(p.status)}
                                            </span>
                                            {p.settlementReference && (
                                                <span className={styles.muted}>Bank reference: {p.settlementReference}</span>
                                            )}
                                        </div>
                                        <div className={styles.rowRight}>
                                            <span className={styles.net}>{money(p.sellerAmount)}</span>
                                            <span className={styles.muted}>
                                                {money(p.totalAmount)} − {money(p.commissionAmount)} commission
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </SellerShell>
    );
}
