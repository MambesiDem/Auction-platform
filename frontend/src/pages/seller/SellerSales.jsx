import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import Icon from '../../components/Icon';
import styles from './SellerSales.module.css';

const PAYMENTS = [
    ['CASH', 'Cash'],
    ['CARD', 'Card'],
    ['EFT', 'EFT'],
    ['OTHER', 'Other'],
];

const money = (value) => `R${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
})}`;

const newKey = () => (window.crypto && window.crypto.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

const errorText = (err, fallback) => err.response?.data?.message || fallback;

const isToday = (value) => {
    const date = new Date(value);
    const now = new Date();
    return date.getFullYear() === now.getFullYear()
        && date.getMonth() === now.getMonth()
        && date.getDate() === now.getDate();
};

// Sales made face to face. They use the same stock as online sales.
export default function SellerSales() {
    const [params, setParams] = useSearchParams();
    const [sales, setSales] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState(null);

    const [selling, setSelling] = useState(false);
    const [products, setProducts] = useState([]);
    const [branches, setBranches] = useState([]);
    const [branchId, setBranchId] = useState('');
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState([]);
    const [payment, setPayment] = useState('CASH');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [receipt, setReceipt] = useState(null);

    // One code per sale attempt. A retry of the same attempt cannot record it twice.
    const requestKey = useRef(newKey());

    const loadSales = useCallback(async (nextPage = 0) => {
        try {
            const response = await axiosInstance.get('/api/in-person-sales/mine', {
                params: { page: nextPage, size: 20 },
            });
            setSales(current => (nextPage === 0
                ? response.data.content
                : [...current, ...response.data.content]));
            setPage(nextPage);
            setHasMore(!response.data.last);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not load your sales.') });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadSales(0); }, [loadSales]);

    const openSale = useCallback(async () => {
        setSelling(true);
        setReceipt(null);
        setFormError('');
        try {
            const [productRes, summaryRes] = await Promise.all([
                axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } }),
                axiosInstance.get('/api/product-listings/mine/summary'),
            ]);
            setProducts(productRes.data.content || []);
            const options = (summaryRes.data && summaryRes.data.branches) || [];
            setBranches(options);
            const main = options.find(item => item.main) || options[0];
            setBranchId(main ? main.id : '');
        } catch (err) {
            setFormError(errorText(err, 'Could not load your products.'));
        }
    }, []);

    // /seller/sales?new=1 opens the sale screen straight away.
    useEffect(() => {
        if (params.get('new') === '1') {
            openSale();
            setParams({}, { replace: true });
        }
    }, [params, setParams, openSale]);

    const closeSale = () => {
        setSelling(false);
        setCart([]);
        setSearch('');
        setCustomerName('');
        setCustomerPhone('');
        setPayment('CASH');
        setFormError('');
        setReceipt(null);
        requestKey.current = newKey();
    };

    const availableOf = useCallback((product) => {
        if (!branchId) return product.stockQuantity;
        const bucket = (product.branches || []).find(item => item.branchId === branchId);
        return bucket ? bucket.quantity : 0;
    }, [branchId]);

    const matches = useMemo(() => {
        const term = search.trim().toLowerCase();
        return products
            .filter(product => availableOf(product) > 0)
            .filter(product => !term || product.title.toLowerCase().includes(term))
            .slice(0, 12);
    }, [products, search, availableOf]);

    const addToCart = (product) => {
        setCart(current => {
            const found = current.find(line => line.product.id === product.id);
            if (found) {
                return current.map(line => (line.product.id === product.id
                    ? { ...line, quantity: Math.min(line.quantity + 1, availableOf(product)) }
                    : line));
            }
            return [...current, { product, quantity: 1, price: String(product.unitPrice) }];
        });
        setSearch('');
    };

    const changeLine = (id, changes) => setCart(current =>
        current.map(line => (line.product.id === id ? { ...line, ...changes } : line)));

    const removeLine = (id) => setCart(current => current.filter(line => line.product.id !== id));

    const total = cart.reduce((sum, line) => sum + (Number(line.price) || 0) * line.quantity, 0);

    const recordSale = async () => {
        setFormError('');
        if (cart.length === 0) {
            setFormError('Add at least one product.');
            return;
        }
        for (const line of cart) {
            if (line.price === '' || Number.isNaN(Number(line.price)) || Number(line.price) < 0) {
                setFormError(`Check the price for ${line.product.title}.`);
                return;
            }
            if (line.quantity > availableOf(line.product)) {
                setFormError(`Only ${availableOf(line.product)} of ${line.product.title} in stock.`);
                return;
            }
        }
        if (branches.length > 0 && !branchId) {
            setFormError('Choose which branch the stock is coming from.');
            return;
        }

        setSaving(true);
        try {
            const response = await axiosInstance.post('/api/in-person-sales', {
                requestKey: requestKey.current,
                branchId: branchId || null,
                paymentMethod: payment,
                customerName: customerName.trim() || null,
                customerPhone: customerPhone.trim() || null,
                lines: cart.map(line => ({
                    productId: line.product.id,
                    quantity: line.quantity,
                    unitPrice: Number(line.price),
                })),
            });
            setReceipt(response.data);
            setCart([]);
            requestKey.current = newKey();
            loadSales(0);
            // Refresh stock so the next sale sees the new numbers.
            const refreshed = await axiosInstance.get('/api/product-listings/mine', {
                params: { page: 0, size: 100 },
            });
            setProducts(refreshed.data.content || []);
        } catch (err) {
            setFormError(errorText(err, 'The sale could not be recorded. Check your connection and try again.'));
        } finally {
            setSaving(false);
        }
    };

    const voidSale = async (sale) => {
        const reason = window.prompt(`Why is sale ${sale.receiptNumber} being voided? The stock will be put back.`);
        if (!reason || !reason.trim()) return;
        try {
            await axiosInstance.post(`/api/in-person-sales/${sale.id}/void`, { reason: reason.trim() });
            setNotice({ type: 'success', text: `Sale ${sale.receiptNumber} voided and the stock put back.` });
            loadSales(0);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not void the sale.') });
        }
    };

    const completedToday = sales.filter(s => s.status === 'COMPLETED' && isToday(s.createdAt));
    const todayTotal = completedToday.reduce((sum, s) => sum + Number(s.total), 0);
    const branchName = (id) => (branches.find(item => item.id === id) || {}).name;

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.pageHeader}>
                    <div>
                        <h1 className={styles.pageTitle}>Sales</h1>
                        <p className={styles.pageSubtitle}>
                            Sales you make face to face. They use the same stock as your online sales.
                        </p>
                    </div>
                    {!selling && (
                        <button type="button" className={styles.primaryBtn} onClick={openSale}>
                            + New sale
                        </button>
                    )}
                </div>

                {notice && (
                    <div className={notice.type === 'error' ? styles.alertError : styles.alertSuccess}
                         role="alert">{notice.text}</div>
                )}

                {selling && (
                    <div className={styles.sellCard}>
                        {receipt ? (
                            <div className={styles.receipt}>
                                <span className={styles.receiptIcon}><Icon name="check" size={28} /></span>
                                <h2 className={styles.sellTitle}>Sale recorded</h2>
                                <p className={styles.receiptNumber}>{receipt.receiptNumber}</p>
                                <p className={styles.receiptTotal}>{money(receipt.total)}</p>
                                <p className={styles.muted}>
                                    Paid by {PAYMENTS.find(([key]) => key === receipt.paymentMethod)?.[1]}.
                                    The money went to you directly, not through ConnSB.
                                </p>
                                <ul className={styles.receiptLines}>
                                    {receipt.lines.map(line => (
                                        <li key={`${line.productId}-${line.unitPrice}`}>
                                            <span>{line.quantity} × {line.title}</span>
                                            <span>{money(line.lineTotal)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <div className={styles.actions}>
                                    <button type="button" className={styles.secondaryBtn} onClick={closeSale}>
                                        Done
                                    </button>
                                    <button type="button" className={styles.primaryBtn}
                                            onClick={() => { setReceipt(null); setFormError(''); }}>
                                        Next sale
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className={styles.sellHead}>
                                    <h2 className={styles.sellTitle}>New sale</h2>
                                    <button type="button" className={styles.linkBtn} onClick={closeSale}>
                                        Cancel
                                    </button>
                                </div>

                                {formError && <div className={styles.alertError} role="alert">{formError}</div>}

                                {branches.length > 0 && (
                                    <label className={styles.field}>
                                        <span className={styles.label}>Sold from</span>
                                        <select className={styles.input} value={branchId}
                                                onChange={e => { setBranchId(e.target.value); setCart([]); }}>
                                            {branches.map(item => (
                                                <option key={item.id} value={item.id}>{item.name}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                <label className={styles.field}>
                                    <span className={styles.label}>Find a product</span>
                                    <input className={styles.input} type="search" value={search}
                                           placeholder="Start typing a product name"
                                           onChange={e => setSearch(e.target.value)} />
                                </label>

                                {(search.trim() || cart.length === 0) && (
                                    <div className={styles.results}>
                                        {matches.length === 0 ? (
                                            <p className={styles.muted}>
                                                {products.length === 0
                                                    ? 'You have no products yet. Add one under My Items first.'
                                                    : 'No products in stock match that.'}
                                            </p>
                                        ) : matches.map(product => (
                                            <button key={product.id} type="button" className={styles.result}
                                                    onClick={() => addToCart(product)}>
                                                <span className={styles.resultTitle}>{product.title}</span>
                                                <span className={styles.resultMeta}>
                                                    {money(product.unitPrice)} · {availableOf(product)} in stock
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {cart.length > 0 && (
                                    <div className={styles.cart}>
                                        {cart.map(line => (
                                            <div key={line.product.id} className={styles.cartLine}>
                                                <div className={styles.cartName}>
                                                    <span className={styles.resultTitle}>{line.product.title}</span>
                                                    <span className={styles.resultMeta}>
                                                        {availableOf(line.product)} in stock
                                                    </span>
                                                </div>
                                                <div className={styles.qty}>
                                                    <button type="button" aria-label="Fewer"
                                                            onClick={() => changeLine(line.product.id,
                                                                { quantity: Math.max(1, line.quantity - 1) })}>−</button>
                                                    <span>{line.quantity}</span>
                                                    <button type="button" aria-label="More"
                                                            onClick={() => changeLine(line.product.id,
                                                                { quantity: Math.min(availableOf(line.product), line.quantity + 1) })}>+</button>
                                                </div>
                                                <label className={styles.priceBox}>
                                                    <span className={styles.label}>Price (R)</span>
                                                    <input className={styles.input} type="number" min="0" step="0.01"
                                                           value={line.price}
                                                           onChange={e => changeLine(line.product.id, { price: e.target.value })} />
                                                </label>
                                                <button type="button" className={styles.removeBtn} aria-label="Remove"
                                                        onClick={() => removeLine(line.product.id)}>
                                                    <Icon name="close" size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className={styles.field}>
                                    <span className={styles.label}>How did the customer pay?</span>
                                    <div className={styles.payRow}>
                                        {PAYMENTS.map(([key, label]) => (
                                            <button key={key} type="button"
                                                    className={`${styles.payBtn} ${payment === key ? styles.payActive : ''}`}
                                                    onClick={() => setPayment(key)}>{label}</button>
                                        ))}
                                    </div>
                                    {payment === 'CARD' && (
                                        <span className={styles.hint}>
                                            Take the card payment on your own card machine. ConnSB only records it.
                                        </span>
                                    )}
                                </div>

                                <div className={styles.twoCol}>
                                    <label className={styles.field}>
                                        <span className={styles.label}>Customer name (optional)</span>
                                        <input className={styles.input} value={customerName} maxLength={120}
                                               onChange={e => setCustomerName(e.target.value)} />
                                    </label>
                                    <label className={styles.field}>
                                        <span className={styles.label}>Customer phone (optional)</span>
                                        <input className={styles.input} value={customerPhone} maxLength={30}
                                               inputMode="tel"
                                               onChange={e => setCustomerPhone(e.target.value)} />
                                    </label>
                                </div>

                                <div className={styles.totalBar}>
                                    <span>Total</span>
                                    <strong>{money(total)}</strong>
                                </div>
                                <button type="button" className={styles.recordBtn}
                                        disabled={saving || cart.length === 0} onClick={recordSale}>
                                    {saving ? 'Recording...' : `Record sale · ${money(total)}`}
                                </button>
                            </>
                        )}
                    </div>
                )}

                {!selling && (
                    <div className={styles.todayBar}>
                        <div>
                            <span className={styles.todayLabel}>Today</span>
                            <strong className={styles.todayValue}>{money(todayTotal)}</strong>
                        </div>
                        <span className={styles.muted}>
                            {completedToday.length} sale{completedToday.length === 1 ? '' : 's'}
                        </span>
                    </div>
                )}

                <h2 className={styles.listTitle}>Recent sales</h2>
                {loading ? (
                    <p className={styles.muted}>Loading your sales...</p>
                ) : sales.length === 0 ? (
                    <div className={styles.empty}>
                        <p className={styles.emptyTitle}>No in-person sales yet</p>
                        <p className={styles.muted}>Record your first sale with the New sale button.</p>
                    </div>
                ) : (
                    <div className={styles.list}>
                        {sales.map(sale => (
                            <div key={sale.id}
                                 className={`${styles.saleRow} ${sale.status === 'VOIDED' ? styles.voided : ''}`}>
                                <div className={styles.saleMain}>
                                    <span className={styles.saleNumber}>{sale.receiptNumber}</span>
                                    <span className={styles.muted}>
                                        {new Date(sale.createdAt).toLocaleString()}
                                        {' · '}{PAYMENTS.find(([key]) => key === sale.paymentMethod)?.[1]}
                                        {sale.branchId && branchName(sale.branchId) ? ` · ${branchName(sale.branchId)}` : ''}
                                    </span>
                                    <span className={styles.saleItems}>
                                        {sale.lines.map(line => `${line.quantity} × ${line.title}`).join(', ')}
                                    </span>
                                    {sale.status === 'VOIDED' && (
                                        <span className={styles.voidNote}>Voided: {sale.voidReason}</span>
                                    )}
                                </div>
                                <div className={styles.saleRight}>
                                    <strong>{money(sale.total)}</strong>
                                    {sale.status === 'COMPLETED' ? (
                                        <button type="button" className={styles.linkBtn}
                                                onClick={() => voidSale(sale)}>Void</button>
                                    ) : (
                                        <span className={styles.badgeVoid}>Voided</span>
                                    )}
                                </div>
                            </div>
                        ))}
                        {hasMore && (
                            <button type="button" className={styles.secondaryBtn}
                                    onClick={() => loadSales(page + 1)}>Show more</button>
                        )}
                    </div>
                )}

                <div style={{ height: '72px' }} />
            </div>
        </SellerShell>
    );
}
