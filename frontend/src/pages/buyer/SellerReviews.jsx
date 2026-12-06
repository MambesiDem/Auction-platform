import { useCallback, useEffect, useRef, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import itemStyles from './ItemPages.module.css';
import styles from './SellerReviews.module.css';

const PAGE_SIZE = 5;

const stars = (rating) => '★'.repeat(rating) + '☆'.repeat(5 - rating);

export default function SellerReviews({ slug }) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState('');
    const latest = useRef(0);

    const load = useCallback(async (nextPage, replace) => {
        const ticket = ++latest.current;
        if (replace) setLoading(true); else setLoadingMore(true);
        setError('');
        try {
            const res = await axiosInstance.get(
                `/api/public/sellers/${encodeURIComponent(slug)}/reviews`,
                { params: { page: nextPage, size: PAGE_SIZE } }
            );
            if (ticket !== latest.current) return;
            const data = res.data;
            setItems(prev => (replace ? data.items : [...prev, ...data.items]));
            setTotal(data.total);
            setPage(data.page);
            setHasMore(data.hasMore);
        } catch (err) {
            if (ticket !== latest.current) return;
            setError('Could not load reviews.');
        } finally {
            if (ticket === latest.current) {
                setLoading(false);
                setLoadingMore(false);
            }
        }
    }, [slug]);

    useEffect(() => { load(0, true); }, [load]);

    return (
        <section>
            <h2 className={itemStyles.sectionTitle} style={{ marginTop: '28px' }}>
                Reviews{!loading && total > 0 ? ` (${total})` : ''}
            </h2>

            {loading ? (
                <div className={itemStyles.emptyBox}>Loading reviews...</div>
            ) : error ? (
                <div className={itemStyles.emptyBox}>{error}</div>
            ) : items.length === 0 ? (
                <div className={itemStyles.emptyBox}>
                    No reviews yet. Buyers can review a seller after their order is delivered.
                </div>
            ) : (
                <div className={styles.list}>
                    {items.map(review => (
                        <div key={review.id} className={styles.review}>
                            <div className={styles.top}>
                                <span className={styles.stars} aria-label={`${review.rating} out of 5 stars`}>
                                    {stars(review.rating)}
                                </span>
                                <span className={styles.who}>{review.buyerName}</span>
                                <span className={styles.date}>
                                    {new Date(review.createdAt).toLocaleDateString('en-ZA', {
                                        day: 'numeric', month: 'short', year: 'numeric',
                                    })}
                                </span>
                            </div>
                            {review.comment && <p className={styles.comment}>{review.comment}</p>}
                        </div>
                    ))}
                </div>
            )}

            {hasMore && (
                <div className={styles.moreWrap}>
                    <button
                        type="button"
                        className={styles.moreBtn}
                        onClick={() => load(page + 1, false)}
                        disabled={loadingMore}
                    >
                        {loadingMore ? 'Loading...' : 'Show more reviews'}
                    </button>
                </div>
            )}
        </section>
    );
}