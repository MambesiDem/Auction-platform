import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import useLoginGate from '../../utils/useLoginGate';
import { auctionDate } from '../../utils/auctionLifecycle';
import { BuyDialog } from './BuyNowListings';
import browse from './BuyerBrowse.module.css';
import styles from './BuyNowListings.module.css';

const PAGE_SIZE = 24;
const LOW_STOCK = 5;

const SORT_OPTIONS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'ending', label: 'Ending soonest' },
    { value: 'price_asc', label: 'Price: Low to high' },
    { value: 'price_desc', label: 'Price: High to low' },
    { value: 'bids', label: 'Most bids' },
];

const rand = (value) =>
    `R${Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const pageCount = (data) => data?.totalPages ?? data?.page?.totalPages ?? 1;

/**
 * The "All" tab: auctions and Buy Now items together in one grid, with one set of filters.
 * Each card says which kind it is and keeps its own action (Place bid or Buy now).
 */
export default function AllListings({
    auctions, timers, watchlisted, onToggleWatch, onBid, search,
}) {
    const navigate = useNavigate();
    const requireLogin = useLoginGate();

    const [buyNow, setBuyNow] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const loadedOnce = useRef(false);
    const [selected, setSelected] = useState(null);

    const [sort, setSort] = useState('newest');
    const [minPrice, setMinPrice] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const [category, setCategory] = useState('All');
    const [showFilters, setShowFilters] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        (async () => {
            if (!loadedOnce.current) setLoading(true);
            setError('');
            try {
                const res = await axiosInstance.get('/api/product-listings', {
                    params: { page: 0, size: PAGE_SIZE },
                    signal: controller.signal,
                });
                if (controller.signal.aborted) return;
                setBuyNow(res.data.content || []);
                setPage(0);
                setHasMore(pageCount(res.data) > 1);
                loadedOnce.current = true;
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(err.response?.data?.message || 'Could not load Buy Now items. Please try again.');
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [reloadKey]);

    const loadMore = async () => {
        if (loadingMore) return;
        setLoadingMore(true);
        try {
            const next = page + 1;
            const res = await axiosInstance.get('/api/product-listings', {
                params: { page: next, size: PAGE_SIZE },
            });
            setBuyNow(current => {
                const seen = new Set(current.map(item => item.id));
                return [...current, ...(res.data.content || []).filter(item => !seen.has(item.id))];
            });
            setPage(next);
            setHasMore(next + 1 < pageCount(res.data));
        } catch (err) {
            setError(err.response?.data?.message || 'Could not load more items. Please try again.');
        } finally {
            setLoadingMore(false);
        }
    };

    // One list of both kinds. Every entry carries what the filters need.
    const everything = useMemo(() => {
        const a = auctions.map(item => ({
            kind: 'auction', key: `a-${item.id}`, item,
            title: item.title, description: item.description, seller: item.sellerName,
            category: item.category, price: Number(item.currentPrice),
            created: auctionDate(item.startTime)?.getTime() || 0,
            ends: auctionDate(item.endTime)?.getTime() || Infinity,
            bids: item.bidCount || 0,
        }));
        const b = buyNow.map((item, index) => ({
            kind: 'buyNow', key: `b-${item.id}`, item,
            title: item.title, description: item.description, seller: item.sellerName,
            category: item.category, price: Number(item.unitPrice),
            // The server sends Buy Now items newest first, so earlier means newer.
            created: item.createdAt ? new Date(item.createdAt).getTime() : -index,
            ends: Infinity, bids: 0,
        }));
        return [...a, ...b];
    }, [auctions, buyNow]);

    const categories = useMemo(() => {
        const seen = new Map();
        everything.forEach(e => {
            const name = (e.category || '').trim();
            if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
        });
        return ['All', ...Array.from(seen.values()).sort((x, y) => x.localeCompare(y))];
    }, [everything]);

    const activeCategory = categories.some(n => n.toLowerCase() === category.toLowerCase()) ? category : 'All';

    const visible = useMemo(() => {
        const q = (search || '').trim().toLowerCase();
        const min = minPrice === '' ? null : parseFloat(minPrice);
        const max = maxPrice === '' ? null : parseFloat(maxPrice);
        const result = everything.filter(e => {
            if (activeCategory !== 'All' && (e.category || '').trim().toLowerCase() !== activeCategory.toLowerCase()) return false;
            if (min !== null && e.price < min) return false;
            if (max !== null && e.price > max) return false;
            if (!q) return true;
            return [e.title, e.description, e.category, e.seller].some(v => (v || '').toLowerCase().includes(q));
        });
        switch (sort) {
            case 'ending':
                // Auctions by end time first, then fixed-price items, newest first.
                result.sort((x, y) => (x.ends - y.ends) || (y.created - x.created));
                break;
            case 'price_asc': result.sort((x, y) => x.price - y.price); break;
            case 'price_desc': result.sort((x, y) => y.price - x.price); break;
            case 'bids': result.sort((x, y) => y.bids - x.bids); break;
            default: result.sort((x, y) => y.created - x.created); break;
        }
        return result;
    }, [everything, search, minPrice, maxPrice, activeCategory, sort]);

    const hasFilters = minPrice || maxPrice || sort !== 'newest' || activeCategory !== 'All';
    const clearFilters = () => {
        setMinPrice(''); setMaxPrice(''); setSort('newest'); setCategory('All');
    };

    const dialogListing = selected ? buyNow.find(i => i.id === selected.id) || selected : null;

    if (loading) return <div className={browse.loading}>Loading...</div>;

    return (
        <>
            <div className={browse.pageHeader}>
                <div>
                    <h1 className={browse.pageTitle}>Browse</h1>
                    <p className={browse.pageSubtitle}>
                        {visible.length} item{visible.length !== 1 ? 's' : ''} available
                        {hasMore ? ' so far' : ''}
                        {search.trim() && <> for “{search.trim()}”</>}
                    </p>
                </div>
                <button
                    className={`${browse.filterToggle} ${showFilters ? browse.filterToggleActive : ''}`}
                    onClick={() => setShowFilters(!showFilters)}
                >
                    🎛 Filters {hasFilters && <span className={browse.filterDot} />}
                </button>
            </div>

            {showFilters && (
                <div className={browse.filterBar}>
                    <div className={browse.filterGroup}>
                        <label className={browse.filterLabel} htmlFor="all-sort">Sort by</label>
                        <select id="all-sort" className={browse.filterSelect} value={sort}
                                onChange={e => setSort(e.target.value)}>
                            {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                    </div>
                    <div className={browse.filterGroup}>
                        <label className={browse.filterLabel}>Min price (R)</label>
                        <input type="number" className={browse.filterInput} placeholder="0"
                               value={minPrice} onChange={e => setMinPrice(e.target.value)} />
                    </div>
                    <div className={browse.filterGroup}>
                        <label className={browse.filterLabel}>Max price (R)</label>
                        <input type="number" className={browse.filterInput} placeholder="Any"
                               value={maxPrice} onChange={e => setMaxPrice(e.target.value)} />
                    </div>
                    {hasFilters && (
                        <button className={browse.clearBtn} onClick={clearFilters}>Clear all</button>
                    )}
                </div>
            )}

            {error && (
                <div className={styles.errorBox} role="alert">
                    <span>{error}</span>
                    <button type="button" className={styles.secondaryBtn} onClick={() => setReloadKey(k => k + 1)}>
                        Try again
                    </button>
                </div>
            )}

            {categories.length > 1 && (
                <div className={browse.categories}>
                    {categories.map(name => (
                        <button key={name} type="button"
                                className={`${browse.catPill} ${activeCategory === name ? browse.catPillActive : ''}`}
                                onClick={() => setCategory(name)}>
                            {name}
                        </button>
                    ))}
                </div>
            )}

            {visible.length === 0 ? (
                !error && (
                    <div className={browse.emptyState}>
                        <div className={browse.emptyIcon}>🔍</div>
                        <h3 className={browse.emptyTitle}>Nothing found</h3>
                        <p className={browse.emptySub}>
                            {hasFilters || search.trim()
                                ? 'Try adjusting your filters or search term.'
                                : 'Nothing is for sale right now. Check back soon.'}
                        </p>
                        {hasFilters && (
                            <button className={browse.clearBtn} onClick={clearFilters}>Clear filters</button>
                        )}
                    </div>
                )
            ) : (
                <div className={browse.grid}>
                    {visible.map(e => e.kind === 'auction'
                        ? <AuctionCard key={e.key} auction={e.item} timer={timers[e.item.id]}
                                       saved={watchlisted[e.item.id]} onToggleWatch={onToggleWatch}
                                       onBid={() => requireLogin() && onBid(e.item)} navigate={navigate} />
                        : <BuyNowCard key={e.key} item={e.item} navigate={navigate}
                                      onBuy={() => requireLogin() && setSelected(e.item)} />
                    )}
                </div>
            )}

            {hasMore && (
                <div className={styles.loadMoreWrap}>
                    <button type="button" className={styles.secondaryBtn} onClick={loadMore} disabled={loadingMore}>
                        {loadingMore ? 'Loading...' : 'Load more'}
                    </button>
                </div>
            )}

            {dialogListing && (
                <BuyDialog
                    key={dialogListing.id}
                    listing={dialogListing}
                    onClose={() => setSelected(null)}
                    onChanged={() => setReloadKey(k => k + 1)}
                />
            )}
        </>
    );
}

function AuctionCard({ auction, timer, saved, onToggleWatch, onBid, navigate }) {
    const isLive = timer?.state === 'live';
    return (
        <div className={browse.card}>
            <div className={browse.cardImageWrap} style={{ cursor: 'pointer' }}
                 onClick={() => navigate(`/buyer/auction/${auction.id}`)}>
                {auction.imageUrl
                    ? <img src={auction.imageUrl} alt={auction.title} className={browse.cardImage} />
                    : <div className={browse.cardImagePlaceholder}><span>📦</span></div>}
                {timer && (
                    <span className={`${browse.timerBadge} ${
                        timer.state === 'upcoming' ? browse.timerUpcoming :
                        timer.state === 'ended' ? browse.timerEnded : browse.timerLive}`}>
                        {timer.state === 'live' && '⏱ '}
                        {timer.state === 'upcoming' ? `Starts ${timer.label}` : timer.label}
                    </span>
                )}
                {auction.extended && <span className={browse.extendedBadge}>+Extended</span>}
                <button className={browse.wishlistBtn} onClick={e => onToggleWatch(e, auction.id)}
                        title={saved ? 'Remove from watchlist' : 'Add to watchlist'}>
                    {saved ? '❤️' : '♡'}
                </button>
            </div>
            <div className={browse.cardBody}>
                <p className={styles.cardCategory}>Auction{auction.category ? ` · ${auction.category}` : ''}</p>
                <h3 className={browse.cardTitle}>
                    <Link to={`/buyer/auction/${auction.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                        {auction.title}
                    </Link>
                </h3>
                {auction.sellerName && (
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 6px' }}>
                        by {auction.sellerName}{auction.sellerVerified ? ' ✓' : ''}
                    </p>
                )}
                <p className={browse.cardDesc}>{auction.description}</p>
                <div className={browse.cardFooter}>
                    <div>
                        <p className={browse.cardPriceLabel}>Current bid</p>
                        <p className={browse.cardPrice}>R{auction.currentPrice?.toLocaleString()}</p>
                    </div>
                    <button className={`${browse.bidBtn} ${!isLive ? browse.bidBtnDisabled : ''}`}
                            onClick={() => isLive && onBid()} disabled={!isLive}>
                        {timer?.state === 'upcoming' ? 'Upcoming' : timer?.state === 'ended' ? 'Ended' : 'Place bid'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function BuyNowCard({ item, navigate, onBuy }) {
    const soldOut = item.stockQuantity < 1;
    const low = !soldOut && item.stockQuantity <= LOW_STOCK;
    return (
        <div className={browse.card}>
            <div className={browse.cardImageWrap} style={{ cursor: 'pointer' }}
                 onClick={() => navigate(`/buyer/item/${item.id}`)}>
                {item.imageUrl
                    ? <img src={item.imageUrl} alt={item.title} className={browse.cardImage} />
                    : <div className={browse.cardImagePlaceholder}><span>📦</span></div>}
                <span className={`${styles.badgeStock} ${soldOut ? styles.badgeSoldOut : low ? styles.badgeLow : ''}`}>
                    {soldOut ? 'Sold out' : low ? `Only ${item.stockQuantity} left` : `${item.stockQuantity} available`}
                </span>
            </div>
            <div className={browse.cardBody}>
                <p className={styles.cardCategory}>Buy now{item.category ? ` · ${item.category}` : ''}</p>
                <h3 className={browse.cardTitle}>
                    <Link to={`/buyer/item/${item.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                        {item.title}
                    </Link>
                </h3>
                {item.sellerName && (
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '0 0 6px' }}>
                        by {item.sellerName}{item.sellerVerified ? ' ✓' : ''}
                    </p>
                )}
                <p className={browse.cardDesc}>{item.description}</p>
                <div className={browse.cardFooter}>
                    <div>
                        <p className={browse.cardPriceLabel}>Price</p>
                        <p className={browse.cardPrice}>{rand(item.unitPrice)}</p>
                    </div>
                    <button type="button" className={`${browse.bidBtn} ${soldOut ? browse.bidBtnDisabled : ''}`}
                            disabled={soldOut} onClick={onBuy}>
                        {soldOut ? 'Sold out' : 'Buy now'}
                    </button>
                </div>
            </div>
        </div>
    );
}
