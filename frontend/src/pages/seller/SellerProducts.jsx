import { code128Svg } from '../../components/barcode128';
import { useCallback, useEffect, useRef, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import { uploadToCloudinary, UploadError } from '../../utils/uploadToCloudinary';
import ImagePicker from '../../components/ImagePicker';
import SellerShell from '../../components/SellerShell';
import styles from './SellerProducts.module.css';

import Icon from '../../components/Icon';
const TABS = [
    ['ALL', 'All'],
    ['DRAFT', 'Drafts'],
    ['PUBLISHED', 'Published'],
    ['LOW', 'Low stock'],
    ['HISTORY', 'Stock history'],
];

const CONDITIONS = [
    ['NEW', 'New'],
    ['LIKE_NEW', 'Like new'],
    ['GOOD', 'Good'],
    ['FAIR', 'Fair'],
];

const CATEGORY_SUGGESTIONS = [
    'Electronics', 'Fashion', 'Furniture', 'Vehicles',
    'Art', 'Collectables', 'Home', 'Other',
];

// sign: +1 adds units, -1 removes units, 0 means the seller chooses.
const ADJUST_REASONS = [
    ['RESTOCK', 'Restock (units added)', 1],
    ['SOLD_IN_STORE', 'Sold in store', -1],
    ['DAMAGED', 'Damaged or lost', -1],
    ['CORRECTION', 'Correction', 0],
];

const REASON_LABELS = {
    INITIAL: 'Listing created',
    RESTOCK: 'Restock',
    SOLD_IN_STORE: 'Sold in store',
    DAMAGED: 'Damaged or lost',
    CORRECTION: 'Correction',
    STOCKTAKE: 'Stocktake',
    ONLINE_SALE: 'Online sale',
    RESERVATION_RELEASED: 'Reservation released',
    TRANSFER_IN: 'Moved in',
    TRANSFER_OUT: 'Moved out',
    AUCTION_COMMIT: 'Set aside for an auction',
    AUCTION_RELEASED: 'Returned from an auction',
};

const EMPTY_FORM = {
    title: '',
    description: '',
    category: '',
    condition: 'NEW',
    unitPrice: '',
    stockQuantity: '1',
};

const MAX_IMAGES = 6;

const money = (value) => `R${Number(value).toFixed(2)}`;

const conditionLabel = (value) => {
    const match = CONDITIONS.find(([key]) => key === value);
    return match ? match[1] : value;
};

const errorText = (err, fallback) => err.response?.data?.message || fallback;

/* ---------- Product form (create and edit) ---------- */

function ProductForm({ initial, withStock, submitLabel, idPrefix, onSubmit, onCancel }) {
    const [form, setForm] = useState(initial);
    // Pictures in order. The first is the cover. Existing ones keep their link; new ones are uploaded on save.
    const [images, setImages] = useState(() =>
        (initial.imageUrls || []).map(url => ({ key: url, url })));
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');

    // Previews of newly picked files are released when they are removed or the form closes.
    const imagesRef = useRef(images);
    imagesRef.current = images;
    useEffect(() => () => {
        imagesRef.current.forEach(image => { if (image.preview) URL.revokeObjectURL(image.preview); });
    }, []);

    const handleChange = (event) => {
        const { name, value } = event.target;
        setForm(current => ({ ...current, [name]: value }));
    };

    // The picker has already shrunk the picture, so large phone photos are fine.
    const handlePick = useCallback((picked) => {
        setError('');
        setImages(current => {
            if (current.length >= MAX_IMAGES) {
                setError(`An item can have up to ${MAX_IMAGES} pictures.`);
                return current;
            }
            return [...current, { key: `f${Date.now()}${current.length}`, file: picked, preview: URL.createObjectURL(picked) }];
        });
    }, []);

    const removeImageAt = (index) => setImages(current => {
        const gone = current[index];
        if (gone && gone.preview) URL.revokeObjectURL(gone.preview);
        return current.filter((_, i) => i !== index);
    });

    const makeCover = (index) => setImages(current =>
        [current[index], ...current.filter((_, i) => i !== index)]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (working) return;
        setError('');

        const title = form.title.trim();
        const description = form.description.trim();
        const category = form.category.trim();
        const priceText = String(form.unitPrice).trim();
        const quantity = Number(form.stockQuantity);

        if (!title || !description || !category) {
            setError('Enter a title, description and category.');
            return;
        }
        if (!/^\d{1,17}(\.\d{1,2})?$/.test(priceText) || Number(priceText) <= 0) {
            setError('Enter a positive unit price with at most two decimal places.');
            return;
        }
        if (withStock && (!Number.isInteger(quantity) || quantity < 0 || quantity > 1000000)) {
            setError('Starting stock must be a whole number, zero or more.');
            return;
        }

        setWorking(true);
        try {
            // Upload the new pictures, keeping the order the seller chose.
            const imageUrls = [];
            for (const image of images) {
                if (image.url) {
                    imageUrls.push(image.url);
                    continue;
                }
                try {
                    imageUrls.push(await uploadToCloudinary(image.file));
                } catch (uploadErr) {
                    setError(uploadErr instanceof UploadError
                        ? uploadErr.message
                        : 'A picture could not be uploaded. Check your connection and try again.');
                    return;
                }
            }

            const payload = {
                title,
                description,
                category,
                condition: form.condition,
                unitPrice: priceText,
            };
            if (withStock) payload.stockQuantity = quantity;
            payload.imageUrls = imageUrls;

            await onSubmit(payload);
        } catch (err) {
            setError(errorText(err, 'Could not save. Refresh the list and try again.'));
        } finally {
            setWorking(false);
        }
    };

    return (
        <form onSubmit={handleSubmit}>
            {error && <div className={styles.alertError} role="alert">{error}</div>}

            <fieldset className={styles.fieldset} disabled={working}>
                <div className={styles.formGrid}>
                    <div className={`${styles.field} ${styles.full}`}>
                        <label className={styles.label} htmlFor={`${idPrefix}-title`}>Title</label>
                        <input id={`${idPrefix}-title`} className={styles.input} name="title"
                               value={form.title} onChange={handleChange} maxLength={200} required />
                    </div>

                    <div className={`${styles.field} ${styles.full}`}>
                        <label className={styles.label} htmlFor={`${idPrefix}-desc`}>Description</label>
                        <textarea id={`${idPrefix}-desc`} className={styles.textarea} name="description"
                                  value={form.description} onChange={handleChange} maxLength={10000}
                                  rows={3} required />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor={`${idPrefix}-cat`}>Category</label>
                        <input id={`${idPrefix}-cat`} className={styles.input} name="category"
                               value={form.category} onChange={handleChange} maxLength={100}
                               list={`${idPrefix}-cats`} required />
                        <datalist id={`${idPrefix}-cats`}>
                            {CATEGORY_SUGGESTIONS.map(c => <option key={c} value={c} />)}
                        </datalist>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor={`${idPrefix}-cond`}>Condition</label>
                        <select id={`${idPrefix}-cond`} className={styles.input} name="condition"
                                value={form.condition} onChange={handleChange}>
                            {CONDITIONS.map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor={`${idPrefix}-price`}>Price per unit (R)</label>
                        <input id={`${idPrefix}-price`} className={styles.input} type="number"
                               name="unitPrice" value={form.unitPrice} onChange={handleChange}
                               min="0.01" step="0.01" required />
                    </div>

                    {withStock && (
                        <div className={styles.field}>
                            <label className={styles.label} htmlFor={`${idPrefix}-qty`}>Starting stock</label>
                            <input id={`${idPrefix}-qty`} className={styles.input} type="number"
                                   name="stockQuantity" value={form.stockQuantity} onChange={handleChange}
                                   min="0" max="1000000" step="1" required />
                            <span className={styles.hint}>
                                Use one product for identical units. Enter 0 if the stock is not here yet:
                                you can receive it into storage and put it on sale when you publish.
                            </span>
                        </div>
                    )}

                    <div className={`${styles.field} ${styles.full}`}>
                        <span className={styles.label}>Pictures (optional, up to {MAX_IMAGES})</span>
                        <span className={styles.hint}>The first picture is the cover buyers see in lists.</span>

                        {images.length > 0 && (
                            <div className={styles.thumbGrid}>
                                {images.map((image, index) => (
                                    <div key={image.key} className={styles.thumbItem}>
                                        <img src={image.preview || image.url}
                                             alt={`Item view ${index + 1}`} className={styles.thumbImg} />
                                        {index === 0 && <span className={styles.coverTag}>Cover</span>}
                                        <div className={styles.thumbActions}>
                                            {index > 0 && (
                                                <button type="button" className={styles.linkBtn}
                                                        onClick={() => makeCover(index)}>Make cover</button>
                                            )}
                                            <button type="button" className={styles.linkDanger}
                                                    onClick={() => removeImageAt(index)}>Remove</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {images.length < MAX_IMAGES && (
                            <ImagePicker onPick={handlePick} onError={setError} disabled={working} />
                        )}
                    </div>
                </div>

                <div className={styles.formActions}>
                    {onCancel && (
                        <button type="button" className={styles.cancelBtn} onClick={onCancel}>
                            Cancel
                        </button>
                    )}
                    <button type="submit" className={styles.submitBtn} disabled={working}>
                        {working ? 'Saving...' : submitLabel}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}

/* ---------- Publish dialog ---------- */

// Publishing needs units on sale. They can already be on sale, or be brought out of storage now.
function PublishDialog({ listing, onClose, onDone }) {
    const [areas, setAreas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [useStorage, setUseStorage] = useState(false);
    const [areaId, setAreaId] = useState('');
    const [quantity, setQuantity] = useState('1');
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        axiosInstance.get('/api/storage/overview')
            .then(res => {
                if (cancelled) return;
                const product = (res.data.products || []).find(item => item.id === listing.id);
                const lines = ((product && product.areas) || []).filter(line => line.quantity > 0);
                setAreas(lines);
                if (lines.length > 0) {
                    setAreaId(lines[0].areaId);
                    setQuantity(String(lines[0].quantity));
                    // Nothing on sale yet: the only way to publish is to use stored stock.
                    if (listing.stockQuantity < 1) setUseStorage(true);
                }
            })
            .catch(() => { /* publishing from what is on sale still works */ })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [listing.id, listing.stockQuantity]);

    const chosen = areas.find(line => line.areaId === areaId);
    const onSale = listing.stockQuantity + (useStorage ? Number(quantity) || 0 : 0);
    const canPublish = useStorage ? Boolean(chosen) : listing.stockQuantity > 0;

    const submit = async () => {
        if (working) return;
        setError('');
        const count = Number(quantity);
        if (useStorage && (!Number.isInteger(count) || count < 1 || count > chosen.quantity)) {
            setError(`Enter a whole number from 1 to ${chosen.quantity}.`);
            return;
        }
        setWorking(true);
        try {
            await axiosInstance.post(
                `/api/product-listings/${listing.id}/publish`,
                useStorage ? { storageAreaId: areaId, quantity: count } : {});
            onDone();
        } catch (err) {
            setError(errorText(err, 'Could not publish. Refresh and try again.'));
        } finally {
            setWorking(false);
        }
    };

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Publish product">
            <div className={styles.dialog}>
                <h2 className={styles.formTitle}>Publish "{listing.title}"</h2>
                {error && <div className={styles.alertError} role="alert">{error}</div>}

                {loading ? (
                    <p className={styles.loading}>Checking your stock...</p>
                ) : (
                    <>
                        <p className={styles.pageSubtitle}>
                            {listing.stockQuantity} on sale now at {money(listing.unitPrice)} each.
                        </p>

                        {areas.length > 0 && (
                            <>
                                <label className={styles.label}>
                                    <input type="checkbox" checked={useStorage}
                                           onChange={e => setUseStorage(e.target.checked)} />
                                    {' '}Use existing stock from storage
                                </label>

                                {useStorage && (
                                    <div className={styles.formGrid}>
                                        <div className={styles.field}>
                                            <label className={styles.label} htmlFor="pub-area">Take it from</label>
                                            <select id="pub-area" className={styles.input} value={areaId}
                                                    onChange={e => {
                                                        setAreaId(e.target.value);
                                                        const line = areas.find(a => a.areaId === e.target.value);
                                                        if (line) setQuantity(String(line.quantity));
                                                    }}>
                                                {areas.map(line => (
                                                    <option key={line.areaId} value={line.areaId}>
                                                        {line.areaName} ({line.quantity})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className={styles.field}>
                                            <label className={styles.label} htmlFor="pub-qty">How many to put on sale</label>
                                            <input id="pub-qty" className={styles.input} type="number"
                                                   min="1" max={chosen ? chosen.quantity : 1} step="1"
                                                   value={quantity} onChange={e => setQuantity(e.target.value)} />
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {!canPublish ? (
                            <p className={styles.pageSubtitle}>
                                This product has no stock to sell. Receive stock first, then publish.
                            </p>
                        ) : (
                            <p className={styles.pageSubtitle}>
                                Buyers will be able to buy up to {onSale}.
                            </p>
                        )}
                    </>
                )}

                <div className={styles.formActions}>
                    <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={working}>
                        Cancel
                    </button>
                    <button type="button" className={styles.submitBtn} onClick={submit}
                            disabled={working || loading || !canPublish}>
                        {working ? 'Publishing...' : 'Publish'}
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ---------- Variants dialog ---------- */

// Another size or colour of the same product. It becomes its own listing with its own stock and barcode.
function VariantDialog({ listing, onClose, onDone }) {
    const [label, setLabel] = useState('');
    const [sourceLabel, setSourceLabel] = useState('');
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');
    const needsOwnLabel = !listing.variantGroupId;

    const submit = async (event) => {
        event.preventDefault();
        if (working) return;
        setError('');
        setWorking(true);
        try {
            await axiosInstance.post(`/api/product-listings/${listing.id}/variants`, {
                label: label.trim(),
                sourceLabel: needsOwnLabel ? sourceLabel.trim() : undefined,
            });
            onDone(label.trim());
        } catch (err) {
            setError(errorText(err, 'Could not add the variant.'));
        } finally {
            setWorking(false);
        }
    };

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Add a variant">
            <div className={styles.dialog}>
                <h2 className={styles.formTitle}>Add a variant</h2>
                <p className={styles.pageSubtitle}>
                    {listing.title}. A variant is another size or colour. It is saved as a draft with the same
                    details and no stock. You can then receive stock for it and print its own barcode.
                </p>
                {error && <div className={styles.alertError} role="alert">{error}</div>}
                <form onSubmit={submit}>
                    <div className={styles.formGrid}>
                        {needsOwnLabel && (
                            <div className={`${styles.field} ${styles.full}`}>
                                <label className={styles.label} htmlFor="var-own">What is this product called as a variant?</label>
                                <input id="var-own" className={styles.input} value={sourceLabel} maxLength={80}
                                       placeholder="e.g. Size S" onChange={e => setSourceLabel(e.target.value)} required />
                            </div>
                        )}
                        <div className={`${styles.field} ${styles.full}`}>
                            <label className={styles.label} htmlFor="var-new">Name of the new variant</label>
                            <input id="var-new" className={styles.input} value={label} maxLength={80}
                                   placeholder="e.g. Size M, or Red" autoFocus
                                   onChange={e => setLabel(e.target.value)} required />
                        </div>
                    </div>
                    <div className={styles.formActions}>
                        <button type="button" className={styles.cancelBtn} onClick={onClose} disabled={working}>Cancel</button>
                        <button type="submit" className={styles.submitBtn} disabled={working || !label.trim()}>
                            {working ? 'Adding...' : 'Add variant'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/* ---------- Barcodes dialog ---------- */

function BarcodePicture({ code }) {
    const bars = code128Svg(code);
    if (!bars) return <span className={styles.hint}>This code cannot be drawn as a label.</span>;
    return (
        <svg viewBox={`0 0 ${bars.width} 60`} width="100%" height="60" preserveAspectRatio="none"
             role="img" aria-label={`Barcode ${code}`}>
            <rect width={bars.width} height="60" fill="#fff" />
            <path d={bars.path} fill="#000" />
        </svg>
    );
}

function printLabel(listing, code) {
    const bars = code128Svg(code);
    if (!bars) return;
    const esc = text => String(text).replace(/[&<>"]/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const win = window.open('', '_blank', 'width=420,height=360');
    if (!win) return;
    win.document.write(`<!doctype html><title>Label</title>
<style>body{font-family:Arial,sans-serif;margin:0;padding:12px;text-align:center}
.l{width:60mm;margin:0 auto}.t{font-size:12px;font-weight:700}.p{font-size:14px;margin:2px 0}
.c{font-family:monospace;font-size:12px;letter-spacing:1px}@media print{@page{margin:4mm}}</style>
<div class="l"><div class="t">${esc(listing.title)}</div>
<div class="p">R${Number(listing.unitPrice).toFixed(2)}</div>
<svg viewBox="0 0 ${bars.width} 60" width="100%" height="50" preserveAspectRatio="none">
<rect width="${bars.width}" height="60" fill="#fff"/><path d="${bars.path}" fill="#000"/></svg>
<div class="c">${esc(code)}</div></div>
<script>window.onload=function(){window.print()}</script>`);
    win.document.close();
}

function BarcodeDialog({ listing, onClose }) {
    const [codes, setCodes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [typed, setTyped] = useState('');
    const [working, setWorking] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        axiosInstance.get(`/api/barcodes/product/${listing.id}`)
            .then(res => { if (!cancelled) setCodes(res.data); })
            .catch(err => { if (!cancelled) setError(errorText(err, 'Could not load the barcodes.')); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [listing.id]);

    const run = async (request, after) => {
        if (working) return;
        setWorking(true);
        setError('');
        try {
            const res = await request();
            setCodes(res.data);
            if (after) after();
        } catch (err) {
            setError(errorText(err, 'Could not save the barcode.'));
        } finally {
            setWorking(false);
        }
    };

    const addTyped = (event) => {
        event.preventDefault();
        if (!typed.trim()) return;
        run(() => axiosInstance.post(`/api/barcodes/product/${listing.id}`, { code: typed.trim() }),
            () => setTyped(''));
    };

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Barcodes">
            <div className={styles.dialog}>
                <h2 className={styles.formTitle}>Barcodes</h2>
                <p className={styles.pageSubtitle}>
                    {listing.title}. Scan the code on the pack, or make your own and print a label.
                </p>
                {error && <div className={styles.alertError} role="alert">{error}</div>}

                <form onSubmit={addTyped} className={styles.formGrid}>
                    <div className={`${styles.field} ${styles.full}`}>
                        <label className={styles.label} htmlFor="bc-code">Scan or type a barcode</label>
                        <input id="bc-code" className={styles.input} value={typed} autoFocus
                               onChange={e => setTyped(e.target.value)} maxLength={48}
                               placeholder="Point the scanner here and scan" />
                    </div>
                    <div className={styles.formActions}>
                        <button type="submit" className={styles.submitBtn} disabled={working || !typed.trim()}>
                            Add barcode
                        </button>
                        <button type="button" className={styles.ghostBtn} disabled={working}
                                onClick={() => run(() => axiosInstance.post(
                                    `/api/barcodes/product/${listing.id}/generate`))}>
                            Make a barcode
                        </button>
                    </div>
                </form>

                {loading ? (
                    <p className={styles.loading}>Loading...</p>
                ) : codes.length === 0 ? (
                    <p className={styles.pageSubtitle}>No barcodes yet.</p>
                ) : (
                    <div className={styles.list}>
                        {codes.map(item => (
                            <div key={item.id} style={{ borderTop: '1px solid #e5e7eb', padding: '10px 0' }}>
                                <BarcodePicture code={item.code} />
                                <div style={{ display: 'flex', justifyContent: 'space-between',
                                              alignItems: 'center', gap: 8, marginTop: 4 }}>
                                    <span>{item.code} <span className={styles.hint}>
                                        ({item.internal ? 'made here' : 'from the pack'})</span></span>
                                    <span>
                                        <button type="button" className={styles.ghostBtn}
                                                onClick={() => printLabel(listing, item.code)}>Print label</button>
                                        <button type="button" className={styles.linkDanger} disabled={working}
                                                onClick={() => {
                                                    if (window.confirm(`Remove barcode ${item.code}?`)) {
                                                        run(() => axiosInstance.delete(`/api/barcodes/${item.id}`));
                                                    }
                                                }}>Remove</button>
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className={styles.formActions}>
                    <button type="button" className={styles.cancelBtn} onClick={onClose}>Close</button>
                </div>
            </div>
        </div>
    );
}

/* ---------- Adjust stock dialog ---------- */

function AdjustDialog({ listing, branches, onClose, onDone }) {
    const hasBranches = branches.length > 0;
    const mainBranch = branches.find(branch => branch.main) || branches[0];
    const [branchId, setBranchId] = useState(mainBranch ? mainBranch.id : '');
    const [mode, setMode] = useState('adjust');
    const [reason, setReason] = useState('RESTOCK');
    const [direction, setDirection] = useState(1);
    const [amount, setAmount] = useState('');
    const [count, setCount] = useState('');
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const reasonRow = ADJUST_REASONS.find(([key]) => key === reason);
    const sign = reasonRow[2] === 0 ? direction : reasonRow[2];
    const amountNumber = Number(amount);
    const countNumber = Number(count);

    // Stock at the chosen branch. Without branches it is the whole stock.
    const bucket = hasBranches
        ? (listing.branches || []).find(item => item.branchId === branchId)
        : null;
    const available = hasBranches ? (bucket ? bucket.quantity : 0) : listing.stockQuantity;
    const branchName = hasBranches
        ? (branches.find(branch => branch.id === branchId) || {}).name
        : null;

    const preview = mode === 'adjust'
        ? (Number.isInteger(amountNumber) && amountNumber > 0
            ? available + sign * amountNumber : null)
        : (count !== '' && Number.isInteger(countNumber) && countNumber >= 0 ? countNumber : null);

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving) return;
        setError('');

        const trimmedNote = note.trim();

        if (mode === 'adjust') {
            if (!Number.isInteger(amountNumber) || amountNumber < 1 || amountNumber > 1000000) {
                setError('Enter a whole number of units, at least 1.');
                return;
            }
            if (reason === 'CORRECTION' && !trimmedNote) {
                setError('Add a short note explaining the correction.');
                return;
            }
            if (preview < 0) {
                setError(`Stock cannot go below zero. There are only ${available} ${hasBranches ? 'at this branch' : 'in stock'}.`);
                return;
            }
        } else {
            if (count === '' || !Number.isInteger(countNumber) || countNumber < 0 || countNumber > 1000000) {
                setError('Enter the counted quantity as a whole number, zero or more.');
                return;
            }
            if (!trimmedNote) {
                setError('Add a note for the stocktake.');
                return;
            }
        }

        setSaving(true);
        try {
            const response = mode === 'adjust'
                ? await axiosInstance.post(
                    `/api/product-listings/${listing.id}/stock-adjustments`,
                    {
                        branchId: hasBranches ? branchId : null,
                        amount: sign * amountNumber,
                        reason,
                        note: trimmedNote || null,
                    })
                : await axiosInstance.post(
                    `/api/product-listings/${listing.id}/stocktake`,
                    {
                        branchId: hasBranches ? branchId : null,
                        quantity: countNumber,
                        note: trimmedNote,
                    });
            onDone(response.data);
        } catch (err) {
            setError(errorText(err, 'Could not change the stock. Refresh and try again.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Adjust stock">
            <div className={styles.dialog}>
                <h2 className={styles.formTitle}>Adjust stock</h2>
                <p className={styles.pageSubtitle}>
                    {listing.title} · {listing.stockQuantity} in stock now
                    {hasBranches && branchName ? ` · ${available} at ${branchName}` : ''}
                </p>

                <div className={styles.modeSwitch}>
                    <button type="button"
                            className={`${styles.tab} ${mode === 'adjust' ? styles.tabActive : ''}`}
                            onClick={() => { setMode('adjust'); setError(''); }}>
                        Add or remove
                    </button>
                    <button type="button"
                            className={`${styles.tab} ${mode === 'count' ? styles.tabActive : ''}`}
                            onClick={() => { setMode('count'); setError(''); }}>
                        Stocktake
                    </button>
                </div>

                {error && <div className={styles.alertError} role="alert">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <fieldset className={styles.fieldset} disabled={saving}>
                        {hasBranches && (
                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="adj-branch">Branch</label>
                                <select id="adj-branch" className={styles.input} value={branchId}
                                        onChange={(e) => setBranchId(e.target.value)}>
                                    {branches.map(branch => (
                                        <option key={branch.id} value={branch.id}>
                                            {branch.name}{branch.main ? ' (main)' : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {mode === 'adjust' ? (
                            <>
                                <div className={styles.field}>
                                    <label className={styles.label} htmlFor="adj-reason">Reason</label>
                                    <select id="adj-reason" className={styles.input} value={reason}
                                            onChange={(e) => setReason(e.target.value)}>
                                        {ADJUST_REASONS.map(([value, label]) => (
                                            <option key={value} value={value}>{label}</option>
                                        ))}
                                    </select>
                                </div>

                                {reason === 'CORRECTION' && (
                                    <div className={styles.field}>
                                        <span className={styles.label}>Direction</span>
                                        <div className={styles.modeSwitch}>
                                            <button type="button"
                                                    className={`${styles.tab} ${direction === 1 ? styles.tabActive : ''}`}
                                                    onClick={() => setDirection(1)}>Add units</button>
                                            <button type="button"
                                                    className={`${styles.tab} ${direction === -1 ? styles.tabActive : ''}`}
                                                    onClick={() => setDirection(-1)}>Remove units</button>
                                        </div>
                                    </div>
                                )}

                                <div className={styles.field}>
                                    <label className={styles.label} htmlFor="adj-amount">Units</label>
                                    <input id="adj-amount" className={styles.input} type="number"
                                           min="1" step="1" value={amount}
                                           onChange={(e) => setAmount(e.target.value)} required />
                                </div>
                            </>
                        ) : (
                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="adj-count">Counted quantity</label>
                                <input id="adj-count" className={styles.input} type="number"
                                       min="0" step="1" value={count}
                                       onChange={(e) => setCount(e.target.value)} required />
                                <span className={styles.hint}>
                                    Sets the stock to exactly this number after you count the shelves.
                                </span>
                            </div>
                        )}

                        <div className={styles.field}>
                            <label className={styles.label} htmlFor="adj-note">
                                Note{mode === 'count' || reason === 'CORRECTION' ? '' : ' (optional)'}
                            </label>
                            <input id="adj-note" className={styles.input} value={note} maxLength={500}
                                   onChange={(e) => setNote(e.target.value)} />
                        </div>

                        {preview !== null && (
                            <p className={styles.preview}>
                                {hasBranches ? `Stock at ${branchName} will become ` : 'Stock will become '}
                                <strong>{preview}</strong>
                            </p>
                        )}

                        <div className={styles.formActions}>
                            <button type="button" className={styles.cancelBtn} onClick={onClose}>
                                Cancel
                            </button>
                            <button type="submit" className={styles.submitBtn} disabled={saving}>
                                {saving ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </fieldset>
                </form>
            </div>
        </div>
    );
}

/* ---------- Page ---------- */

export default function SellerProducts({ embedded = false, createSignal = 0, initialTab = 'ALL', hideTabs = false, focusId = '', initialSearch = '' }) {
    const [tab, setTab] = useState(initialTab);
    const [page, setPage] = useState(0);
    const [search, setSearch] = useState(initialSearch);
    const [query, setQuery] = useState(initialSearch);
    const [listings, setListings] = useState([]);
    const [totalPages, setTotalPages] = useState(0);
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState(null);
    const [refresh, setRefresh] = useState(0);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [busyId, setBusyId] = useState(null);

    const [showCreate, setShowCreate] = useState(false);
    const [editing, setEditing] = useState(null);

    // The page around this one asks for the new-listing form to open.
    useEffect(() => {
        if (createSignal > 0) {
            setShowCreate(true);
            setError('');
            setSuccess('');
        }
    }, [createSignal]);
    const [adjusting, setAdjusting] = useState(null);
    const [publishing, setPublishing] = useState(null);
    const [barcoding, setBarcoding] = useState(null);
    const [varianting, setVarianting] = useState(null);

    const [historyFor, setHistoryFor] = useState(null);
    const [movements, setMovements] = useState([]);
    const [mPage, setMPage] = useState(0);
    const [mTotalPages, setMTotalPages] = useState(0);
    const [mLoading, setMLoading] = useState(false);

    // Counts for the tabs.
    useEffect(() => {
        const controller = new AbortController();
        axiosInstance
            .get('/api/product-listings/mine/summary', { signal: controller.signal })
            .then(res => { if (!controller.signal.aborted) setSummary(res.data); })
            .catch(() => {});
        return () => controller.abort();
    }, [refresh]);

    // The search is sent a moment after typing stops.
    useEffect(() => {
        const timer = setTimeout(() => {
            setQuery(current => {
                const next = search.trim();
                if (next !== current) setPage(0);
                return next;
            });
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    // Arriving from a link to one item: show it on its own, ready to work on.
    useEffect(() => {
        if (focusId) {
            setSearch(initialSearch);
            setQuery(initialSearch.trim());
            setTab('ALL');
            setPage(0);
        }
    }, [focusId, initialSearch]);

    useEffect(() => {
        if (!focusId || loading) return;
        const card = document.getElementById(`item-${focusId}`);
        if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [focusId, loading, listings]);

    // Product list for the product tabs.
    useEffect(() => {
        if (tab === 'HISTORY') return undefined;
        const controller = new AbortController();

        async function load() {
            setLoading(true);
            try {
                const params = { page, size: 10 };
                if (tab === 'DRAFT' || tab === 'PUBLISHED') params.status = tab;
                if (tab === 'LOW') params.lowStock = true;
                if (query) params.q = query;

                const response = await axiosInstance.get('/api/product-listings/mine', {
                    params,
                    signal: controller.signal,
                });
                if (!controller.signal.aborted) {
                    setListings(response.data.content);
                    setTotalPages(response.data.totalPages);
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(errorText(err, 'Could not load your products. Please try again.'));
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        load();
        return () => controller.abort();
    }, [tab, page, refresh, query]);

    // Stock history.
    useEffect(() => {
        if (tab !== 'HISTORY') return undefined;
        const controller = new AbortController();

        async function load() {
            setMLoading(true);
            try {
                const params = { page: mPage, size: 15 };
                if (historyFor) params.listingId = historyFor.id;

                const response = await axiosInstance.get('/api/product-listings/mine/stock-movements', {
                    params,
                    signal: controller.signal,
                });
                if (!controller.signal.aborted) {
                    setMovements(response.data.content);
                    setMTotalPages(response.data.totalPages);
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setError(errorText(err, 'Could not load the stock history.'));
                }
            } finally {
                if (!controller.signal.aborted) setMLoading(false);
            }
        }

        load();
        return () => controller.abort();
    }, [tab, mPage, historyFor, refresh]);

    const selectTab = (next) => {
        setTab(next);
        setPage(0);
        setMPage(0);
        setError('');
        setSuccess('');
        if (next !== 'HISTORY') setHistoryFor(null);
    };

    const openHistory = (listing) => {
        setHistoryFor({ id: listing.id, title: listing.title });
        setMPage(0);
        setError('');
        setSuccess('');
        setTab('HISTORY');
    };

    const reload = () => setRefresh(current => current + 1);

    const handleCreate = async (payload) => {
        await axiosInstance.post('/api/product-listings', payload);
        setShowCreate(false);
        setSuccess('Draft saved. Buyers cannot see it until you publish it.');
        setTab('DRAFT');
        setPage(0);
        reload();
    };

    const handleEdit = async (payload) => {
        await axiosInstance.put(`/api/product-listings/${editing.id}`, payload);
        const name = (payload && payload.title) || editing.title;
        setEditing(null);
        setSuccess(`"${name}" updated. New orders use the new price.`);
        reload();
    };

    const changePublished = async (listing, publish) => {
        if (busyId) return;

        if (publish) {
            setError('');
            setSuccess('');
            setPublishing(listing);
            return;
        }

        const message = publish
            ? `Publish "${listing.title}"?\n\nBuyers will be able to see it and buy up to ${listing.stockQuantity} at ${money(listing.unitPrice)} each.`
            : `Unpublish "${listing.title}"?\n\nBuyers will no longer see it. Orders already placed are not affected.`;
        if (!window.confirm(message)) return;

        setError('');
        setSuccess('');
        setBusyId(listing.id);
        try {
            await axiosInstance.post(
                `/api/product-listings/${listing.id}/${publish ? 'publish' : 'unpublish'}`);
            setSuccess(publish ? 'Published. Buyers can now see this product.' : 'Unpublished. It is now a draft.');
            reload();
        } catch (err) {
            setError(errorText(err, 'Could not change this product. Refresh and try again.'));
        } finally {
            setBusyId(null);
        }
    };

    const countFor = (key) => {
        if (!summary) return null;
        switch (key) {
            case 'ALL': return summary.total;
            case 'DRAFT': return summary.drafts;
            case 'PUBLISHED': return summary.published;
            case 'LOW': return summary.lowStock;
            default: return null;
        }
    };

    const emptyText = {
        ALL: 'No Buy Now listings yet. Use "Add item" to save your first draft.',
        DRAFT: 'No drafts.',
        PUBLISHED: 'Nothing is published yet.',
        LOW: 'No products are running low.',
    }[tab];

    return (
        <SellerShell embedded={embedded} layoutClass={styles.layout} mainClass={styles.main}>
                <div className={embedded ? undefined : styles.content}>
                    {!embedded && (
                        <div className={styles.pageHeader}>
                            <div>
                                <h1 className={styles.pageTitle}>Buy Now listings</h1>
                                <p className={styles.pageSubtitle}>
                                    Items buyers can buy straight away, their prices and how many you have.
                                </p>
                            </div>
                            <button type="button" className={styles.createBtn}
                                    onClick={() => { setShowCreate(current => !current); setError(''); setSuccess(''); }}>
                                {showCreate ? 'Cancel' : '+ New Buy Now listing'}
                            </button>
                        </div>
                    )}

                    {error && <div className={styles.alertError} role="alert">{error}</div>}
                    {success && <div className={styles.alertSuccess} role="status">{success}</div>}

                    {summary && summary.lowStock > 0 && tab !== 'LOW' && (
                        <div className={styles.alertWarn}>
                            {summary.lowStock} published product{summary.lowStock === 1 ? ' is' : 's are'} low
                            on stock ({summary.lowThreshold} or fewer).{' '}
                            <button type="button" className={styles.linkBtn} onClick={() => selectTab('LOW')}>
                                View them
                            </button>
                        </div>
                    )}

                    {showCreate && (
                        <div className={styles.formCard}>
                            <h2 className={styles.formTitle}>New Buy Now listing</h2>
                            <p className={styles.pageSubtitle}>
                                It is saved as a draft. Drafts are private until you publish.
                            </p>
                            <ProductForm
                                initial={EMPTY_FORM}
                                withStock
                                idPrefix="new"
                                submitLabel="Save as draft"
                                onSubmit={handleCreate}
                                onCancel={() => setShowCreate(false)}
                            />
                        </div>
                    )}

                    {tab !== 'HISTORY' && (
                        <div className={styles.searchRow}>
                            <input
                                type="search"
                                className={styles.searchInput}
                                value={search}
                                maxLength={100}
                                placeholder="Search your products by name, description, category or variant"
                                aria-label="Search your products"
                                onChange={e => setSearch(e.target.value)}
                            />
                            {search && (
                                <button type="button" className={styles.linkBtn}
                                        onClick={() => { setSearch(''); setQuery(''); setPage(0); }}>
                                    Clear
                                </button>
                            )}
                        </div>
                    )}

                    {!hideTabs && (
                    <div className={styles.tabs}>
                        {TABS.map(([key, label]) => (
                            <button key={key} type="button"
                                    className={`${styles.tab} ${tab === key ? styles.tabActive : ''}`}
                                    onClick={() => selectTab(key)}>
                                {label}
                                {countFor(key) !== null && (
                                    <span className={styles.tabCount}>{countFor(key)}</span>
                                )}
                            </button>
                        ))}
                    </div>
                    )}

                    {tab === 'HISTORY' ? (
                        <>
                            {historyFor && (
                                <div className={styles.filterChip}>
                                    Showing: {historyFor.title}
                                    <button type="button" className={styles.linkBtn}
                                            onClick={() => { setHistoryFor(null); setMPage(0); }}>
                                        Show all products
                                    </button>
                                </div>
                            )}

                            {mLoading ? (
                                <p className={styles.loading}>Loading stock history...</p>
                            ) : movements.length === 0 ? (
                                <p className={styles.pageSubtitle}>No stock changes yet.</p>
                            ) : (
                                <div className={styles.tableWrap}>
                                    <table className={styles.table}>
                                        <thead>
                                            <tr>
                                                <th>When</th>
                                                <th>Product</th>
                                                <th>Branch</th>
                                                <th>Reason</th>
                                                <th>Change</th>
                                                <th>Stock after</th>
                                                <th>By</th>
                                                <th>Note</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {movements.map(m => (
                                                <tr key={m.id}>
                                                    <td>{new Date(m.createdAt).toLocaleString('en-ZA')}</td>
                                                    <td>{m.listingTitle}</td>
                                                    <td>{m.branchName || (m.branchId ? 'Archived branch' : 'Not in a branch')}</td>
                                                    <td>{REASON_LABELS[m.reason] || m.reason}</td>
                                                    <td className={m.delta > 0 ? styles.textGreen : styles.textRed}>
                                                        {m.delta > 0 ? `+${m.delta}` : m.delta}
                                                    </td>
                                                    <td>{m.quantityAfter}</td>
                                                    <td>{m.actorEmail}</td>
                                                    <td>{m.note || ''}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {mTotalPages > 1 && (
                                <div className={styles.pager}>
                                    <button type="button" className={styles.cancelBtn}
                                            disabled={mPage === 0 || mLoading}
                                            onClick={() => setMPage(current => current - 1)}>Previous</button>
                                    <span className={styles.pageSubtitle}>Page {mPage + 1} of {mTotalPages}</span>
                                    <button type="button" className={styles.cancelBtn}
                                            disabled={mPage + 1 >= mTotalPages || mLoading}
                                            onClick={() => setMPage(current => current + 1)}>Next</button>
                                </div>
                            )}
                        </>
                    ) : (
                        <>
                            {loading ? (
                                <p className={styles.loading}>Loading your products...</p>
                            ) : listings.length === 0 ? (
                                <div className={styles.emptyState}>
                                    <div className={styles.emptyIcon}><Icon name="package" size={30} /></div>
                                    <p className={styles.emptySub}>{emptyText}</p>
                                </div>
                            ) : (
                                <div className={styles.list}>
                                    {listings.map(listing => {
                                        const published = listing.status === 'PUBLISHED';
                                        const soldOut = listing.stockQuantity < 1;
                                        const busy = busyId === listing.id;

                                        return (
                                            <div key={listing.id} id={`item-${listing.id}`}
                                                 className={`${styles.card} ${focusId === listing.id ? styles.cardFocus : ''}`}>
                                                <div className={styles.imageWrap}>
                                                    {listing.imageUrl ? (
                                                        <img src={listing.imageUrl} alt={listing.title}
                                                             className={styles.image} />
                                                    ) : (
                                                        <div className={styles.imagePlaceholder}><Icon name="package" size={30} /></div>
                                                    )}
                                                </div>

                                                <div className={styles.info}>
                                                    <h3 className={styles.cardTitle}>
                                                        {listing.title}
                                                        {listing.variantLabel && ` · ${listing.variantLabel}`}
                                                    </h3>
                                                    <p className={styles.cardDesc}>{listing.description}</p>

                                                    <div className={styles.meta}>
                                                        <div className={styles.metaItem}>
                                                            <span className={styles.metaLabel}>Price per unit</span>
                                                            <span className={styles.metaValue}>{money(listing.unitPrice)}</span>
                                                        </div>
                                                        <div className={styles.metaItem}>
                                                            <span className={styles.metaLabel}>In stock</span>
                                                            <span className={`${styles.metaValue} ${listing.lowStock ? styles.textAmber : ''}`}>
                                                                {soldOut && published ? 'Sold out' : listing.stockQuantity}
                                                                {listing.lowStock && !soldOut ? ' · Low' : ''}
                                                            </span>
                                                        </div>
                                                        <div className={styles.metaItem}>
                                                            <span className={styles.metaLabel}>Condition</span>
                                                            <span className={styles.metaValue}>{conditionLabel(listing.condition)}</span>
                                                        </div>
                                                        <div className={styles.metaItem}>
                                                            <span className={styles.metaLabel}>Status</span>
                                                            <span className={`${styles.metaValue} ${published ? styles.textGreen : styles.textAmber}`}>
                                                                {published ? 'Published' : 'Draft'}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {listing.branches && listing.branches.length > 0 && (
                                                        <div className={styles.branchRow}>
                                                            {listing.branches.map(item => (
                                                                <span key={item.branchId || 'none'}
                                                                      className={`${styles.branchChip} ${item.main ? styles.branchChipMain : ''}`}>
                                                                    {item.branchName}: {item.quantity}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className={styles.actions}>
                                                    <button type="button"
                                                            className={published ? styles.ghostBtn : styles.actionBtn}
                                                            disabled={busy}
                                                            onClick={() => changePublished(listing, !published)}>
                                                        {busy ? 'Working...' : published ? 'Unpublish' : 'Publish'}
                                                    </button>
                                                    <button type="button" className={styles.ghostBtn}
                                                            onClick={() => setAdjusting(listing)}>
                                                        Adjust stock
                                                    </button>
                                                    <details className={styles.more}>
                                                        <summary className={styles.moreSummary}>More</summary>
                                                        <div className={styles.moreMenu}>
                                                            <button type="button" onClick={() => setEditing(listing)}>Edit</button>
                                                            <button type="button" onClick={() => setBarcoding(listing)}>Barcodes</button>
                                                            <button type="button" onClick={() => setVarianting(listing)}>Add variant</button>
                                                            <button type="button" onClick={() => openHistory(listing)}>Stock history</button>
                                                        </div>
                                                    </details>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {totalPages > 1 && (
                                <div className={styles.pager}>
                                    <button type="button" className={styles.cancelBtn}
                                            disabled={page === 0 || loading}
                                            onClick={() => setPage(current => current - 1)}>Previous</button>
                                    <span className={styles.pageSubtitle}>Page {page + 1} of {totalPages}</span>
                                    <button type="button" className={styles.cancelBtn}
                                            disabled={page + 1 >= totalPages || loading}
                                            onClick={() => setPage(current => current + 1)}>Next</button>
                                </div>
                            )}
                        </>
                    )}

                    {!embedded && <div style={{ height: '72px' }} />}
                </div>

            {editing && (
                <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Edit product">
                    <div className={styles.dialog}>
                        <h2 className={styles.formTitle}>Edit product</h2>
                        <p className={styles.pageSubtitle}>
                            Price changes apply to new orders only. To change stock, use Adjust stock.
                        </p>
                        <ProductForm
                            key={editing.id}
                            initial={{
                                id: editing.id,
                                title: editing.title,
                                description: editing.description,
                                category: editing.category,
                                condition: editing.condition,
                                unitPrice: Number(editing.unitPrice).toFixed(2),
                                imageUrls: editing.imageUrls || (editing.imageUrl ? [editing.imageUrl] : []),
                            }}
                            withStock={false}
                            idPrefix="edit"
                            submitLabel="Save changes"
                            onSubmit={handleEdit}
                            onCancel={() => setEditing(null)}
                        />
                    </div>
                </div>
            )}

            {varianting && (
                <VariantDialog
                    listing={varianting}
                    onClose={() => setVarianting(null)}
                    onDone={(name) => {
                        setVarianting(null);
                        setSuccess(`Variant ${name} saved as a draft with no stock. Receive stock for it, then publish.`);
                        setTab('DRAFT');
                        setPage(0);
                        reload();
                    }}
                />
            )}

            {barcoding && (
                <BarcodeDialog listing={barcoding} onClose={() => setBarcoding(null)} />
            )}

            {publishing && (
                <PublishDialog
                    listing={publishing}
                    onClose={() => setPublishing(null)}
                    onDone={() => {
                        setPublishing(null);
                        setSuccess('Published. Buyers can now see this product.');
                        reload();
                    }}
                />
            )}

            {adjusting && (
                <AdjustDialog
                    listing={adjusting}
                    branches={(summary && summary.branches) || []}
                    onClose={() => setAdjusting(null)}
                    onDone={() => {
                        setAdjusting(null);
                        setSuccess('Stock updated.');
                        reload();
                    }}
                />
            )}

        </SellerShell>
    );
}