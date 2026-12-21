import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import ItemShell from './ItemShell';
import styles from './StoresDirectory.module.css';
import Icon from '../../components/Icon';

const PAGE_SIZE = 24;

const TYPE_LABELS = {
    INDIVIDUAL: 'Individual',
    INFORMAL_BUSINESS: 'Small business',
    REGISTERED_BUSINESS: 'Registered business',
};

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function StoresDirectory() {
    const [input, setInput] = useState('');
    const [q, setQ] = useState('');
    const [stores, setStores] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const latest = useRef(0);

    // Wait a moment after typing before searching.
    useEffect(() => {
        const timer = setTimeout(() => setQ(input.trim()), 300);
        return () => clearTimeout(timer);
    }, [input]);

    const load = useCallback(async (nextPage, replace) => {
        const ticket = ++latest.current;
        if (replace) setLoading(true); else setLoadingMore(true);
        setError('');
        try {
            const res = await axiosInstance.get('/api/public/sellers', {
                params: { q: q || undefined, page: nextPage, size: PAGE_SIZE },
            });
            if (ticket !== latest.current) return; // a newer search replaced this one
            const data = res.data;
            setStores(prev => (replace ? data.items : [...prev, ...data.items]));
            setTotal(data.total);
            setPage(data.page);
            setHasMore(data.hasMore);
        } catch (err) {
            if (ticket !== latest.current) return;
            setError(err.response?.data?.message || 'Could not load stores.');
        } finally {
            if (ticket === latest.current) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, [q]);

    useEffect(() => { load(0, true); }, [load]);

    return (
        <ItemShell>
            <div className={styles.wrap}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Stores</h1>
                        <p className={styles.subtitle}>
                            {loading ? 'Loading...' : `${plural(total, 'store')}${q ? ` for “${q}”` : ''}`}
                        </p>
                    </div>
                    <input
                        className={styles.search}
                        type="search"
                        placeholder="Search stores by name"
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        aria-label="Search stores by name"
                    />
                </div>

                {error && <div className={styles.error}>{error}</div>}

                {!loading && !error && stores.length === 0 && (
                    <div className={styles.empty}>
                        <div className={styles.emptyIcon}><Icon name="store" size={44} /></div>
                        <h3 className={styles.emptyTitle}>No stores found</h3>
                        <p className={styles.emptySub}>
                            {q ? 'Try a different name.' : 'No stores are open yet. Check back soon.'}
                        </p>
                    </div>
                )}

                <div className={styles.grid}>
                    {stores.map(store => (
                        <Link key={store.id} to={`/buyer/seller/${store.slug}`} className={styles.card}>
                            <div className={styles.avatar}>
                                {store.logoUrl ? (
                                    <img src={store.logoUrl} alt="" className={styles.avatarImg} />
                                ) : (
                                    store.displayName?.trim().charAt(0).toUpperCase() || '?'
                                )}
                            </div>
                            <div className={styles.cardBody}>
                                <p className={styles.name}>
                                    {store.displayName}
                                    {store.verified && <span className={styles.tick} title="Verified"> ✓</span>}
                                </p>
                                <p className={styles.meta}>
                                    {TYPE_LABELS[store.sellerType] || 'Seller'}
                                    {store.memberSince && ` · since ${new Date(store.memberSince).getFullYear()}`}
                                </p>
                                <p className={styles.rating}>
                                    {store.reviewCount > 0
                                        ? `★ ${store.averageRating.toFixed(1)} (${plural(store.reviewCount, 'review')})`
                                        : 'No reviews yet'}
                                </p>
                                <p className={styles.counts}>
                                    {plural(store.liveAuctions, 'live auction')} · {plural(store.liveListings, 'item')} to buy now
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>

                {hasMore && (
                    <div className={styles.moreWrap}>
                        <button
                            type="button"
                            className={styles.moreBtn}
                            onClick={() => load(page + 1, false)}
                            disabled={loadingMore}
                        >
                            {loadingMore ? 'Loading...' : 'Show more stores'}
                        </button>
                    </div>
                )}
            </div>
        </ItemShell>
    );
}