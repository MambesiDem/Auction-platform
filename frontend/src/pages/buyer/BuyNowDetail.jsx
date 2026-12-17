import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import useLoginGate from '../../utils/useLoginGate';
import ItemShell from './ItemShell';
import { BuyDialog } from './BuyNowListings';
import styles from './ItemPages.module.css';

const TYPE_LABELS = {
    INDIVIDUAL: 'Individual seller',
    INFORMAL_BUSINESS: 'Informal business',
    REGISTERED_BUSINESS: 'Registered business',
};

const CONDITION_LABELS = {
    NEW: 'New',
    LIKE_NEW: 'Like new',
    GOOD: 'Good',
    FAIR: 'Fair',
};

const rand = (value) =>
    `R${Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export default function BuyNowDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const requireLogin = useLoginGate();
    const [item, setItem] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [buying, setBuying] = useState(false);
    const [variants, setVariants] = useState([]);

    const load = useCallback(async () => {
        try {
            const res = await axiosInstance.get(`/api/product-listings/${id}`);
            setItem(res.data);
            setError('');
            try {
                const options = await axiosInstance.get(`/api/product-listings/${id}/variants`);
                setVariants(options.data || []);
            } catch (e) {
                setVariants([]);
            }
        } catch (err) {
            setError(err.response?.data?.message || 'This item could not be loaded.');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    const back = (
        <button type="button" className={styles.back} onClick={() => navigate(-1)}>
            ← Back
        </button>
    );

    if (loading) {
        return (
            <ItemShell>
                <div className={styles.loading}>Loading...</div>
            </ItemShell>
        );
    }

    if (!item) {
        return (
            <ItemShell>
                {back}
                <div className={styles.errorBox} role="alert">
                    {error || 'This item could not be found.'}
                </div>
            </ItemShell>
        );
    }

    const soldOut = item.stockQuantity < 1;
    const low = !soldOut && item.lowStock;

    return (
        <ItemShell>
            {back}

            <div className={styles.detail}>
                <div className={styles.imageWrap}>
                    {item.imageUrl ? (
                        <img src={item.imageUrl} alt={item.title} className={styles.image} />
                    ) : (
                        <div className={styles.imagePlaceholder}>📦</div>
                    )}
                </div>

                <div className={styles.info}>
                    <div className={styles.badges}>
                        <span className={`${styles.badge} ${styles.badgeUpcoming}`}>
                            {CONDITION_LABELS[item.condition] || item.condition}
                        </span>
                        {soldOut && <span className={`${styles.badge} ${styles.badgeEnded}`}>Sold out</span>}
                        {low && (
                            <span className={`${styles.badge} ${styles.badgeWarn}`}>
                                Only {item.stockQuantity} left
                            </span>
                        )}
                    </div>

                    <h1 className={styles.title}>{item.title}</h1>

                    {variants.length > 1 && (
                        <div role="group" aria-label="Choose an option" style={{ margin: '4px 0 12px' }}>
                            <p className={styles.priceLabel}>
                                Option: {item.variantLabel || ''}
                            </p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                {variants.map(option => {
                                    const out = option.stockQuantity < 1;
                                    return (
                                        <Link
                                            key={option.id}
                                            to={`/buyer/item/${option.id}`}
                                            replace
                                            aria-current={option.current ? 'true' : undefined}
                                            style={{
                                                padding: '7px 14px',
                                                borderRadius: 18,
                                                fontSize: 13,
                                                fontWeight: 600,
                                                textDecoration: out ? 'line-through' : 'none',
                                                opacity: out && !option.current ? 0.55 : 1,
                                                border: option.current ? '1.5px solid var(--green, #00C853)' : '0.5px solid var(--border, #ddd)',
                                                background: option.current ? 'var(--green-light, #E8F8EE)' : 'transparent',
                                                color: 'inherit',
                                            }}
                                        >
                                            {option.label}
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className={styles.priceBox}>
                        <p className={styles.priceLabel}>Price</p>
                        <p className={styles.price}>{rand(item.unitPrice)}</p>
                        <p className={styles.priceSub}>Pay the listed price. No bidding.</p>
                    </div>

                    <div className={styles.actions}>
                        <button
                            type="button"
                            className={soldOut ? styles.disabledBtn : styles.primaryBtn}
                            disabled={soldOut}
                            onClick={() => requireLogin() && setBuying(true)}
                        >
                            {soldOut ? 'Sold out' : 'Buy now'}
                        </button>
                    </div>

                    <dl className={styles.facts}>
                        <div className={styles.fact}>
                            <dt>Category</dt>
                            <dd>{item.category}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt>Condition</dt>
                            <dd>{CONDITION_LABELS[item.condition] || item.condition}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt>In stock</dt>
                            <dd>{item.stockQuantity}</dd>
                        </div>
                    </dl>

                    <p className={styles.note}>
                        Buying reserves your items. You then choose a delivery address and pay.
                    </p>

                    {item.sellerSlug && (
                        <div className={styles.sellerCard}>
                            <div className={styles.sellerAvatar}>
                                {item.sellerName?.[0]?.toUpperCase() || 'S'}
                            </div>
                            <div className={styles.sellerText}>
                                <p className={styles.sellerName}>
                                    {item.sellerName}
                                    {item.sellerVerified && (
                                        <span className={styles.verified}>✓ Verified</span>
                                    )}
                                </p>
                                <p className={styles.sellerMeta}>
                                    {TYPE_LABELS[item.sellerType] || 'Seller'}
                                </p>
                            </div>
                            <Link to={`/buyer/seller/${item.sellerSlug}`} className={styles.sellerLink}>
                                View seller →
                            </Link>
                        </div>
                    )}
                </div>
            </div>

            <div className={styles.section}>
                <h2 className={styles.sectionTitle}>About this item</h2>
                <p className={styles.description}>{item.description}</p>
            </div>

            {buying && (
                <BuyDialog
                    listing={item}
                    onClose={() => setBuying(false)}
                    onChanged={load}
                />
            )}
        </ItemShell>
    );
}