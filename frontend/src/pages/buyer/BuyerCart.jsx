import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import useLoginGate from '../../utils/useLoginGate';
import { formatAddress } from '../../components/AddressFields';
import ItemShell from './ItemShell';
import styles from './BuyerCart.module.css';
import Icon from '../../components/Icon';

const rand = (value) =>
    `R${Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

/**
 * The cart. Items are grouped by store. Each store is one delivery and one payment, so each store
 * has its own total, with delivery, and is checked out on its own.
 */
export default function BuyerCart() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const requireLogin = useLoginGate();
    const { items, setQty, remove } = useCart();

    const [views, setViews] = useState({});
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [addresses, setAddresses] = useState([]);
    const [addressId, setAddressId] = useState('');
    const [estimates, setEstimates] = useState({});
    const [estimating, setEstimating] = useState(false);
    const [busyStore, setBusyStore] = useState(null);
    const [storeErrors, setStoreErrors] = useState({});

    const idsKey = items.map(i => i.id).sort().join(',');

    // Current price and stock of everything in the cart.
    useEffect(() => {
        if (!idsKey) {
            setViews({});
            setLoading(false);
            return undefined;
        }
        let alive = true;
        axiosInstance.post('/api/cart/lookup', { ids: idsKey.split(',') })
            .then(res => {
                if (!alive) return;
                const map = {};
                (res.data || []).forEach(v => { map[v.id] = v; });
                setViews(map);
                setLoadError('');
            })
            .catch(err => {
                if (alive) setLoadError(err.response?.data?.message || 'Could not load your cart. Please try again.');
            })
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [idsKey]);

    // A quantity above the stock on sale is brought down to what is left.
    useEffect(() => {
        items.forEach(i => {
            const v = views[i.id];
            if (v && v.available && i.qty > v.stockQuantity) setQty(i.id, v.stockQuantity);
        });
    }, [items, views, setQty]);

    useEffect(() => {
        if (!user) return;
        axiosInstance.get('/api/addresses')
            .then(res => {
                const list = res.data || [];
                setAddresses(list);
                const preferred = list.find(a => a.isDefault) || list[0];
                if (preferred) setAddressId(current => current || preferred.id);
            })
            .catch(() => setAddresses([]));
    }, [user]);

    // Groups: one per store, in the order the first item was added. Items that cannot be bought sit apart.
    const { groups, unavailable } = useMemo(() => {
        const byStore = new Map();
        const gone = [];
        items.forEach(i => {
            const v = views[i.id];
            if (!v) return;
            if (!v.available) {
                gone.push({ ...i, view: v });
                return;
            }
            if (!byStore.has(v.sellerProfileId)) {
                byStore.set(v.sellerProfileId, {
                    storeId: v.sellerProfileId,
                    slug: v.sellerSlug,
                    name: v.sellerName,
                    verified: v.sellerVerified,
                    lines: [],
                });
            }
            byStore.get(v.sellerProfileId).lines.push({ ...i, view: v });
        });
        return { groups: Array.from(byStore.values()), unavailable: gone };
    }, [items, views]);

    const storeKey = groups.map(g => g.storeId).join(',');

    // One delivery price per store for the chosen address.
    useEffect(() => {
        if (!user || !addressId || !storeKey) {
            setEstimates({});
            return undefined;
        }
        let alive = true;
        setEstimating(true);
        axiosInstance.post('/api/cart/delivery-estimate', {
            userAddressId: addressId,
            sellerProfileIds: storeKey.split(','),
        })
            .then(res => {
                if (!alive) return;
                const map = {};
                (res.data || []).forEach(e => { map[e.sellerProfileId] = e; });
                setEstimates(map);
            })
            .catch(() => { if (alive) setEstimates({}); })
            .finally(() => { if (alive) setEstimating(false); });
        return () => { alive = false; };
    }, [user, addressId, storeKey]);

    const checkout = useCallback(async (group) => {
        if (!requireLogin()) return;
        setBusyStore(group.storeId);
        setStoreErrors(current => ({ ...current, [group.storeId]: '' }));
        try {
            const res = await axiosInstance.post('/api/cart/checkout', {
                items: group.lines.map(l => ({ listingId: l.id, quantity: l.qty })),
            });
            remove(group.lines.map(l => l.id));
            // Attach the address the buyer was looking at, so the price they saw is the one they pay.
            if (addressId) {
                try {
                    await axiosInstance.put(`/api/orders/${res.data.orderId}/dropoff-address`, { userAddressId: addressId });
                } catch (e) { /* they can still choose it on the order */ }
            }
            navigate('/buyer/orders');
        } catch (err) {
            setStoreErrors(current => ({
                ...current,
                [group.storeId]: err.response?.data?.message || 'This store\'s items could not be reserved. Please try again.',
            }));
            // Stock may have changed. Look again.
            axiosInstance.post('/api/cart/lookup', { ids: items.map(i => i.id) })
                .then(res => {
                    const map = {};
                    (res.data || []).forEach(v => { map[v.id] = v; });
                    setViews(map);
                })
                .catch(() => {});
        } finally {
            setBusyStore(null);
        }
    }, [addressId, items, navigate, remove, requireLogin]);

    if (loading) {
        return <ItemShell><div className={styles.state}>Loading your cart...</div></ItemShell>;
    }

    if (items.length === 0) {
        return (
            <ItemShell>
                <div className={styles.empty}>
                    <h1 className={styles.title}>Your cart is empty</h1>
                    <p className={styles.sub}>Add items to see them here. Nothing is reserved until you check out.</p>
                    <Link to="/" className={styles.primary}>Start browsing</Link>
                </div>
            </ItemShell>
        );
    }

    return (
        <ItemShell>
            <h1 className={styles.title}>Your cart</h1>
            <p className={styles.sub}>
                Nothing here is reserved yet. Items are reserved when you check out a store.
                {groups.length > 1 && ' Items from different stores are delivered separately, so you check out one store at a time.'}
            </p>

            {loadError && <div className={styles.error} role="alert">{loadError}</div>}

            {user && (
                <div className={styles.addressBar}>
                    <label htmlFor="cart-address" className={styles.addressLabel}>Deliver to</label>
                    {addresses.length > 0 ? (
                        <select id="cart-address" className={styles.select} value={addressId}
                                onChange={e => setAddressId(e.target.value)}>
                            {addresses.map(a => (
                                <option key={a.id} value={a.id}>{a.label} · {formatAddress(a.address)}</option>
                            ))}
                        </select>
                    ) : (
                        <span className={styles.hint}>
                            You have no saved address. <Link to="/buyer/addresses">Add one</Link> to see delivery prices.
                        </span>
                    )}
                </div>
            )}

            {groups.map(group => {
                const subtotal = group.lines.reduce((sum, l) => sum + Number(l.view.unitPrice) * l.qty, 0);
                const estimate = estimates[group.storeId];
                const deliveryKnown = Boolean(estimate && estimate.available);
                const total = deliveryKnown ? subtotal + Number(estimate.price) : null;
                const busy = busyStore === group.storeId;
                const blocked = Boolean(user && estimate && !estimate.available);

                return (
                    <section key={group.storeId} className={styles.group}>
                        <div className={styles.groupHead}>
                            <div>
                                <p className={styles.storeLabel}>Sold and delivered by</p>
                                <h2 className={styles.storeName}>
                                    {group.slug
                                        ? <Link to={`/buyer/seller/${group.slug}`}>{group.name}</Link>
                                        : group.name}
                                    {group.verified && <span className={styles.verified}> ✓</span>}
                                </h2>
                            </div>
                            <span className={styles.deliveryTag}>One delivery</span>
                        </div>

                        <ul className={styles.lines}>
                            {group.lines.map(line => (
                                <li key={line.id} className={styles.line}>
                                    {line.view.imageUrl
                                        ? <img src={line.view.imageUrl} alt={line.view.title} className={styles.thumb} />
                                        : <div className={styles.thumbEmpty} aria-hidden="true"><Icon name="package" size={26} /></div>}
                                    <div className={styles.lineInfo}>
                                        <Link to={`/buyer/item/${line.id}`} className={styles.lineTitle}>
                                            {line.view.title}
                                        </Link>
                                        {line.view.variantLabel && (
                                            <p className={styles.lineMeta}>{line.view.variantLabel}</p>
                                        )}
                                        <p className={styles.lineMeta}>
                                            {rand(line.view.unitPrice)} each
                                            {line.view.stockQuantity <= 5 && ` · only ${line.view.stockQuantity} left`}
                                        </p>
                                        <div className={styles.qtyRow}>
                                            <button type="button" className={styles.qtyBtn} aria-label="Fewer"
                                                    onClick={() => setQty(line.id, line.qty - 1)}>−</button>
                                            <span className={styles.qty}>{line.qty}</span>
                                            <button type="button" className={styles.qtyBtn} aria-label="More"
                                                    disabled={line.qty >= line.view.stockQuantity}
                                                    onClick={() => setQty(line.id, line.qty + 1)}>+</button>
                                            <button type="button" className={styles.removeBtn}
                                                    onClick={() => remove(line.id)}>Remove</button>
                                        </div>
                                    </div>
                                    <p className={styles.lineTotal}>{rand(Number(line.view.unitPrice) * line.qty)}</p>
                                </li>
                            ))}
                        </ul>

                        <dl className={styles.totals}>
                            <div className={styles.totalRow}>
                                <dt>Items</dt><dd>{rand(subtotal)}</dd>
                            </div>
                            <div className={styles.totalRow}>
                                <dt>Delivery</dt>
                                <dd>
                                    {!user ? 'Sign in to see delivery'
                                        : !addressId ? 'Add an address'
                                            : estimating && !estimate ? 'Working it out...'
                                                : deliveryKnown ? rand(estimate.price)
                                                    : (estimate?.message || 'Not available')}
                                </dd>
                            </div>
                            <div className={`${styles.totalRow} ${styles.grand}`}>
                                <dt>Total for this store</dt>
                                <dd>{total !== null ? rand(total) : `${rand(subtotal)} + delivery`}</dd>
                            </div>
                        </dl>

                        {storeErrors[group.storeId] && (
                            <div className={styles.error} role="alert">{storeErrors[group.storeId]}</div>
                        )}

                        <button type="button" className={styles.checkoutBtn}
                                disabled={busy || blocked}
                                onClick={() => checkout(group)}>
                            {busy ? 'Reserving your items...' : `Check out ${group.name || 'this store'}`}
                        </button>
                        <p className={styles.hint}>
                            Checking out reserves these items for a short time. You then confirm and pay from My Orders.
                        </p>
                    </section>
                );
            })}

            {unavailable.length > 0 && (
                <section className={styles.group}>
                    <h2 className={styles.storeName}>No longer available</h2>
                    <ul className={styles.lines}>
                        {unavailable.map(line => (
                            <li key={line.id} className={styles.line}>
                                <div className={styles.lineInfo}>
                                    <p className={styles.lineTitle}>{line.view.title}</p>
                                    <p className={styles.lineMeta}>Sold out or taken down by the seller.</p>
                                </div>
                                <button type="button" className={styles.removeBtn} onClick={() => remove(line.id)}>
                                    Remove
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </ItemShell>
    );
}
