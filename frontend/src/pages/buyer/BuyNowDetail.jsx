import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import ItemShell from './ItemShell';
import AddToCartButton from '../../components/AddToCartButton';
import { useCart } from '../../context/CartContext';
import styles from './ItemPages.module.css';
import Icon from '../../components/Icon';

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
    const [item, setItem] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [qty, setQty] = useState(1);
    const { qtyOf } = useCart();
    const [variants, setVariants] = useState([]);
    const [shown, setShown] = useState(0);

    const load = useCallback(async () => {
        try {
            const res = await axiosInstance.get(`/api/product-listings/${id}`);
            setItem(res.data);
            setShown(0);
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
                <div>
                    {(() => {
                        const pictures = item.imageUrls && item.imageUrls.length > 0
                            ? item.imageUrls
                            : (item.imageUrl ? [item.imageUrl] : []);
                        if (pictures.length === 0) {
                            return (
                                <div className={styles.imageWrap}>
                                    <div className={styles.imagePlaceholder}><Icon name="package" size={56} /></div>
                                </div>
                            );
                        }
                        const current = pictures[Math.min(shown, pictures.length - 1)];
                        return (
                            <>
                                <div className={styles.imageWrap}>
                                    <img src={current} alt={item.title} className={styles.image} />
                                </div>
                                {pictures.length > 1 && (
                                    <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                                        {pictures.map((url, index) => (
                                            <button
                                                key={url}
                                                type="button"
                                                onClick={() => setShown(index)}
                                                aria-label={`Show view ${index + 1} of ${pictures.length}`}
                                                aria-current={index === shown ? 'true' : undefined}
                                                style={{
                                                    padding: 0, width: 56, height: 56, borderRadius: 8, overflow: 'hidden',
                                                    background: 'none', cursor: 'pointer',
                                                    border: index === shown ? '2px solid var(--navy, #0A2540)' : '0.5px solid var(--border, #ddd)',
                                                }}
                                            >
                                                <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        );
                    })()}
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
                        {!soldOut && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                                <button type="button" aria-label="Fewer"
                                        className={styles.disabledBtn}
                                        style={{ width: 36, padding: 0, cursor: 'pointer' }}
                                        onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
                                <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 600 }}>{qty}</span>
                                <button type="button" aria-label="More"
                                        className={styles.disabledBtn}
                                        style={{ width: 36, padding: 0, cursor: 'pointer' }}
                                        onClick={() => setQty(q => Math.min(Math.max(item.stockQuantity - qtyOf(item.id), 1), q + 1))}>+</button>
                            </div>
                        )}
                        <AddToCartButton
                            listingId={item.id}
                            stock={item.stockQuantity}
                            quantity={qty}
                            className={styles.primaryBtn}
                            disabledClassName={styles.disabledBtn}
                            onAdded={() => setQty(1)}
                        />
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
                        Adding to your cart does not reserve the item. Items are reserved when you check out,
                        and you then pay for that store's items together.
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
        </ItemShell>
    );
}