import { getAllPages } from '../../api/transactions';
import { useAuctionSync, auctionState, auctionLabel } from '../../utils/auctionLifecycle';
import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import styles from './SellerHome.module.css';

import Icon from '../../components/Icon';
export default function SellerHome() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [auctions, setAuctions] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [payments, setPayments] = useState([]);
    const [productSummary, setProductSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    // Counter sales are for businesses. The menu already knows, so use that until the store loads.
    const [business, setBusiness] = useState(() => sessionStorage.getItem('hasBranches') === 'true');
    // Set-up facts for the first-time checklist. null = not known yet.
    const [setup, setSetup] = useState(null);
    const [hideChecklist, setHideChecklist] = useState(() => {
        try { return localStorage.getItem('sellerChecklistHidden') === 'true'; } catch (e) { return false; }
    });

    useEffect(() => {
        let stopped = false;
        axiosInstance.get('/api/seller-profiles/mine')
            .then(async res => {
                const profile = res.data[0];
                if (!profile) return;
                if (!stopped) setBusiness(res.data.some(p => p.sellerType !== 'INDIVIDUAL'));
                let hasPickup = false;
                try {
                    const places = await axiosInstance.get(`/api/seller-profiles/${profile.id}/locations`);
                    hasPickup = Array.isArray(places.data) && places.data.length > 0;
                } catch (e) { /* the checklist just leaves this step open */ }
                if (!stopped) setSetup({
                    storeDone: Boolean(profile.logoUrl || (profile.about && profile.about.trim())),
                    hasPickup,
                });
            })
            .catch(() => {});
        return () => { stopped = true; };
    }, []);

    const dismissChecklist = () => {
        setHideChecklist(true);
        try { localStorage.setItem('sellerChecklistHidden', 'true'); } catch (e) { /* not saved */ }
    };

    const fetchData = useCallback(async () => {
            try {
            const [auctionsRes, deliveriesRes, paymentsRes, summaryRes] = await Promise.all([
                getAllPages('/api/auctions/my-listings'),
                axiosInstance.get('/api/deliveries/my-sales'),
                axiosInstance.get('/api/payments/my-earnings'),
                // The Overview still works if the product summary is unavailable.
                axiosInstance.get('/api/product-listings/mine/summary').catch(() => ({ data: null })),
            ]);
            const mine = auctionsRes.data;
            setAuctions(mine);
            setDeliveries(deliveriesRes.data);
            setPayments(paymentsRes.data);
            setProductSummary(summaryRes.data);
        } catch (err) {
            console.error('Failed to load seller data', err);
        } finally {
            setLoading(false);
        }
    }, []);

    const clock = useAuctionSync(fetchData, true);



    const activeAuctions = auctions.filter(a => auctionState(a, clock) !== 'Closed');
    const closedAuctions = auctions.filter(a => auctionState(a, clock) === 'Closed');
    const totalEarnings = payments
        .filter(p => p.status === 'RELEASED')
        .reduce((sum, p) => sum + (p.sellerAmount || 0), 0);
    const inEscrow = payments
        .filter(p => p.status === 'HELD')
        .reduce((sum, p) => sum + (p.sellerAmount || 0), 0);
    const pendingOrders = deliveries.filter(
        d => !['DELIVERED', 'CANCELLED'].includes(d.status)
    ).length;
    const itemsSold = payments.filter(p => p.status === 'RELEASED').length;

    // First-time set-up steps. They tick themselves when the work is done.
    const hasItems = auctions.length > 0 || (productSummary && productSummary.total > 0);
    const steps = setup ? [
        { text: 'Tell buyers about your store: add a logo or an About', done: setup.storeDone, to: '/seller/profile' },
        { text: 'Add a pickup address so drivers know where to collect', done: setup.hasPickup, to: '/seller/profile' },
        { text: 'Add your first item', done: hasItems, to: '/seller/items?new=buynow' },
    ] : [];
    const showChecklist = steps.length > 0 && !hideChecklist && steps.some(step => !step.done);

    // Things the seller should act on now. Only real counts are listed.
    const needsCollection = deliveries.filter(d => d.status === 'PENDING').length;
    const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
    const endingToday = activeAuctions.filter(a => new Date(a.endTime) <= endOfToday).length;
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const attention = [];
    if (needsCollection > 0) attention.push({
        text: `${plural(needsCollection, 'paid order needs', 'paid orders need')} a collection booked`,
        to: '/seller/orders',
    });
    if (productSummary && productSummary.lowStock > 0) attention.push({
        text: `${plural(productSummary.lowStock, 'product is', 'products are')} low on stock`,
        to: '/seller/items?tab=buynow',
    });
    if (endingToday > 0) attention.push({
        text: `${plural(endingToday, 'auction ends', 'auctions end')} today`,
        to: '/seller/items?tab=auctions',
    });

    // Recent orders — last 5 deliveries
    const recentOrders = deliveries.slice(0, 5);

    const getStatusLabel = (status) => {
        const map = {
            PENDING: 'Pending Pickup', ACCEPTED: 'Driver Assigned',
            PICKED_UP: 'Picked Up', IN_TRANSIT: 'In Transit',
            DELIVERED: 'Delivered', CANCELLED: 'Cancelled'
        };
        return map[status] || status;
    };

    const getStatusColor = (status) => {
        if (status === 'DELIVERED') return styles.statusGreen;
        if (status === 'CANCELLED') return styles.statusGray;
        if (['PICKED_UP', 'IN_TRANSIT'].includes(status)) return styles.statusBlue;
        if (status === 'ACCEPTED') return styles.statusPurple;
        return styles.statusAmber;
    };

    if (loading) return (
        <div className={styles.layout}>
            <Sidebar role="SELLER" />
            <div className={styles.main}>
                <TopBar />
                <div className={styles.loading}>Loading your dashboard...</div>
            </div>
            <BottomNav role="SELLER" />
        </div>
    );

    return (
        <div className={styles.layout}>
            <Sidebar role="SELLER" />

            <div className={styles.main}>
                <TopBar />

                <div className={styles.content}>

                    {/* Hero */}
                    <div className={styles.hero}>
                        <div className={styles.heroText}>
                            <p className={styles.heroGreeting}>
                                Good {getTimeOfDay()}, {user?.fullName?.split(' ')[0]}
                            </p>
                            <h1 className={styles.heroTitle}>
                                Your products create<br/>opportunities. Keep going!
                            </h1>
                            <p className={styles.heroSub}>
                                Local Sellers · Stronger Together
                            </p>
                        </div>
                        <div className={styles.heroBadge}>
                            Local<br/>
                            <span className={styles.heroBadgeAccent}>Sellers</span><br/>
                            Stronger<br/>Together
                        </div>
                    </div>

                    {/* Stats */}
                    <div className={styles.stats}>
                        <div className={styles.statCard}>
                            <div className={styles.statIcon} style={{ background: '#E8F5E9' }}><Icon name="coin" size={20} /></div>
                            <div className={styles.statBody}>
                                <p className={styles.statValue}>R{totalEarnings.toLocaleString()}</p>
                                <p className={styles.statLabel}>Total Earnings</p>
                                {inEscrow > 0 && (
                                    <p className={styles.statSub}>+R{inEscrow.toLocaleString()} confirmed by the payment provider</p>
                                )}
                            </div>
                        </div>
                        <div className={styles.statCard}>
                            <div className={styles.statIcon} style={{ background: '#E3F2FD' }}><Icon name="cart" size={20} /></div>
                            <div className={styles.statBody}>
                                <p className={styles.statValue}>
                                    {activeAuctions.length + (productSummary?.published || 0)}
                                </p>
                                <p className={styles.statLabel}>Active Listings</p>
                                <p className={styles.statSub}>
                                    {activeAuctions.length} auction{activeAuctions.length === 1 ? '' : 's'}
                                    {productSummary ? ` · ${productSummary.published} product${productSummary.published === 1 ? '' : 's'}` : ''}
                                </p>
                            </div>
                        </div>
                        <div className={styles.statCard}>
                            <div className={styles.statIcon} style={{ background: '#F3E5F5' }}><Icon name="package" size={20} /></div>
                            <div className={styles.statBody}>
                                <p className={styles.statValue}>{itemsSold}</p>
                                <p className={styles.statLabel}>Items Sold</p>
                                <p className={styles.statSub}>{closedAuctions.length} auctions closed</p>
                            </div>
                        </div>
                        <div
                            className={styles.statCard}
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate('/seller/orders')}
                        >
                            <div className={styles.statIcon} style={{ background: '#FFF3E0' }}><Icon name="clock" size={20} /></div>
                            <div className={styles.statBody}>
                                <p className={styles.statValue}>{pendingOrders}</p>
                                <p className={styles.statLabel}>Pending Orders</p>
                                {pendingOrders > 0 && (
                                    <p className={styles.statSubRed}>Action needed →</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* First-time checklist */}
                    {showChecklist && (
                        <div className={styles.attention}>
                            <div className={styles.checkHead}>
                                <h2 className={styles.attentionTitle}>Get your store ready</h2>
                                <button type="button" className={styles.checkHide} onClick={dismissChecklist}>
                                    Hide
                                </button>
                            </div>
                            <ul className={styles.attentionList}>
                                {steps.map(step => (
                                    <li key={step.text}>
                                        <button type="button"
                                                className={`${styles.checkItem} ${step.done ? styles.checkDone : ''}`}
                                                onClick={() => navigate(step.to)}
                                                disabled={step.done}>
                                            <span className={styles.checkBox}>{step.done ? '✓' : ''}</span>
                                            <span>{step.text}</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Needs your attention */}
                    <div className={styles.attention}>
                        <h2 className={styles.attentionTitle}>Needs your attention</h2>
                        {attention.length === 0 ? (
                            <p className={styles.attentionOk}>You're all caught up.</p>
                        ) : (
                            <ul className={styles.attentionList}>
                                {attention.map(item => (
                                    <li key={item.text}>
                                        <button type="button" className={styles.attentionItem}
                                                onClick={() => navigate(item.to)}>
                                            <span>{item.text}</span>
                                            <span className={styles.attentionGo}>Open →</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* Create buttons */}
                    <div className={styles.ctaRow}>
                        <button
                            className={styles.createCta}
                            onClick={() => navigate('/seller/items?new=buynow')}
                        >
                            <span>+</span> New Buy Now listing
                        </button>
                        <button
                            className={`${styles.createCta} ${styles.createCtaSecondary}`}
                            onClick={() => navigate('/seller/items?new=auction')}
                        >
                            <span>+</span> New auction
                        </button>
                        {business && (
                            <button
                                className={`${styles.createCta} ${styles.createCtaSecondary}`}
                                onClick={() => navigate('/seller/sales?new=1')}
                            >
                                <span>+</span> New sale
                            </button>
                        )}
                    </div>

                    {/* Quick actions */}
                    <div className={styles.quickActions}>
                        {[
                            { icon: 'bag', label: 'Products & Listings', to: '/seller/items' },
                            { icon: 'package', label: 'Manage Orders', to: '/seller/orders' },
                            ...(business ? [{ icon: 'coin', label: 'Sales', to: '/seller/sales' }] : []),
                            { icon: 'truck', label: 'Receive stock', to: '/seller/receive-stock' },
                            { icon: 'chart', label: 'View Analytics', to: '/seller/analytics' },
                            { icon: 'user', label: 'Store profile', to: '/seller/profile' },
                        ].map(action => (
                            <button
                                key={action.label}
                                className={styles.quickAction}
                                onClick={() => navigate(action.to)}
                            >
                                <span className={styles.quickActionIcon}><Icon name={action.icon} size={20} /></span>
                                <span className={styles.quickActionLabel}>{action.label}</span>
                            </button>
                        ))}
                    </div>

                    <div className={styles.grid}>
                        <div className={styles.gridLeft}>

                            {/* Recent Orders */}
                            <div className={styles.section}>
                                <div className={styles.sectionHead}>
                                    <h2 className={styles.sectionTitle}>Recent Orders</h2>
                                    <button
                                        className={styles.viewAll}
                                        onClick={() => navigate('/seller/orders')}
                                    >
                                        View all →
                                    </button>
                                </div>

                                {recentOrders.length === 0 ? (
                                    <p className={styles.empty}>No orders yet.</p>
                                ) : (
                                    recentOrders.map(delivery => {
                                        const payment = payments.find(
                                            p => p.auctionId === delivery.auctionId
                                        );
                                        return (
                                            <div key={delivery.id} className={styles.orderRow}>
                                                <div className={styles.orderImg}><Icon name="package" size={30} /></div>
                                                <div className={styles.orderInfo}>
                                                    <p className={styles.orderTitle}>
                                                        {delivery.auctionTitle}
                                                    </p>
                                                </div>
                                                <div className={styles.orderRight}>
                                                    {payment && (
                                                        <p className={styles.orderAmount}>
                                                            R{payment.sellerAmount?.toLocaleString()}
                                                        </p>
                                                    )}
                                                    <span className={`${styles.statusBadge} ${getStatusColor(delivery.status)}`}>
                                                        {getStatusLabel(delivery.status)}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            {/* Active Auctions */}
                            <div className={styles.section}>
                                <div className={styles.sectionHead}>
                                    <h2 className={styles.sectionTitle}>Active Auctions</h2>
                                    <button
                                        className={styles.viewAll}
                                        onClick={() => navigate('/seller/items?tab=auctions')}
                                    >
                                        View all →
                                    </button>
                                </div>

                                {activeAuctions.length === 0 ? (
                                    <p className={styles.empty}>No active auctions.</p>
                                ) : (
                                    activeAuctions.slice(0, 4).map(auction => (
                                        <div key={auction.id} className={styles.auctionRow}>
                                            {auction.imageUrl ? (
                                                <img
                                                    src={auction.imageUrl}
                                                    alt={auction.title}
                                                    className={styles.auctionImg}
                                                />
                                            ) : (
                                                <div className={styles.auctionImgPlaceholder}><Icon name="tag" size={30} /></div>
                                            )}
                                            <div className={styles.auctionInfo}>
                                                <p className={styles.auctionTitle}>{auction.title}</p>
                                                <p className={styles.auctionMeta}>
                                                    Current: R{auction.currentPrice?.toLocaleString()}
                                                </p>
                                            </div>
                                            <span className={styles.activeBadge}>{auctionLabel(auction, clock)}</span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* Right panel */}
                        <div className={styles.gridRight}>

                            {/* Top Listings */}
                            <div className={styles.rightCard}>
                                <div className={styles.sectionHead}>
                                    <h3 className={styles.rightCardTitle}>Top Listings</h3>
                                    <button
                                        className={styles.viewAll}
                                        onClick={() => navigate('/seller/analytics')}
                                    >
                                        View all →
                                    </button>
                                </div>
                                {closedAuctions.length === 0 ? (
                                    <p className={styles.empty}>No closed auctions yet.</p>
                                ) : (
                                    closedAuctions.slice(0, 5).map((auction, i) => (
                                        <div key={auction.id} className={styles.topItem}>
                                            <span className={styles.topItemRank}>{i + 1}</span>
                                            {auction.imageUrl ? (
                                                <img
                                                    src={auction.imageUrl}
                                                    alt={auction.title}
                                                    className={styles.topItemImg}
                                                />
                                            ) : (
                                                <div className={styles.topItemImgPlaceholder}><Icon name="package" size={30} /></div>
                                            )}
                                            <div className={styles.topItemInfo}>
                                                <p className={styles.topItemTitle}>{auction.title}</p>
                                            </div>
                                            <p className={styles.topItemPrice}>
                                                R{auction.currentPrice?.toLocaleString()}
                                            </p>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Earnings summary */}
                            <div className={`${styles.rightCard} ${styles.rightCardDark}`}>
                                <h3 className={styles.rightCardTitleLight}>Earnings Summary</h3>
                                <div className={styles.earningRow}>
                                    <span className={styles.earningLabel}>Released</span>
                                    <span className={styles.earningValue}>
                                        R{totalEarnings.toLocaleString()}
                                    </span>
                                </div>
                                <div className={styles.earningRow}>
                                    <span className={styles.earningLabel}>Payment confirmed</span>
                                    <span className={styles.earningValue}>
                                        R{inEscrow.toLocaleString()}
                                    </span>
                                </div>
                                <div className={styles.earningDivider} />
                                <div className={styles.earningRow}>
                                    <span className={styles.earningLabelBold}>Total</span>
                                    <span className={styles.earningValueBold}>
                                        R{(totalEarnings + inEscrow).toLocaleString()}
                                    </span>
                                </div>
                                <button
                                    className={styles.analyticsBtn}
                                    onClick={() => navigate('/seller/analytics')}
                                >
                                    View Analytics →
                                </button>
                            </div>
                        </div>
                    </div>

                    <div style={{ height: '72px' }} />
                </div>
            </div>

            <BottomNav role="SELLER" />
        </div>
    );
}

function getTimeOfDay() {
    const h = new Date().getHours();
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    return 'evening';
}