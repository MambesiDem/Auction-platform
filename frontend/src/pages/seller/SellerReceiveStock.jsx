import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import Icon from '../../components/Icon';
import BarcodeCamera, { cameraScanSupported } from '../../components/BarcodeCamera';
import styles from './SellerSales.module.css';

const SOURCES = [
    ['SUPPLIER', 'From a supplier'],
    ['RETURN', 'A return'],
    ['OTHER', 'Other'],
];

const money = (value) => `R${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
})}`;

const newKey = () => (window.crypto && window.crypto.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

const errorText = (err, fallback) => err.response?.data?.message || fallback;

// Stock coming in. It joins the same stock that online and counter sales use.
export default function SellerReceiveStock() {
    const [params, setParams] = useSearchParams();
    const [receipts, setReceipts] = useState([]);
    const [page, setPage] = useState(0);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState(null);

    const [receiving, setReceiving] = useState(false);
    const [products, setProducts] = useState([]);
    const [branches, setBranches] = useState([]);
    const [branchId, setBranchId] = useState('');
    // Storage areas. An empty choice means the stock goes straight into the sellable stock.
    const [areas, setAreas] = useState([]);
    const [areaId, setAreaId] = useState('');
    const [search, setSearch] = useState('');
    const [scanNote, setScanNote] = useState(null);
    const [camera, setCamera] = useState(false);
    const searchRef = useRef(null);
    const [cart, setCart] = useState([]);
    const [source, setSource] = useState('SUPPLIER');
    const [supplierName, setSupplierName] = useState('');
    const [reference, setReference] = useState('');
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [done, setDone] = useState(null);

    const requestKey = useRef(newKey());

    const loadReceipts = useCallback(async (nextPage = 0) => {
        try {
            const response = await axiosInstance.get('/api/stock-receipts/mine', {
                params: { page: nextPage, size: 20 },
            });
            setReceipts(current => (nextPage === 0
                ? response.data.content
                : [...current, ...response.data.content]));
            setPage(nextPage);
            setHasMore(!response.data.last);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not load your receipts.') });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadReceipts(0); }, [loadReceipts]);

    // The storage areas are also used to name where an earlier receipt went.
    useEffect(() => {
        axiosInstance.get('/api/storage/overview')
            .then(res => setAreas(res.data.areas || []))
            .catch(() => {});
    }, []);

    const openForm = useCallback(async () => {
        setReceiving(true);
        setDone(null);
        setFormError('');
        try {
            const [productRes, summaryRes, storageRes] = await Promise.all([
                axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } }),
                axiosInstance.get('/api/product-listings/mine/summary'),
                axiosInstance.get('/api/storage/overview').catch(() => ({ data: { areas: [] } })),
            ]);
            setAreas(storageRes.data.areas || []);
            setProducts(productRes.data.content || []);
            const options = (summaryRes.data && summaryRes.data.branches) || [];
            setBranches(options);
            const main = options.find(item => item.main) || options[0];
            setBranchId(main ? main.id : '');
        } catch (err) {
            setFormError(errorText(err, 'Could not load your products.'));
        }
    }, []);

    // /seller/receive-stock?new=1 opens the form straight away.
    useEffect(() => {
        if (params.get('new') === '1') {
            openForm();
            setParams({}, { replace: true });
        }
    }, [params, setParams, openForm]);

    const closeForm = () => {
        setReceiving(false);
        setCart([]);
        setSearch('');
        setSupplierName('');
        setReference('');
        setNote('');
        setSource('SUPPLIER');
        setAreaId('');
        setFormError('');
        setDone(null);
        setScanNote(null);
        setCamera(false);
        requestKey.current = newKey();
    };

    const matches = useMemo(() => {
        const term = search.trim().toLowerCase();
        return products
            .filter(product => !term || product.title.toLowerCase().includes(term))
            .slice(0, 12);
    }, [products, search]);

    const addToCart = (product) => {
        setCart(current => (current.some(line => line.product.id === product.id)
            ? current
            : [...current, { product, quantity: 1, cost: '' }]));
        setSearch('');
    };

    // A scanned code puts the product in the list. Scanning it again adds one more unit.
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
            setCart(current => (current.some(line => line.product.id === product.id)
                ? current.map(line => (line.product.id === product.id
                    ? { ...line, quantity: String((Number(line.quantity) || 0) + 1) }
                    : line))
                : [...current, { product, quantity: 1, cost: '' }]));
            setScanNote({ bad: false, text: `Added ${product.title}` });
        } catch (err) {
            setScanNote({ bad: true, text: errorText(err, `No product has the barcode ${code}.`) });
        }
    };

    // A scanner types the code and presses Enter.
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

    const units = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);

    const record = async () => {
        setFormError('');
        if (cart.length === 0) {
            setFormError('Add at least one product.');
            return;
        }
        for (const line of cart) {
            const quantity = Number(line.quantity);
            if (!Number.isInteger(quantity) || quantity < 1) {
                setFormError(`Enter how many ${line.product.title} you received.`);
                return;
            }
            if (line.cost !== '' && (Number.isNaN(Number(line.cost)) || Number(line.cost) < 0)) {
                setFormError(`Check the cost for ${line.product.title}.`);
                return;
            }
        }
        if (branches.length > 0 && !branchId) {
            setFormError('Choose which branch the stock is going into.');
            return;
        }

        setSaving(true);
        try {
            const response = await axiosInstance.post('/api/stock-receipts', {
                requestKey: requestKey.current,
                branchId: branchId || null,
                source,
                supplierName: supplierName.trim() || null,
                reference: reference.trim() || null,
                note: note.trim() || null,
                storageAreaId: areaId || null,
                lines: cart.map(line => ({
                    productId: line.product.id,
                    quantity: Number(line.quantity),
                    unitCost: line.cost === '' ? null : Number(line.cost),
                })),
            });
            setDone(response.data);
            setCart([]);
            requestKey.current = newKey();
            loadReceipts(0);
        } catch (err) {
            setFormError(errorText(err, 'The receipt could not be recorded. Check your connection and try again.'));
        } finally {
            setSaving(false);
        }
    };

    const reverse = async (receipt) => {
        const reason = window.prompt(`Why is receipt ${receipt.receiptNumber} being reversed? The units will be taken back out of stock.`);
        if (!reason || !reason.trim()) return;
        try {
            await axiosInstance.post(`/api/stock-receipts/${receipt.id}/reverse`, { reason: reason.trim() });
            setNotice({ type: 'success', text: `Receipt ${receipt.receiptNumber} reversed.` });
            loadReceipts(0);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not reverse the receipt.') });
        }
    };

    const branchName = (id) => (branches.find(item => item.id === id) || {}).name;
    const areaName = (id) => (areas.find(item => item.id === id) || {}).name;
    const branchAreas = areas.filter(area => area.branchId === branchId);
    const sourceLabel = (key) => (SOURCES.find(([value]) => value === key) || [])[1] || key;

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.pageHeader}>
                    <div>
                        <h1 className={styles.pageTitle}>Receive stock</h1>
                        <p className={styles.pageSubtitle}>
                            Record stock that comes in from suppliers or other sources.
                        </p>
                    </div>
                    {!receiving && (
                        <button type="button" className={styles.primaryBtn} onClick={openForm}>
                            + Receive stock
                        </button>
                    )}
                </div>

                {notice && (
                    <div className={notice.type === 'error' ? styles.alertError : styles.alertSuccess}
                         role="alert">{notice.text}</div>
                )}

                {receiving && (
                    <div className={styles.sellCard}>
                        {done ? (
                            <div className={styles.receipt}>
                                <span className={styles.receiptIcon}><Icon name="check" size={28} /></span>
                                <h2 className={styles.sellTitle}>Stock received</h2>
                                <p className={styles.receiptNumber}>{done.receiptNumber}</p>
                                {done.storageAreaId && areaName(done.storageAreaId) && (
                                    <p className={styles.muted}>
                                        Kept in {areaName(done.storageAreaId)}. Move it to sellable stock when it is ready to sell.
                                    </p>
                                )}
                                <ul className={styles.receiptLines}>
                                    {done.lines.map(line => (
                                        <li key={line.productId}>
                                            <span>{line.title}</span>
                                            <span>+{line.quantity}</span>
                                        </li>
                                    ))}
                                </ul>
                                <div className={styles.actions}>
                                    <button type="button" className={styles.secondaryBtn} onClick={closeForm}>
                                        Done
                                    </button>
                                    <button type="button" className={styles.primaryBtn}
                                            onClick={() => { setDone(null); setFormError(''); }}>
                                        Receive more
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className={styles.sellHead}>
                                    <h2 className={styles.sellTitle}>New receipt</h2>
                                    <button type="button" className={styles.linkBtn} onClick={closeForm}>
                                        Cancel
                                    </button>
                                </div>

                                {formError && <div className={styles.alertError} role="alert">{formError}</div>}

                                <div className={styles.field}>
                                    <span className={styles.label}>Where did it come from?</span>
                                    <div className={styles.payRow}>
                                        {SOURCES.map(([key, label]) => (
                                            <button key={key} type="button"
                                                    className={`${styles.payBtn} ${source === key ? styles.payActive : ''}`}
                                                    onClick={() => setSource(key)}>{label}</button>
                                        ))}
                                    </div>
                                </div>

                                <div className={styles.twoCol}>
                                    <label className={styles.field}>
                                        <span className={styles.label}>Supplier (optional)</span>
                                        <input className={styles.input} value={supplierName} maxLength={150}
                                               onChange={e => setSupplierName(e.target.value)} />
                                    </label>
                                    <label className={styles.field}>
                                        <span className={styles.label}>Invoice or delivery note no. (optional)</span>
                                        <input className={styles.input} value={reference} maxLength={100}
                                               onChange={e => setReference(e.target.value)} />
                                    </label>
                                </div>

                                {branches.length > 0 && (
                                    <label className={styles.field}>
                                        <span className={styles.label}>Going into</span>
                                        <select className={styles.input} value={branchId}
                                                onChange={e => { setBranchId(e.target.value); setAreaId(''); }}>
                                            {branches.map(item => (
                                                <option key={item.id} value={item.id}>{item.name}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                {branchAreas.length > 0 && (
                                    <label className={styles.field}>
                                        <span className={styles.label}>Where is it kept?</span>
                                        <select className={styles.input} value={areaId}
                                                onChange={e => setAreaId(e.target.value)}>
                                            <option value="">Ready to sell (sellable stock)</option>
                                            {branchAreas.map(area => (
                                                <option key={area.id} value={area.id}>
                                                    Keep in {area.name} (not for sale yet)
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}

                                <label className={styles.field}>
                                    <span className={styles.label}>Scan a barcode or find a product</span>
                                    <input className={styles.input} type="search" value={search}
                                           ref={searchRef}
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
                                                    : 'No products match that.'}
                                            </p>
                                        ) : matches.map(product => (
                                            <button key={product.id} type="button" className={styles.result}
                                                    onClick={() => addToCart(product)}>
                                                <span className={styles.resultTitle}>{product.title}</span>
                                                <span className={styles.resultMeta}>
                                                    {product.stockQuantity} in stock now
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
                                                        {line.product.stockQuantity} in stock now
                                                    </span>
                                                </div>
                                                <label className={styles.priceBox}>
                                                    <span className={styles.label}>Quantity</span>
                                                    <input className={styles.input} type="number" min="1" step="1"
                                                           value={line.quantity}
                                                           onChange={e => changeLine(line.product.id, { quantity: e.target.value })} />
                                                </label>
                                                <label className={styles.priceBox}>
                                                    <span className={styles.label}>Cost each (R)</span>
                                                    <input className={styles.input} type="number" min="0" step="0.01"
                                                           placeholder="Optional" value={line.cost}
                                                           onChange={e => changeLine(line.product.id, { cost: e.target.value })} />
                                                </label>
                                                <button type="button" className={styles.removeBtn} aria-label="Remove"
                                                        onClick={() => removeLine(line.product.id)}>
                                                    <Icon name="close" size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <label className={styles.field}>
                                    <span className={styles.label}>Note (optional)</span>
                                    <input className={styles.input} value={note} maxLength={500}
                                           onChange={e => setNote(e.target.value)} />
                                </label>

                                <button type="button" className={styles.recordBtn}
                                        disabled={saving || cart.length === 0} onClick={record}>
                                    {saving ? 'Recording...' : `Record receipt · ${units} unit${units === 1 ? '' : 's'}`}
                                </button>
                            </>
                        )}
                    </div>
                )}

                <h2 className={styles.listTitle}>Recent receipts</h2>
                {loading ? (
                    <p className={styles.muted}>Loading your receipts...</p>
                ) : receipts.length === 0 ? (
                    <div className={styles.empty}>
                        <p className={styles.emptyTitle}>No stock received yet</p>
                        <p className={styles.muted}>Use "Receive stock" when a delivery arrives.</p>
                    </div>
                ) : (
                    <div className={styles.list}>
                        {receipts.map(receipt => {
                            const cost = receipt.lines.reduce(
                                (sum, line) => sum + (line.unitCost == null ? 0 : Number(line.unitCost) * line.quantity), 0);
                            const hasCost = receipt.lines.some(line => line.unitCost != null);
                            return (
                                <div key={receipt.id}
                                     className={`${styles.saleRow} ${receipt.status === 'REVERSED' ? styles.voided : ''}`}>
                                    <div className={styles.saleMain}>
                                        <span className={styles.saleNumber}>{receipt.receiptNumber}</span>
                                        <span className={styles.muted}>
                                            {new Date(receipt.createdAt).toLocaleString()}
                                            {' · '}{sourceLabel(receipt.source)}
                                            {receipt.supplierName ? ` · ${receipt.supplierName}` : ''}
                                            {receipt.reference ? ` · ${receipt.reference}` : ''}
                                            {receipt.branchId && branchName(receipt.branchId) ? ` · ${branchName(receipt.branchId)}` : ''}
                                            {receipt.storageAreaId && areaName(receipt.storageAreaId) ? ` · Kept in ${areaName(receipt.storageAreaId)}` : ''}
                                        </span>
                                        <span className={styles.saleItems}>
                                            {receipt.lines.map(line => `${line.quantity} × ${line.title}`).join(', ')}
                                        </span>
                                        {receipt.status === 'REVERSED' && (
                                            <span className={styles.voidNote}>Reversed: {receipt.reverseReason}</span>
                                        )}
                                    </div>
                                    <div className={styles.saleRight}>
                                        {hasCost && <strong>{money(cost)}</strong>}
                                        {receipt.status === 'RECEIVED' ? (
                                            <button type="button" className={styles.linkBtn}
                                                    onClick={() => reverse(receipt)}>Reverse</button>
                                        ) : (
                                            <span className={styles.badgeVoid}>Reversed</span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {hasMore && (
                            <button type="button" className={styles.secondaryBtn}
                                    onClick={() => loadReceipts(page + 1)}>Show more</button>
                        )}
                    </div>
                )}

                <div style={{ height: '72px' }} />
            </div>
        </SellerShell>
    );
}
