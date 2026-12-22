import { applyBid, auctionDate, useAuctionSync, auctionState } from '../../utils/auctionLifecycle';
import { useEffect, useState, useCallback } from 'react';
import axiosInstance from '../../api/axiosInstance';
import { getAllPages } from '../../api/transactions';
import { useAuth } from '../../context/AuthContext';
import useLoginGate from '../../utils/useLoginGate';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import BidModal from '../../components/BidModal';
import BuyNowListings from './BuyNowListings';
import AllListings from './AllListings';
import LocationBar from '../../components/LocationBar';
import styles from './BuyerBrowse.module.css';
import buyNowStyles from './BuyNowListings.module.css';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../../components/Icon';

const SORT_OPTIONS = [
    { value: 'ending', label: 'Ending soonest' },
    { value: 'newest', label: 'Newest first' },
    { value: 'price_asc', label: 'Price: Low to high' },
    { value: 'price_desc', label: 'Price: High to low' },
    { value: 'bids', label: 'Most bids' },
];

export default function BuyerBrowse() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    // Home shows everything. Links such as /?mode=buy-now open one tab.
    const [mode, setMode] = useState(() => {
        const wanted = searchParams.get('mode');
        if (wanted === 'buy-now') return 'buyNow';
        if (wanted === 'auctions') return 'auctions';
        return 'all';
    });
    const [watchlisted, setWatchlisted] = useState({});
    const { user } = useAuth();
    const requireLogin = useLoginGate();
    const [auctions, setAuctions] = useState([]);
    const [filtered, setFiltered] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedAuction, setSelectedAuction] = useState(null);
    const [timers, setTimers] = useState({});
    const [sort, setSort] = useState('ending');
    const [minPrice, setMinPrice] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const [showFilters, setShowFilters] = useState(false);

    // The search text lives in the address (?q=). The top bar writes it, this page reads it.
    const search = searchParams.get('q') || '';

    const fetchData = useCallback(async () => {
        try {
            const res = await getAllPages('/api/auctions', { activeOnly: true });
            setAuctions(res.data.filter(a => auctionState(a) !== 'Closed'));
        } catch (err) {
            console.error('Failed to fetch auctions', err);
        } finally {
            setLoading(false);
        }
    }, []);

    // WebSocket for live price updates
    const clock = useAuctionSync(fetchData, true, bid => { setAuctions(prev => applyBid(prev, bid)); });

    // Hearts start filled for items that are already saved.
    useEffect(() => {
        if (!user) return; // visitors have no watchlist
        axiosInstance.get('/api/watchlist')
            .then(res => {
                const saved = {};
                (Array.isArray(res.data) ? res.data : []).forEach(a => { saved[a.id] = true; });
                setWatchlisted(saved);
            })
            .catch(err => console.error('Failed to load watchlist', err));
    }, [user]);

    // Apply filters and sort
    useEffect(() => {
        let result = auctions.filter(a => auctionState(a, clock) !== 'Closed');

        // Search
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            result = result.filter(a =>
                a.title?.toLowerCase().includes(q) ||
                a.description?.toLowerCase().includes(q) ||
                a.sellerName?.toLowerCase().includes(q)
            );
        }

        // Price filter
        if (minPrice) result = result.filter(a => a.currentPrice >= parseFloat(minPrice));
        if (maxPrice) result = result.filter(a => a.currentPrice <= parseFloat(maxPrice));

        // Sort
        switch (sort) {
            case 'ending':
                result.sort((a, b) => auctionDate(a.endTime) - auctionDate(b.endTime));
                break;
            case 'newest':
                result.sort((a, b) => auctionDate(b.startTime) - auctionDate(a.startTime));
                break;
            case 'price_asc':
                result.sort((a, b) => a.currentPrice - b.currentPrice);
                break;
            case 'price_desc':
                result.sort((a, b) => b.currentPrice - a.currentPrice);
                break;
            default:
                break;
        }

        setFiltered(result);
    }, [clock, auctions, search, sort, minPrice, maxPrice]);


    const toggleWatchlist = async (e, auctionId) => {
        e.stopPropagation();
        if (!requireLogin()) return;
        try {
            if (watchlisted[auctionId]) {
                await axiosInstance.delete(`/api/watchlist/${auctionId}`);
                setWatchlisted(prev => ({ ...prev, [auctionId]: false }));
            } else {
                await axiosInstance.post(`/api/watchlist/${auctionId}`);
                setWatchlisted(prev => ({ ...prev, [auctionId]: true }));
            }
        } catch (err) {
            console.error('Watchlist toggle failed', err);
        }
    };

    // Countdown timers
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
                    updated[a.id] = {
                        label: h > 0 ? `${h}h ${m}m` : `${m}:${String(s).padStart(2, '0')}`,
                        state: 'upcoming'
                    };
                } else if (now >= start && now < end) {
                    const diff = end - now;
                    const h = Math.floor(diff / 3600000);
                    const m = Math.floor((diff % 3600000) / 60000);
                    const s = Math.floor((diff % 60000) / 1000);
                    updated[a.id] = {
                        label: h > 0 ? `${h}h ${m}m` : `${m}:${String(s).padStart(2, '0')}`,
                        state: 'live'
                    };
                } else {
                    updated[a.id] = { label: 'Ended', state: 'ended' };
                }
            });
            setTimers(updated);
    }, [auctions, clock]);

    const clearFilters = () => {
        const next = new URLSearchParams(searchParams);
        next.delete('q');
        setSearchParams(next, { replace: true });
        setMinPrice('');
        setMaxPrice('');
        setSort('ending');
    };

    const hasFilters = search || minPrice || maxPrice || sort !== 'ending';

    return (
        <div className={styles.layout}>
            <Sidebar role={user?.role} />

            <div className={styles.main}>
                <TopBar />

                <div className={styles.content}>

                    <LocationBar />

                    {/* All | Auctions | Buy Now */}
                    <div
                        className={buyNowStyles.modeTabs}
                        role="tablist"
                        aria-label="Browse by sale type"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'all'}
                            className={`${buyNowStyles.modeTab} ${mode === 'all' ? buyNowStyles.modeTabActive : ''}`}
                            onClick={() => setMode('all')}
                        >
                            All
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'auctions'}
                            className={`${buyNowStyles.modeTab} ${mode === 'auctions' ? buyNowStyles.modeTabActive : ''}`}
                            onClick={() => setMode('auctions')}
                        >
                            Auctions
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mode === 'buyNow'}
                            className={`${buyNowStyles.modeTab} ${mode === 'buyNow' ? buyNowStyles.modeTabActive : ''}`}
                            onClick={() => setMode('buyNow')}
                        >
                            Buy Now
                        </button>
                    </div>

                    {mode === 'buyNow' ? null : mode === 'all' ? (
                        loading ? <div className={styles.loading}>Loading...</div> : (
                            <AllListings
                                auctions={auctions.filter(a => auctionState(a, clock) !== 'Closed')}
                                timers={timers}
                                watchlisted={watchlisted}
                                onToggleWatch={toggleWatchlist}
                                onBid={setSelectedAuction}
                                search={search}
                            />
                        )
                    ) : loading ? (
                        <div className={styles.loading}>Loading auctions...</div>
                    ) : (
                        <>
                            {/* Page header */}
                            <div className={styles.pageHeader}>
                                <div>
                                    <h1 className={styles.pageTitle}>Browse auctions</h1>
                                    <p className={styles.pageSubtitle}>
                                        {filtered.length} auction{filtered.length !== 1 ? 's' : ''} available
                                        {search.trim() && <> for “{search.trim()}”</>}
                                    </p>
                                </div>
                                <button
                                    className={`${styles.filterToggle} ${showFilters ? styles.filterToggleActive : ''}`}
                                    onClick={() => setShowFilters(!showFilters)}
                                >
                                    <Icon name="filter" size={16} /> Filters {hasFilters && <span className={styles.filterDot} />}
                                </button>
                            </div>

                            {/* Filter bar */}
                            {showFilters && (
                                <div className={styles.filterBar}>
                                    <div className={styles.filterGroup}>
                                        <label className={styles.filterLabel}>Sort by</label>
                                        <select
                                            className={styles.filterSelect}
                                            value={sort}
                                            onChange={e => setSort(e.target.value)}
                                        >
                                            {SORT_OPTIONS.map(o => (
                                                <option key={o.value} value={o.value}>{o.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className={styles.filterGroup}>
                                        <label className={styles.filterLabel}>Min price (R)</label>
                                        <input
                                            type="number"
                                            className={styles.filterInput}
                                            placeholder="0"
                                            value={minPrice}
                                            onChange={e => setMinPrice(e.target.value)}
                                        />
                                    </div>

                                    <div className={styles.filterGroup}>
                                        <label className={styles.filterLabel}>Max price (R)</label>
                                        <input
                                            type="number"
                                            className={styles.filterInput}
                                            placeholder="Any"
                                            value={maxPrice}
                                            onChange={e => setMaxPrice(e.target.value)}
                                        />
                                    </div>

                                    {hasFilters && (
                                        <button className={styles.clearBtn} onClick={clearFilters}>
                                            Clear all
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Auction grid */}
                            {filtered.length === 0 ? (
                                <div className={styles.emptyState}>
                                    <div className={styles.emptyIcon}><Icon name="search" size={44} /></div>
                                    <h3 className={styles.emptyTitle}>No auctions found</h3>
                                    <p className={styles.emptySub}>
                                        {hasFilters
                                            ? 'Try adjusting your filters or search term.'
                                            : 'No live auctions right now. Check back soon.'}
                                    </p>
                                    {hasFilters && (
                                        <button className={styles.clearBtn} onClick={clearFilters}>
                                            Clear filters
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className={styles.grid}>
                                    {filtered.map(auction => {
                                        const timer = timers[auction.id];
                                        const isLive = timer?.state === 'live';

                                        return (
                                            <div key={auction.id} className={styles.card}>
                                                {/* Image */}
                                                <div
                                                    className={styles.cardImageWrap}
                                                    style={{ cursor: 'pointer' }}
                                                    onClick={() => navigate(`/buyer/auction/${auction.id}`)}
                                                >
                                                    {auction.imageUrl ? (
                                                        <img
                                                            src={auction.imageUrl}
                                                            alt={auction.title}
                                                            className={styles.cardImage}
                                                        />
                                                    ) : (
                                                        <div className={styles.cardImagePlaceholder}>
                                                            <span><Icon name="package" size={34} /></span>
                                                        </div>
                                                    )}
                                                    {/* Timer badge */}
                                                    {timer && (
                                                        <span className={`${styles.timerBadge} ${
                                                            timer.state === 'upcoming' ? styles.timerUpcoming :
                                                            timer.state === 'ended'   ? styles.timerEnded :
                                                            styles.timerLive
                                                        }`}>
                                                            {timer.state === 'live' && (<><Icon name="clock" size={12} />{' '}</>)}
                                                            {timer.state === 'upcoming' ? `Starts ${timer.label}` : timer.label}
                                                        </span>
                                                    )}
                                                    {/* Extended badge */}
                                                    {auction.extended && (
                                                        <span className={styles.extendedBadge}>+Extended</span>
                                                    )}
                                                    {/* Watchlist button */}
                                                    <button
                                                        className={styles.wishlistBtn}
                                                        onClick={(e) => toggleWatchlist(e, auction.id)}
                                                        title={watchlisted[auction.id] ? 'Remove from watchlist' : 'Add to watchlist'}
                                                    >
                                                        <Icon name="heart" size={18} fill={Boolean(watchlisted[auction.id])} />
                                                    </button>
                                                </div>

                                                {/* Card body */}
                                                <div className={styles.cardBody}>
                                                    <h3 className={styles.cardTitle}>
                                                        <Link
                                                            to={`/buyer/auction/${auction.id}`}
                                                            style={{ color: 'inherit', textDecoration: 'none' }}
                                                        >
                                                            {auction.title}
                                                        </Link>
                                                    </h3>
                                                    {auction.sellerName && (
                                                        <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 6px' }}>
                                                            by {auction.sellerName}{auction.sellerVerified ? ' ✓' : ''}
                                                        </p>
                                                    )}
                                                    <p className={styles.cardDesc}>{auction.description}</p>

                                                    <div className={styles.cardFooter}>
                                                        <div>
                                                            <p className={styles.cardPriceLabel}>Current bid</p>
                                                            <p className={styles.cardPrice}>
                                                                R{auction.currentPrice?.toLocaleString()}
                                                            </p>
                                                        </div>
                                                        <button
                                                            className={`${styles.bidBtn} ${!isLive ? styles.bidBtnDisabled : ''}`}
                                                            onClick={() => isLive && requireLogin() && setSelectedAuction(auction)}
                                                            disabled={!isLive}
                                                        >
                                                            {timer?.state === 'upcoming' ? 'Upcoming' :
                                                             timer?.state === 'ended'   ? 'Ended' : 'Place bid'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}

                    {mode === 'buyNow' && <BuyNowListings search={search} />}

                    <Footer />
                    <div style={{ height: '72px' }} />
                </div>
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