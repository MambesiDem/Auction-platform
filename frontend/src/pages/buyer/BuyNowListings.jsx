import { useEffect, useMemo, useRef, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import browse from './BuyerBrowse.module.css';
import styles from './BuyNowListings.module.css';
import { Link, useNavigate } from 'react-router-dom';
import AddToCartButton from '../../components/AddToCartButton';
import Icon from '../../components/Icon';

const PAGE_SIZE = 24;
const LOW_STOCK = 5;

const CONDITION_LABELS = {
    NEW: 'New',
    LIKE_NEW: 'Like new',
    GOOD: 'Good',
    FAIR: 'Fair',
};

const conditionLabel = (value) => CONDITION_LABELS[value] || value;

const rand = (value) =>
    `R${Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

// Works whether the server sends totalPages at the top level or inside "page".
const pageCount = (data) => data?.totalPages ?? data?.page?.totalPages ?? 1;

export default function BuyNowListings({ search }) {
    const navigate = useNavigate();
    const [listings, setListings] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const [category, setCategory] = useState('All');
    const [sort, setSort] = useState('newest');
    const [reloadKey, setReloadKey] = useState(0);
    const loadedOnce = useRef(false);

    const reload = () => setReloadKey(current => current + 1);

    // Load the first page. Reloads after a purchase keep the grid on screen.
    useEffect(() => {
        const controller = new AbortController();

        async function loadFirstPage() {
            if (!loadedOnce.current) setLoading(true);
            setError('');

            try {
                const response = await axiosInstance.get('/api/product-listings', {
                    params: { page: 0, size: PAGE_SIZE },
                    signal: controller.signal,
                });

                if (controller.signal.aborted) return;

                setListings(response.data.content || []);
                setPage(0);
                setHasMore(pageCount(response.data) > 1);
                loadedOnce.current = true;
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(
                        err.response?.data?.message ||
                        'Could not load Buy Now listings. Please try again.'
                    );
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        loadFirstPage();

        return () => controller.abort();
    }, [reloadKey]);

    const loadMore = async () => {
        if (loadingMore) return;

        setLoadingMore(true);
        setError('');

        try {
            const next = page + 1;
            const response = await axiosInstance.get('/api/product-listings', {
                params: { page: next, size: PAGE_SIZE },
            });

            setListings(current => {
                const seen = new Set(current.map(item => item.id));
                return [
                    ...current,
                    ...(response.data.content || []).filter(item => !seen.has(item.id)),
                ];
            });
            setPage(next);
            setHasMore(next + 1 < pageCount(response.data));
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Could not load more listings. Please try again.'
            );
        } finally {
            setLoadingMore(false);
        }
    };

    // Category pills come from the real listings, so every pill filters something.
    const categories = useMemo(() => {
        const seen = new Map();
        listings.forEach(item => {
            const name = (item.category || '').trim();
            if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
        });
        return ['All', ...Array.from(seen.values()).sort((a, b) => a.localeCompare(b))];
    }, [listings]);

    const activeCategory = categories.some(
        name => name.toLowerCase() === category.toLowerCase()
    ) ? category : 'All';

    const visible = useMemo(() => {
        const query = (search || '').trim().toLowerCase();
        const wanted = activeCategory.toLowerCase();

        const result = listings.filter(item => {
            if (
                activeCategory !== 'All' &&
                (item.category || '').trim().toLowerCase() !== wanted
            ) {
                return false;
            }
            if (!query) return true;
            return [item.title, item.description, item.category, item.sellerName].some(
                value => (value || '').toLowerCase().includes(query)
            );
        });

        // "newest" keeps the order the server sends (newest first).
        if (sort === 'price_asc') {
            result.sort((a, b) => Number(a.unitPrice) - Number(b.unitPrice));
        } else if (sort === 'price_desc') {
            result.sort((a, b) => Number(b.unitPrice) - Number(a.unitPrice));
        }

        return result;
    }, [listings, search, activeCategory, sort]);

    if (loading) {
        return <div className={browse.loading}>Loading Buy Now listings...</div>;
    }

    return (
        <>
            <div className={browse.pageHeader}>
                <div>
                    <h1 className={browse.pageTitle}>Buy Now</h1>
                    <p className={browse.pageSubtitle}>
                        {visible.length} item{visible.length !== 1 ? 's' : ''} available
                        {hasMore ? ' so far' : ''} · Pay the listed price, no bidding
                    </p>
                </div>

                <div className={browse.filterGroup}>
                    <label className={browse.filterLabel} htmlFor="buy-now-sort">
                        Sort by
                    </label>
                    <select
                        id="buy-now-sort"
                        className={browse.filterSelect}
                        value={sort}
                        onChange={event => setSort(event.target.value)}
                    >
                        <option value="newest">Newest first</option>
                        <option value="price_asc">Price: Low to high</option>
                        <option value="price_desc">Price: High to low</option>
                    </select>
                </div>
            </div>

            {error && (
                <div className={styles.errorBox} role="alert">
                    <span>{error}</span>
                    <button type="button" className={styles.secondaryBtn} onClick={reload}>
                        Try again
                    </button>
                </div>
            )}

            {categories.length > 1 && (
                <div className={browse.categories}>
                    {categories.map(name => (
                        <button
                            key={name}
                            type="button"
                            className={`${browse.catPill} ${activeCategory === name ? browse.catPillActive : ''}`}
                            onClick={() => setCategory(name)}
                        >
                            {name}
                        </button>
                    ))}
                </div>
            )}

            {visible.length === 0 ? (
                !error && (
                    <div className={browse.emptyState}>
                        <div className={browse.emptyIcon}><Icon name="cart" size={44} /></div>
                        <h3 className={browse.emptyTitle}>
                            {listings.length === 0
                                ? 'No Buy Now listings yet'
                                : 'No items match your search'}
                        </h3>
                        <p className={browse.emptySub}>
                            {listings.length === 0
                                ? 'Sellers publish Buy Now listings here. Check back soon.'
                                : 'Try a different search term or category.'}
                        </p>
                        {activeCategory !== 'All' && (
                            <button
                                type="button"
                                className={browse.clearBtn}
                                onClick={() => setCategory('All')}
                            >
                                Show all categories
                            </button>
                        )}
                    </div>
                )
            ) : (
                <div className={browse.grid}>
                    {visible.map(item => {
                        const soldOut = item.stockQuantity < 1;
                        const low = !soldOut && item.stockQuantity <= LOW_STOCK;

                        return (
                            <div key={item.id} className={browse.card}>
                                <div
                                    className={browse.cardImageWrap}
                                    style={{ cursor: 'pointer' }}
                                    onClick={() => navigate(`/buyer/item/${item.id}`)}
                                >
                                    {item.imageUrl ? (
                                        <img
                                            src={item.imageUrl}
                                            alt={item.title}
                                            className={browse.cardImage}
                                        />
                                    ) : (
                                        <div className={browse.cardImagePlaceholder}>
                                            <span><Icon name="package" size={34} /></span>
                                        </div>
                                    )}
                                    <span className={styles.badgeCondition}>
                                        {conditionLabel(item.condition)}
                                    </span>
                                    <span
                                        className={`${styles.badgeStock} ${soldOut ? styles.badgeSoldOut : low ? styles.badgeLow : ''}`}
                                    >
                                        {soldOut
                                            ? 'Sold out'
                                            : low
                                                ? `Only ${item.stockQuantity} left`
                                                : `${item.stockQuantity} available`}
                                    </span>
                                </div>

                                <div className={browse.cardBody}>
                                    <p className={styles.cardCategory}>{item.category}</p>
                                    <h3 className={browse.cardTitle}>
                                        <Link
                                            to={`/buyer/item/${item.id}`}
                                            style={{ color: 'inherit', textDecoration: 'none' }}
                                        >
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
                                        <AddToCartButton
                                            listingId={item.id}
                                            stock={item.stockQuantity}
                                            className={browse.bidBtn}
                                            disabledClassName={browse.bidBtnDisabled}
                                        />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {hasMore && (
                <div className={styles.loadMoreWrap}>
                    <button
                        type="button"
                        className={styles.secondaryBtn}
                        onClick={loadMore}
                        disabled={loadingMore}
                    >
                        {loadingMore ? 'Loading...' : 'Load more'}
                    </button>
                </div>
            )}
        </>
    );
}
