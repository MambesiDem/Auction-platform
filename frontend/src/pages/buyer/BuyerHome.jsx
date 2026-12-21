import RunnerUpOffers from '../../components/RunnerUpOffers';
import { applyBid, latestPayment, auctionDate, useAuctionSync, auctionState, canPayForAuction } from '../../utils/auctionLifecycle';
import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { getAllPages } from '../../api/transactions';
import { useAuth } from '../../context/AuthContext';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import BidModal from '../../components/BidModal';
import styles from './BuyerHome.module.css';
import Icon from '../../components/Icon';

export default function BuyerHome() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [auctions, setAuctions] = useState([]);
    const [myActiveBids, setMyActiveBids] = useState([]);
    const [myWins, setMyWins] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [payments, setPayments] = useState([]);
    // eslint-disable-next-line no-unused-vars
    const [myLosses, setMyLosses] = useState([]);
    const [watchlistCount, setWatchlistCount] = useState(0);
    const [selectedAuction, setSelectedAuction] = useState(null);
    const [loading, setLoading] = useState(true);
    const [offers, setOffers] = useState([]);
    const [timers, setTimers] = useState({});
    const [paymentTimers, setPaymentTimers] = useState({});
    const [recentActivity, setRecentActivity] = useState([]);

    const fetchData = useCallback(async () => {
        const offerRequest = axiosInstance.get('/api/auctions/offers').then(r => setOffers(r.data)).catch(e => console.error('Offers unavailable', e));
        try {
            const [auctionsRes, winsRes, deliveriesRes, paymentsRes, lossesRes, activeBidsRes, watchlistRes] = await Promise.allSettled([
                axiosInstance.get('/api/auctions', { params: { activeOnly: true, size: 20 } }),
                getAllPages('/api/auctions/my-wins'),
                axiosInstance.get('/api/deliveries/my-purchases'),
                axiosInstance.get('/api/payments/my-payments'),
                getAllPages('/api/auctions/my-losses').catch(() => ({ data: [] })),
                getAllPages('/api/auctions/my-active-bids'),
                axiosInstance.get('/api/watchlist'),
            ]);
            const apply = (result, setter, transform = data => data) => {
                if (result.status === 'fulfilled') setter(transform(result.value.data));
                else console.error('Dashboard section failed', result.reason);
            };
            apply(auctionsRes, setAuctions, data => data.filter(a => auctionState(a) !== 'Closed'));
            apply(winsRes, setMyWins); apply(deliveriesRes, setDeliveries); apply(paymentsRes, setPayments);
            apply(lossesRes, setMyLosses); apply(activeBidsRes, setMyActiveBids);
            apply(watchlistRes, setWatchlistCount, data => (Array.isArray(data) ? data.length : 0));
            const won = winsRes.status === 'fulfilled' ? winsRes.value.data : [];
            const jobs = deliveriesRes.status === 'fulfilled' ? deliveriesRes.value.data : [];
            setRecentActivity([
                ...won.slice(0,3).map(a => ({ id: 'win-'+a.id, icon: 'trophy', text: 'You won an auction', sub: a.title, time: 'Recently' })),
                ...jobs.slice(0,3).map(d => ({ id: 'del-'+d.id, icon: 'package', text: 'Delivery '+d.status.toLowerCase().replaceAll('_',' '), sub:d.auctionTitle, time:'Recently' }))
            ].slice(0,6));

        } catch (err) {
            console.error('Failed to fetch data', err);
        } finally {
            await offerRequest;
            setLoading(false);
        }
    }, []);

    // WebSocket
    const clock = useAuctionSync(fetchData, true, bid => { setAuctions(prev => applyBid(prev, bid)); setMyActiveBids(prev => applyBid(prev, bid)); });


    // Auction countdown timers
    useEffect(() => {
            const updated = {};
            auctions.forEach(a => {
                const now = new Date();
                const start = auctionDate(a.startTime);
                const end = auctionDate(a.endTime);
                if (!a.active) {
                    updated[a.id] = { label: 'Closed', state: 'ended' };
                } else if (now < start) {
                    const diff = start - now;
                    const h = Math.floor(diff / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    updated[a.id] = { label: h > 0 ? `${h}h ${m}m` : `${m}:${String(s).padStart(2,'0')}`, state: 'upcoming' };
                } else if (now >= start && now < end) {
                    const diff = end - now;
                    const h = Math.floor(diff / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    updated[a.id] = { label: h > 0 ? `${h}h ${m}m` : `${m}:${String(s).padStart(2,'0')}`, state: 'live' };
                } else {
                    updated[a.id] = { label: 'Ended', state: 'ended' };
                }
            });
            setTimers(updated);
    }, [auctions, clock]);

    // Payment deadline timers
    useEffect(() => {
            const updated = {};
            myWins.forEach(a => {
                if (!a.paymentDeadline) return;
                const diff = auctionDate(a.paymentDeadline) - new Date();
                updated[a.id] = diff <= 0 ? 'EXPIRED'
                    : `${Math.floor(diff / 60000)}:${String(Math.floor((diff % 60000) / 1000)).padStart(2,'0')}`;
            });
            setPaymentTimers(updated);
    }, [myWins, clock]);


    const getStatusLabel = (status) => {
        const map = {
            PENDING: 'Pending', ACCEPTED: 'Accepted', PICKED_UP: 'Picked up',
            IN_TRANSIT: 'In transit', DELIVERED: 'Delivered', CANCELLED: 'Cancelled'
        };
        return map[status] || status;
    };

    const getStatusColor = (status) => {
        if (['ACCEPTED','PICKED_UP','IN_TRANSIT'].includes(status)) return styles.statusBlue;
        if (status === 'DELIVERED') return styles.statusGreen;
        if (status === 'CANCELLED') return styles.statusGray;
        return styles.statusAmber;
    };

    const pendingDeliveries = deliveries.filter(d => !['DELIVERED','CANCELLED'].includes(d.status)).length;

    if (loading) return (
        <div className={styles.layout}>
            <Sidebar role={user?.role} />
            <div className={styles.main}>
                <div className={styles.loading}>Loading...</div>
            </div>
        </div>
    );

    return (
        <div className={styles.layout}>
            <Sidebar role={user?.role} />

            <div className={styles.main}>
                <TopBar />

                <div className={styles.content}>
                    <RunnerUpOffers offers={offers} refresh={fetchData} />
                    <div className={styles.center}>

                        {/* Hero */}
                        <div className={styles.hero}>
                            <div className={styles.heroText}>
                                <p className={styles.heroGreeting}>
                                    Good {getTimeOfDay()}, {user?.fullName?.split(' ')[0]}
                                </p>
                                <h1 className={styles.heroTitle}>
                                    Great finds are<br/>closer than you think.
                                </h1>
                                <p className={styles.heroSub}>
                                    Buy. Bid. Sell. Deliver. All in one place.
                                </p>
                                <button
                                    className={styles.heroBtn}
                                    onClick={() => navigate('/')}
                                >
                                    Browse Auctions →
                                </button>
                            </div>
                            <div className={styles.heroBadge}>
                                <span>Bids</span>
                                <span className={styles.heroBadgeLocal}>Local</span>
                            </div>
                        </div>

                        {/* Stats */}
                        <div className={styles.stats}>
                            {[
                                { icon: 'gavel', value: myActiveBids.filter(a => auctionState(a, clock) !== 'Closed').length, label: 'Active Bids', link: '/buyer/bids' },
                                { icon: 'trophy', value: myWins.length, label: 'Won Auctions', link: '/buyer/orders' },
                                { icon: 'package', value: pendingDeliveries, label: 'Orders', link: '/buyer/orders' },
                                { icon: 'heart', value: watchlistCount, label: 'Watchlist', link: '/buyer/watchlist' },
                            ].map(stat => (
                                <div key={stat.label} className={styles.statCard} onClick={() => navigate(stat.link)}>
                                    <span className={styles.statIcon}><Icon name={stat.icon} size={22} /></span>
                                    <div>
                                        <p className={styles.statValue}>{stat.value}</p>
                                        <p className={styles.statLabel}>{stat.label}</p>
                                    </div>
                                    <span className={styles.statArrow}>View →</span>
                                </div>
                            ))}
                        </div>

                        <div className={styles.grid}>
                            <div className={styles.gridLeft}>

                                {/* Active Bids */}
                                <div className={styles.section}>
                                    <div className={styles.sectionHead}>
                                        <h2 className={styles.sectionTitle}>Active Bids</h2>
                                        <button className={styles.viewAll} onClick={() => navigate('/buyer/bids')}>View all →</button>
                                    </div>
                                    {myActiveBids.filter(a => auctionState(a, clock) !== 'Closed').length === 0 ? (
                                        <p className={styles.empty}>No active bids right now.</p>
                                    ) : (
                                        myActiveBids.filter(a => auctionState(a, clock) !== 'Closed').slice(0, 5).map(auction => {
                                            const timer = timers[auction.id];
                                            const isLive = timer?.state === 'live';
                                            return (
                                                <div key={auction.id} className={styles.auctionRow}>
                                                    {auction.imageUrl ? (
                                                        <img src={auction.imageUrl} alt={auction.title} className={styles.auctionImg} />
                                                    ) : (
                                                        <div className={styles.auctionImgPlaceholder}><Icon name="package" size={30} /></div>
                                                    )}
                                                    <div className={styles.auctionInfo}>
                                                        <p className={styles.auctionTitle}>
                                                            <Link
                                                                to={`/buyer/auction/${auction.id}`}
                                                                style={{ color: 'inherit', textDecoration: 'none' }}
                                                            >
                                                                {auction.title}
                                                            </Link>
                                                        </p>
                                                        <p className={styles.auctionMeta}>
                                                            {auction.bidsCount || 0} bids
                                                            {auction.extended && <span className={styles.extendedBadge}> · Extended</span>}
                                                        </p>
                                                    </div>
                                                    <div className={styles.auctionRight}>
                                                        <p className={styles.auctionPrice}>R{auction.currentPrice?.toLocaleString()}</p>
                                                        {timer && (
                                                            <span className={`${styles.timerBadge} ${
                                                                timer.state === 'upcoming' ? styles.timerUpcoming :
                                                                timer.state === 'ended' ? styles.timerEnded :
                                                                styles.timerLive
                                                            }`}>
                                                                {timer.state === 'upcoming' ? `Starts ${timer.label}` : timer.label}
                                                            </span>
                                                        )}
                                                        <button
                                                            className={`${styles.bidBtn} ${!isLive ? styles.bidBtnDisabled : ''}`}
                                                            onClick={() => isLive && setSelectedAuction(auction)}
                                                            disabled={!isLive}
                                                        >
                                                            {timer?.state === 'upcoming' ? 'Upcoming' :
                                                             timer?.state === 'ended' ? 'Ended' : 'Bid'}
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>

                                {/* My Wins */}
                                {myWins.length > 0 && (
                                    <div className={styles.section}>
                                        <div className={styles.sectionHead}>
                                            <h2 className={styles.sectionTitle}>My Wins</h2>
                                            <button className={styles.viewAll} onClick={() => navigate('/buyer/bids')}>View all →</button>
                                        </div>
                                        {myWins.slice(0, 3).map(auction => {
                                            const payment = latestPayment(payments, auction);
                                            const delivery = deliveries.find(d => d.auctionId === auction.id);
                                            const paymentTimer = paymentTimers[auction.id];
                                            const canPay = canPayForAuction(auction, payment);

                                            return (
                                                <div key={auction.id} className={styles.auctionRow}>
                                                    {auction.imageUrl ? (
                                                        <img src={auction.imageUrl} alt={auction.title} className={styles.auctionImg} />
                                                    ) : (
                                                        <div className={styles.auctionImgPlaceholder}><Icon name="trophy" size={30} /></div>
                                                    )}
                                                    <div className={styles.auctionInfo}>
                                                        <p className={styles.auctionTitle}>{auction.title}</p>
                                                        <p className={styles.auctionMeta}>
                                                            R{auction.currentPrice?.toLocaleString()}
                                                        </p>
                                                        {canPay && (
                                                            <p className={styles.urgentText}>
                                                                <Icon name="clock" size={14} /> Pay within {paymentTimer || 'the payment deadline'}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className={styles.auctionRight}>
                                                        {canPay && (
                                                            <button
                                                                className={styles.payBtn}
                                                                onClick={() => navigate(`/payment/${auction.id}`)}
                                                            >
                                                                Pay Now
                                                            </button>
                                                        )}
                                                        {payment && payment.status !== 'PENDING' && (
                                                            <span className={`${styles.statusBadge} ${
                                                                payment.status === 'HELD' ? styles.statusBlue :
                                                                payment.status === 'RELEASED' ? styles.statusGreen :
                                                                styles.statusGray
                                                            }`}>
                                                                {payment.status === 'HELD' ? 'Payment Confirmed' :
                                                                 payment.status === 'RELEASED' ? 'Paid' :
                                                                 payment.status === 'REFUNDED' ? 'Refunded' : ''}
                                                            </span>
                                                        )}
                                                        {delivery && (
                                                            <span className={`${styles.statusBadge} ${getStatusColor(delivery.status)}`}>
                                                                {getStatusLabel(delivery.status)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Recommended for You */}
                                <div className={styles.section}>
                                    <div className={styles.sectionHead}>
                                        <h2 className={styles.sectionTitle}>Recommended for You</h2>
                                        <button className={styles.viewAll} onClick={() => navigate('/')}>View all →</button>
                                    </div>
                                    {auctions.length === 0 ? (
                                        <p className={styles.empty}>No recommendations yet.</p>
                                    ) : (
                                        <div className={styles.cardGrid}>
                                            {auctions.filter(a => auctionState(a, clock) !== 'Closed').slice(0, 4).map(auction => {
                                                const timer = timers[auction.id];
                                                return (
                                                    <div
                                                        key={'rec-' + auction.id}
                                                        className={styles.card}
                                                        onClick={() => navigate(`/buyer/auction/${auction.id}`)}
                                                    >
                                                        {auction.imageUrl ? (
                                                            <img src={auction.imageUrl} alt={auction.title} className={styles.cardImg} />
                                                        ) : (
                                                            <div className={styles.cardImgPlaceholder}><Icon name="package" size={30} /></div>
                                                        )}
                                                        <div className={styles.cardBody}>
                                                            <p className={styles.cardTitle}>
                                                                <Link
                                                                    to={`/buyer/auction/${auction.id}`}
                                                                    style={{ color: 'inherit', textDecoration: 'none' }}
                                                                    onClick={e => e.stopPropagation()}
                                                                >
                                                                    {auction.title}
                                                                </Link>
                                                            </p>
                                                            {auction.sellerName && (
                                                                <p className={styles.cardMeta}>by {auction.sellerName}</p>
                                                            )}
                                                            <p className={styles.cardPrice}>R{auction.currentPrice?.toLocaleString()}</p>
                                                            <p className={styles.cardMeta}>
                                                                {timer?.state === 'live' && <><Icon name="clock" size={12} /> {timer.label}</>}
                                                                {timer?.state === 'upcoming' && 'Upcoming'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                            </div>

                            {/* Right panel — desktop only */}
                            <div className={styles.gridRight}>

                                {/* Safe. Local. Reliable. */}
                                <div className={`${styles.rightCard} ${styles.rightCardDark}`}>
                                    <span className={styles.rightCardBigIcon}>🛵</span>
                                    <h3 className={styles.rightCardTitleLight}>Safe. Local. Reliable.</h3>
                                    <p className={styles.rightCardSubLight}>Get your items delivered by verified ConnSB drivers across South Africa.</p>
                                </div>

                                {/* Recent Activity */}
                                <div className={styles.rightCard}>
                                    <div className={styles.sectionHead}>
                                        <h3 className={styles.rightCardTitle}>Recent Activity</h3>
                                    </div>
                                    {recentActivity.length === 0 ? (
                                        <p className={styles.empty}>No recent activity.</p>
                                    ) : (
                                        recentActivity.map(item => (
                                            <div key={item.id} className={styles.activityRow}>
                                                <span className={styles.activityIcon}><Icon name={item.icon} size={18} /></span>
                                                <div className={styles.activityInfo}>
                                                    <p className={styles.activityText}>{item.text}</p>
                                                    <p className={styles.activitySub}>{item.sub}</p>
                                                </div>
                                                <span className={styles.activityTime}>{item.time}</span>
                                            </div>
                                        ))
                                    )}
                                </div>

                            </div>
                        </div>

                    </div>
                </div>

                <div style={{ height: '72px' }} />
            </div>

            <BottomNav role={user?.role} />

            {selectedAuction && (
                <BidModal
                    auction={selectedAuction}
                    onClose={() => setSelectedAuction(null)}
                    onBidPlaced={fetchData}
                />
            )}
        </div>
    );
}

function getTimeOfDay() {
    const h = new Date().getHours();
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    return 'evening';
}