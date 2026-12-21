import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BarcodeCamera, { cameraScanSupported } from '../../components/BarcodeCamera';
import { Link, useSearchParams } from 'react-router-dom';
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

const PERIODS = [
    ['today', 'Today'],
    ['7', 'Last 7 days'],
    ['month', 'This month'],
    ['30', 'Last 30 days'],
];

// The start of the chosen period, in the browser's local time.
const periodStart = (period) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (period === 'month') start.setDate(1);
    else if (period !== 'today') start.setDate(start.getDate() - (Number(period) - 1));
    return start;
};

// Minutes since midnight of a time field ("14:30"). Empty means "not set".
const minutesOf = (text) => {
    if (!text) return null;
    const [h, m] = text.split(':').map(Number);
    return h * 60 + m;
};

// Is a moment inside the optional time-of-day window? A window like 22:00 to 02:00 runs over midnight.
const inTimeWindow = (moment, fromText, toText) => {
    const from = minutesOf(fromText);
    const to = minutesOf(toText);
    if (from === null && to === null) return true;
    const at = moment.getHours() * 60 + moment.getMinutes();
    if (from !== null && to !== null && from > to) return at >= from || at <= to;
    if (from !== null && at < from) return false;
    if (to !== null && at > to) return false;
    return true;
};

// Is a sale inside the optional date range (inclusive) and time-of-day window?
const matchesFilter = (moment, filter) => {
    if (filter.fromDate && moment < new Date(`${filter.fromDate}T00:00:00`)) return false;
    if (filter.toDate && moment > new Date(`${filter.toDate}T23:59:59.999`)) return false;
    return inTimeWindow(moment, filter.fromTime, filter.toTime);
};

const NO_FILTER = { fromDate: '', toDate: '', fromTime: '', toTime: '' };

// Online payments that count as sales: confirmed by the payment provider and not refunded.
const COUNTED_ONLINE = ['HELD', 'RELEASE_REQUESTED', 'RELEASED'];

// Sales made face to face. They use the same stock as online sales.
export default function SellerSales() {
    const [params, setParams] = useSearchParams();
    const [sales, setSales] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState(null);
    const [filter, setFilter] = useState(NO_FILTER);
    const [reportTime, setReportTime] = useState({ fromTime: '', toTime: '' });

    // The report: online and in-person sales side by side.
    const [period, setPeriod] = useState('today');
    const [report, setReport] = useState(null);
    const [reportError, setReportError] = useState('');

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
    const [scanNote, setScanNote] = useState(null);
    const [camera, setCamera] = useState(false);
    const searchRef = useRef(null);

    // One code per sale attempt. A retry of the same attempt cannot record it twice.
    const requestKey = useRef(newKey());

    const filtering = Object.values(filter).some(Boolean);

    const loadSales = useCallback(async (nextPage = 0) => {
        try {
            if (filtering) {
                // With a filter on, look through the sales back to the start of the date range.
                const earliest = filter.fromDate ? new Date(`${filter.fromDate}T00:00:00`) : null;
                let rows = [];
                for (let next = 0; next < 25; next += 1) {
                    const response = await axiosInstance.get('/api/in-person-sales/mine', {
                        params: { page: next, size: 100 },
                    });
                    const batch = response.data.content;
                    rows = rows.concat(batch);
                    const oldest = batch.length ? new Date(batch[batch.length - 1].createdAt) : null;
                    if (response.data.last || !oldest || (earliest && oldest < earliest)) break;
                }
                setSales(rows.filter(sale => matchesFilter(new Date(sale.createdAt), filter)));
                setPage(0);
                setHasMore(false);
                return;
            }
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
    }, [filter, filtering]);

    useEffect(() => { loadSales(0); }, [loadSales]);

    const loadReport = useCallback(async (chosen) => {
        setReportError('');
        try {
            const start = periodStart(chosen);

            // In-person sales, newest first. Stop once they are older than the period.
            let inPerson = [];
            for (let next = 0; next < 25; next += 1) {
                const response = await axiosInstance.get('/api/in-person-sales/mine', {
                    params: { page: next, size: 100 },
                });
                const rows = response.data.content;
                inPerson = inPerson.concat(rows);
                const oldest = rows.length ? new Date(rows[rows.length - 1].createdAt) : null;
                if (response.data.last || !oldest || oldest < start) break;
            }
            inPerson = inPerson.filter(sale =>
                sale.status === 'COMPLETED' && new Date(sale.createdAt) >= start
                && inTimeWindow(new Date(sale.createdAt), reportTime.fromTime, reportTime.toTime));

            const paymentsRes = await axiosInstance.get('/api/payments/my-earnings');
            const online = (paymentsRes.data || []).filter(payment =>
                COUNTED_ONLINE.includes(payment.status)
                && payment.paidAt && new Date(payment.paidAt) >= start
                && inTimeWindow(new Date(payment.paidAt), reportTime.fromTime, reportTime.toTime));

            setReport({
                onlineCount: online.length,
                onlineTotal: online.reduce((sum, p) => sum + (p.totalAmount || 0), 0),
                onlineFees: online.reduce((sum, p) => sum + (p.commissionAmount || 0), 0),
                personCount: inPerson.length,
                personTotal: inPerson.reduce((sum, sale) => sum + Number(sale.total), 0),
            });
        } catch (err) {
            setReportError(errorText(err, 'Could not load the sales report.'));
        }
    }, [reportTime]);

    useEffect(() => { loadReport(period); }, [loadReport, period]);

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
        setScanNote(null);
        setCamera(false);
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


    // A scanned code: the product it belongs to goes into the sale. Scanning it again adds one more.
    const handleScan = async (rawCode) => {
        const code = String(rawCode || '').trim();
        if (!code) return;
        setScanNote(null);
        try {
            const res = await axiosInstance.get('/api/barcodes/lookup', { params: { code } });
            const product = products.find(item => item.id === res.data.id);
            if (!product) {
                setScanNote({ bad: true, text: `${res.data.title} was found, but it is not in the list on this screen. Refresh and try again.` });
                return;
            }
            const available = availableOf(product);
            const inCart = cart.find(line => line.product.id === product.id);
            if (available < 1 || (inCart && inCart.quantity >= available)) {
                setScanNote({ bad: true, text: `${product.title}: no more in stock${branches.length > 1 ? ' at this branch' : ''}.` });
                return;
            }
            addToCart(product);
            setScanNote({ bad: false, text: `Added ${product.title}` });
        } catch (err) {
            setScanNote({ bad: true, text: errorText(err, `No product has the barcode ${code}.`) });
        }
    };

    // A scanner types the code and presses Enter. Typing a name and pressing Enter is not a scan.
    const onSearchKey = (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const text = search.trim();
        if (!text) return;
        const looksLikeCode = /^[A-Za-z0-9._/-]{4,48}$/.test(text);
        if (looksLikeCode && (/^\d{6,}$/.test(text) || matches.length === 0)) {
            setSearch('');
            handleScan(text);
        } else if (matches.length === 1) {
            addToCart(matches[0]);
        }
        if (searchRef.current) searchRef.current.focus();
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
            loadReport(period);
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
            loadReport(period);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not void the sale.') });
        }
    };

    const allTotal = report ? report.onlineTotal + report.personTotal : 0;
    const onlineShare = allTotal > 0 ? Math.round((report.onlineTotal / allTotal) * 100) : 0;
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
                                    <span className={styles.label}>Scan a barcode or find a product</span>
                                    <input className={styles.input} type="search" value={search}
                                           ref={searchRef} autoFocus
                                           placeholder="Scan a barcode, or type a product name"
                                           onKeyDown={onSearchKey}
                                           onChange={e => setSearch(e.target.value)} />
                                </label>

                                {cameraScanSupported() ? (
                                    <button type="button" className={styles.secondaryBtn}
                                            onClick={() => setCamera(open => !open)}>
                                        {camera ? 'Close camera' : 'Scan with camera'}
                                    </button>
                                ) : (
                                    <p className={styles.muted}>
                                        No camera is available here (the page must be opened over https). Use a barcode scanner, or type the code.
                                    </p>
                                )}
                                {camera && (
                                    <BarcodeCamera onScan={handleScan} onClose={() => setCamera(false)} />
                                )}
                                {scanNote && (
                                    <p role="status" className={scanNote.bad ? styles.alertError : styles.alertSuccess}>
                                        {scanNote.text}
                                    </p>
                                )}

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
                    <div className={styles.report}>
                        <div className={styles.reportHead}>
                            <h2 className={styles.listTitle}>Sales report</h2>
                            <select className={styles.periodSelect} value={period}
                                    onChange={e => setPeriod(e.target.value)}>
                                {PERIODS.map(([key, label]) => (
                                    <option key={key} value={key}>{label}</option>
                                ))}
                            </select>
                        </div>
                        <div className={styles.timeRow}>
                            <span className={styles.muted}>Time of day (optional)</span>
                            <input type="time" className={styles.periodSelect} aria-label="From time"
                                   value={reportTime.fromTime}
                                   onChange={e => setReportTime(t => ({ ...t, fromTime: e.target.value }))} />
                            <span className={styles.muted}>to</span>
                            <input type="time" className={styles.periodSelect} aria-label="To time"
                                   value={reportTime.toTime}
                                   onChange={e => setReportTime(t => ({ ...t, toTime: e.target.value }))} />
                            {(reportTime.fromTime || reportTime.toTime) && (
                                <button type="button" className={styles.linkBtn}
                                        onClick={() => setReportTime({ fromTime: '', toTime: '' })}>Clear</button>
                            )}
                        </div>
                        {reportError && <div className={styles.alertError} role="alert">{reportError}</div>}
                        {report ? (
                            <>
                                <div className={styles.reportTotal}>
                                    <span className={styles.todayLabel}>All sales</span>
                                    <strong className={styles.todayValue}>{money(allTotal)}</strong>
                                    <span className={styles.muted}>
                                        {report.onlineCount + report.personCount} sale{report.onlineCount + report.personCount === 1 ? '' : 's'}
                                    </span>
                                </div>
                                {allTotal > 0 && (
                                    <div className={styles.splitBar} aria-hidden="true">
                                        <span className={styles.splitOnline} style={{ width: `${onlineShare}%` }} />
                                        <span className={styles.splitPerson} style={{ width: `${100 - onlineShare}%` }} />
                                    </div>
                                )}
                                <div className={styles.reportGrid}>
                                    <div className={styles.reportCard}>
                                        <span className={styles.channelOnline}>Online</span>
                                        <strong>{money(report.onlineTotal)}</strong>
                                        <span className={styles.muted}>
                                            {report.onlineCount} order{report.onlineCount === 1 ? '' : 's'}
                                        </span>
                                        <span className={styles.muted}>
                                            ConnSB fee {money(report.onlineFees)}
                                        </span>
                                    </div>
                                    <div className={styles.reportCard}>
                                        <span className={styles.channelPerson}>In person</span>
                                        <strong>{money(report.personTotal)}</strong>
                                        <span className={styles.muted}>
                                            {report.personCount} sale{report.personCount === 1 ? '' : 's'}
                                        </span>
                                        <span className={styles.muted}>No ConnSB fee</span>
                                    </div>
                                </div>
                                <p className={styles.hint}>
                                    Online counts orders once the payment is confirmed. Refunded orders are left out.
                                    In-person counts completed sales. Voided sales are left out.
                                </p>
                            </>
                        ) : (
                            !reportError && <p className={styles.muted}>Loading the report...</p>
                        )}
                    </div>
                )}

                <h2 className={styles.listTitle}>Recent sales</h2>
                <div className={styles.filterRow}>
                    <label className={styles.filterField}>
                        <span className={styles.muted}>From date</span>
                        <input type="date" className={styles.periodSelect} value={filter.fromDate}
                               onChange={e => setFilter(f => ({ ...f, fromDate: e.target.value }))} />
                    </label>
                    <label className={styles.filterField}>
                        <span className={styles.muted}>To date</span>
                        <input type="date" className={styles.periodSelect} value={filter.toDate}
                               onChange={e => setFilter(f => ({ ...f, toDate: e.target.value }))} />
                    </label>
                    <label className={styles.filterField}>
                        <span className={styles.muted}>From time (optional)</span>
                        <input type="time" className={styles.periodSelect} value={filter.fromTime}
                               onChange={e => setFilter(f => ({ ...f, fromTime: e.target.value }))} />
                    </label>
                    <label className={styles.filterField}>
                        <span className={styles.muted}>To time (optional)</span>
                        <input type="time" className={styles.periodSelect} value={filter.toTime}
                               onChange={e => setFilter(f => ({ ...f, toTime: e.target.value }))} />
                    </label>
                    {filtering && (
                        <button type="button" className={styles.linkBtn} onClick={() => setFilter(NO_FILTER)}>
                            Clear filter
                        </button>
                    )}
                </div>
                {loading ? (
                    <p className={styles.muted}>Loading your sales...</p>
                ) : sales.length === 0 ? (
                    <div className={styles.empty}>
                        <p className={styles.emptyTitle}>
                            {filtering ? 'No sales match this filter' : 'No in-person sales yet'}
                        </p>
                        <p className={styles.muted}>
                            {filtering ? 'Try a wider date or time range.' : 'Record your first sale with the New sale button.'}
                        </p>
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
                                        {sale.lines.map((line, index) => (
                                            <span key={`${line.productId}-${index}`}>
                                                {index > 0 && ', '}
                                                {line.quantity} ×{' '}
                                                <Link className={styles.itemLink}
                                                      to={`/seller/items?tab=buynow&item=${line.productId}&q=${encodeURIComponent(line.title)}`}>
                                                    {line.title}
                                                </Link>
                                            </span>
                                        ))}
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
