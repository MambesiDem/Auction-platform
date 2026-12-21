import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import BarcodeCamera, { cameraScanSupported } from '../../components/BarcodeCamera';
import styles from './SellerStorage.module.css';

const errorText = (err, fallback) => err.response?.data?.message || fallback;

// One product in one storage area, with the things a person does to it there.
function AreaLine({ product, line, busy, onMove, onDamage, onCount }) {
    const [quantity, setQuantity] = useState('');
    const amount = Number(quantity);
    const valid = Number.isInteger(amount) && amount >= 1;

    return (
        <div className={styles.areaLine}>
            <span className={styles.areaLineName}>{line.areaName}</span>
            <strong className={styles.areaLineQty}>{line.quantity}</strong>
            <input
                className={styles.qtyInput}
                type="number"
                min="0"
                step="1"
                placeholder="Qty"
                aria-label={`Quantity in ${line.areaName}`}
                value={quantity}
                onChange={e => setQuantity(e.target.value)}
            />
            <button type="button" className={styles.smallBtn} disabled={busy || !valid}
                    onClick={() => onMove(product, line, amount)}>
                Move to sellable
            </button>
            <button type="button" className={styles.smallBtn} disabled={busy || !valid}
                    onClick={() => onDamage(product, line, amount)}>
                Damaged
            </button>
            <button type="button" className={styles.smallBtn}
                    disabled={busy || quantity === '' || !Number.isInteger(amount) || amount < 0}
                    onClick={() => onCount(product, line, amount)}>
                Set count
            </button>
        </div>
    );
}

// Stock that is kept but not for sale yet. Sellable stock is what every sale draws on.
export default function SellerStorage() {
    const [data, setData] = useState(null);
    const [branches, setBranches] = useState([]);
    const [products, setProducts] = useState([]);
    const [notice, setNotice] = useState(null);
    const [busy, setBusy] = useState(false);
    const [scanText, setScanText] = useState('');
    const [scanned, setScanned] = useState(null);
    const [scanNote, setScanNote] = useState(null);
    const [camera, setCamera] = useState(false);

    const [newBranch, setNewBranch] = useState('');
    const [newName, setNewName] = useState('');

    const [awayProduct, setAwayProduct] = useState('');
    const [awayArea, setAwayArea] = useState('');
    const [awayQuantity, setAwayQuantity] = useState('');

    const load = useCallback(async () => {
        try {
            const [overview, summary, productRes] = await Promise.all([
                axiosInstance.get('/api/storage/overview'),
                axiosInstance.get('/api/product-listings/mine/summary'),
                axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } }),
            ]);
            setData(overview.data);
            const options = (summary.data && summary.data.branches) || [];
            setBranches(options);
            setNewBranch(current => current || (options.find(b => b.main) || options[0] || {}).id || '');
            setProducts(productRes.data.content || []);
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'Could not load your storage. Please try again.') });
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    // Every change comes back as the fresh overview, so the page never shows old numbers.
    const run = async (request, success) => {
        setBusy(true);
        setNotice(null);
        try {
            const res = await request();
            setData(res.data);
            if (success) setNotice({ type: 'success', text: success });
            // The sellable numbers on the product list changed too.
            const productRes = await axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } });
            setProducts(productRes.data.content || []);
            return true;
        } catch (err) {
            setNotice({ type: 'error', text: errorText(err, 'That did not work. Please try again.') });
            return false;
        } finally {
            setBusy(false);
        }
    };

    const addArea = async (e) => {
        e.preventDefault();
        const ok = await run(
            () => axiosInstance.post('/api/storage/areas', { branchId: newBranch, name: newName.trim() }),
            'Storage area added.'
        );
        if (ok) setNewName('');
    };

    const rename = (area) => {
        const name = window.prompt('New name for this storage area', area.name);
        if (!name || !name.trim() || name.trim() === area.name) return;
        run(() => axiosInstance.put(`/api/storage/areas/${area.id}`, { name: name.trim() }), 'Renamed.');
    };

    const close = (area) => {
        if (!window.confirm(`Close ${area.name}? It has to be empty first.`)) return;
        run(() => axiosInstance.delete(`/api/storage/areas/${area.id}`), `${area.name} closed.`);
    };

    const moveToSellable = (product, line, quantity) => run(
        () => axiosInstance.post('/api/storage/move-to-sellable',
            { productId: product.id, areaId: line.areaId, quantity }),
        `${quantity} × ${product.title} moved to sellable stock.`
    );

    const damaged = (product, line, quantity) => run(
        () => axiosInstance.post('/api/storage/adjust', {
            productId: product.id, areaId: line.areaId, amount: -quantity,
            reason: 'DAMAGED', note: 'Damaged or lost in storage',
        }),
        `${quantity} × ${product.title} written off as damaged.`
    );

    const count = (product, line, quantity) => {
        const note = window.prompt(`Counted ${quantity} of ${product.title} in ${line.areaName}. Add a note for the count.`);
        if (!note || !note.trim()) return;
        run(
            () => axiosInstance.post('/api/storage/stocktake', {
                productId: product.id, areaId: line.areaId, quantity, note: note.trim(),
            }),
            `Count saved: ${quantity} × ${product.title} in ${line.areaName}.`
        );
    };

    const putAway = async (e) => {
        e.preventDefault();
        const ok = await run(
            () => axiosInstance.post('/api/storage/move-to-storage', {
                productId: awayProduct, areaId: awayArea, quantity: Number(awayQuantity),
            }),
            'Put away in storage. Those units are no longer for sale.'
        );
        if (ok) setAwayQuantity('');
    };

    const sellableProducts = useMemo(
        () => products.filter(p => p.stockQuantity > 0), [products]);

    if (!data) {
        return (
            <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
                <div className={styles.content}>
                    <h1 className={styles.title}>Storage</h1>
                    {notice ? <div className={styles.error}>{notice.text}</div> : <p className={styles.muted}>Loading…</p>}
                </div>
            </SellerShell>
        );
    }

    const hasAreas = data.areas.length > 0;
    const awayValid = awayProduct && awayArea && Number.isInteger(Number(awayQuantity)) && Number(awayQuantity) >= 1;

    // Count by scanning: the scanned product is shown on its own, ready for "Set count".
    const findByCode = async (rawCode) => {
        const code = String(rawCode || '').trim();
        if (!code) return;
        setScanNote(null);
        try {
            const res = await axiosInstance.get('/api/barcodes/lookup', { params: { code } });
            setScanned(res.data.id);
            const inStorage = data && data.products.some(item => item.id === res.data.id);
            setScanNote({
                bad: !inStorage,
                text: inStorage
                    ? `Showing ${res.data.title}. Count it and press Set count.`
                    : `${res.data.title} has nothing in storage.`,
            });
        } catch (err) {
            setScanNote({ bad: true, text: errorText(err, `No product has the barcode ${code}.`) });
        }
    };

    const onScanKey = (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const code = scanText;
        setScanText('');
        findByCode(code);
    };

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Storage</h1>
                        <p className={styles.subtitle}>
                            Stock that is kept but not for sale yet. Move it to sellable stock when it is ready,
                            and online and counter sales both draw from that one pool.
                        </p>
                    </div>
                    <div className={styles.actions}>
                        <Link to="/seller/inventory" className={styles.btn}>Inventory</Link>
                        <Link to="/seller/receive-stock?new=1" className={`${styles.btn} ${styles.btnPrimary}`}>
                            Receive stock
                        </Link>
                    </div>
                </div>

                {notice && (
                    <div className={notice.type === 'error' ? styles.error : styles.success} role="alert">
                        {notice.text}
                    </div>
                )}

                <div className={styles.kpis}>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>Sellable</span>
                        <span className={styles.kpiValue}>{data.sellableUnits}</span>
                        <span className={styles.kpiNote}>Ready for online and counter sales</span>
                    </div>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>In storage</span>
                        <span className={styles.kpiValue}>{data.storedUnits}</span>
                        <span className={styles.kpiNote}>Not for sale yet</span>
                    </div>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>Total stock</span>
                        <span className={styles.kpiValue}>{data.totalUnits}</span>
                        <span className={styles.kpiNote}>Sellable plus storage</span>
                    </div>
                </div>

                <div className={styles.panel}>
                    <h2 className={styles.panelTitle}>Storage areas</h2>
                    {branches.length === 0 ? (
                        <p className={styles.muted}>
                            Storage areas sit inside a branch. <Link to="/seller/branches">Add a branch</Link> first.
                        </p>
                    ) : (
                        <>
                            {hasAreas ? (
                                <div className={styles.areas}>
                                    {data.areas.map(area => (
                                        <div key={area.id} className={styles.area}>
                                            <div className={styles.areaMain}>
                                                <strong>{area.name}</strong>
                                                <span className={styles.muted}>
                                                    {area.branchName} · {area.units} unit{area.units === 1 ? '' : 's'}
                                                    {' · '}{area.products} product{area.products === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <button type="button" className={styles.linkBtn} disabled={busy}
                                                    onClick={() => rename(area)}>Rename</button>
                                            <button type="button" className={styles.linkBtn} disabled={busy}
                                                    onClick={() => close(area)}>Close</button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className={styles.muted}>
                                    No storage areas yet. Add one, such as Back room or Warehouse.
                                </p>
                            )}
                            <form className={styles.form} onSubmit={addArea}>
                                {branches.length > 1 && (
                                    <select className={styles.select} value={newBranch}
                                            aria-label="Branch"
                                            onChange={e => setNewBranch(e.target.value)}>
                                        {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                                    </select>
                                )}
                                <input className={styles.input} value={newName} maxLength={60}
                                       placeholder="New storage area, e.g. Back room"
                                       aria-label="Storage area name"
                                       onChange={e => setNewName(e.target.value)} />
                                <button type="submit" className={styles.primary}
                                        disabled={busy || !newBranch || newName.trim().length < 2}>
                                    Add area
                                </button>
                            </form>
                        </>
                    )}
                </div>

                <div className={styles.panel}>
                    <h2 className={styles.panelTitle}>What is in storage</h2>
                    <div className={styles.form}>
                        <input className={styles.input} value={scanText} aria-label="Scan a barcode"
                               placeholder="Scan a barcode to find a product"
                               onChange={e => setScanText(e.target.value)} onKeyDown={onScanKey} />
                        {cameraScanSupported() && (
                            <button type="button" className={styles.smallBtn}
                                    onClick={() => setCamera(open => !open)}>
                                {camera ? 'Close camera' : 'Scan with camera'}
                            </button>
                        )}
                        {scanned && (
                            <button type="button" className={styles.smallBtn}
                                    onClick={() => { setScanned(null); setScanNote(null); }}>
                                Show all
                            </button>
                        )}
                    </div>
                    {camera && (
                        <BarcodeCamera onScan={findByCode} onClose={() => setCamera(false)} />
                    )}
                    {scanNote && (
                        <p className={styles.muted} role="status"
                           style={scanNote.bad ? { color: '#b42318' } : undefined}>{scanNote.text}</p>
                    )}
                    {data.products.length === 0 ? (
                        <p className={styles.muted}>
                            Nothing is kept in storage. Choose where stock is kept when you receive it, or put sellable stock away below.
                        </p>
                    ) : data.products.filter(product => !scanned || product.id === scanned).map(product => (
                        <div key={product.id} className={styles.product}>
                            <div className={styles.productHead}>
                                <span className={styles.productTitle}>{product.title}</span>
                                <span className={styles.muted}>
                                    Sellable {product.sellable}
                                    {product.areas.map(a => ` · ${a.areaName} ${a.quantity}`).join('')}
                                    {' · '}Total {product.total}
                                </span>
                            </div>
                            {product.areas.map(line => (
                                <AreaLine key={line.areaId} product={product} line={line} busy={busy}
                                          onMove={moveToSellable} onDamage={damaged} onCount={count} />
                            ))}
                        </div>
                    ))}
                </div>

                {hasAreas && (
                    <div className={styles.panel}>
                        <h2 className={styles.panelTitle}>Put sellable stock away</h2>
                        <p className={styles.muted}>
                            Take units off sale and keep them in a storage area. Buyers can no longer see or buy them.
                        </p>
                        <form className={styles.form} onSubmit={putAway}>
                            <select className={styles.select} value={awayProduct} aria-label="Product"
                                    onChange={e => setAwayProduct(e.target.value)}>
                                <option value="">Choose a product</option>
                                {sellableProducts.map(p => (
                                    <option key={p.id} value={p.id}>{p.title} ({p.stockQuantity} sellable)</option>
                                ))}
                            </select>
                            <select className={styles.select} value={awayArea} aria-label="Storage area"
                                    onChange={e => setAwayArea(e.target.value)}>
                                <option value="">Choose an area</option>
                                {data.areas.map(a => (
                                    <option key={a.id} value={a.id}>{a.name} ({a.branchName})</option>
                                ))}
                            </select>
                            <input className={styles.qtyInput} type="number" min="1" step="1" placeholder="Qty"
                                   aria-label="Quantity" value={awayQuantity}
                                   onChange={e => setAwayQuantity(e.target.value)} />
                            <button type="submit" className={styles.primary} disabled={busy || !awayValid}>
                                Put away
                            </button>
                        </form>
                    </div>
                )}
            </div>
        </SellerShell>
    );
}
