import { latestPayment } from '../../utils/auctionLifecycle';
import { getAllPages } from '../../api/transactions';
import { useAuctionSync, auctionState, auctionLabel, toSaLocalDateTime } from '../../utils/auctionLifecycle';
import { useState, useCallback, useEffect } from 'react';
import axiosInstance from '../../api/axiosInstance';
import { uploadToCloudinary, UploadError } from '../../utils/uploadToCloudinary';
import ImagePicker from '../../components/ImagePicker';
import SellerShell from '../../components/SellerShell';
import styles from './SellerListings.module.css';

import Icon from '../../components/Icon';
const EMPTY_FORM = {
    title: '',
    description: '',
    startingPrice: '',
    startTime: '',
    endTime: '',
    imageFile: null,
    imagePreview: null,
    keepImage: false,
    category: '',
    productId: '',
    branchId: '',
    presetImageUrl: '',
    reservePrice: '',
};

const CATEGORY_SUGGESTIONS = [
    'Electronics', 'Fashion', 'Furniture', 'Vehicles',
    'Art', 'Collectables', 'Home', 'Other',
];

// The server sends local times like 2026-12-12T10:00:00. The date field wants no seconds.
const toInputTime = (value) => (value ? String(value).slice(0, 16) : '');

const TABS = ['All', 'Active', 'Closed', 'No Winner'];

export default function SellerListings({ embedded = false, createSignal = 0 }) {
    const [auctions, setAuctions] = useState([]);
    const [payments, setPayments] = useState([]);
    const [deliveries, setDeliveries] = useState([]);
    const [loading, setLoading] = useState(true);
    // Reopen: which auction is being reopened and for how long.
    const [reopenId, setReopenId] = useState(null);
    const [reopenAmount, setReopenAmount] = useState('1');
    const [reopenUnit, setReopenUnit] = useState('days');
    const [reopenBusy, setReopenBusy] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState('');
    const [formSuccess, setFormSuccess] = useState('');
    const [formLoading, setFormLoading] = useState(false);
    const [showForm, setShowForm] = useState(false);
    // The auction being changed, or null when a new one is being created.
    const [editing, setEditing] = useState(null);

    // Products the seller can take the auctioned unit from.
    const [stockProducts, setStockProducts] = useState([]);
    const [stockBranches, setStockBranches] = useState([]);

    // The page around this one asks for the new-auction form to open.
    useEffect(() => {
        if (createSignal > 0) {
            setEditing(null);
            setForm(EMPTY_FORM);
            setShowForm(true);
            setFormError('');
            setFormSuccess('');
        }
    }, [createSignal]);
    const [activeTab, setActiveTab] = useState('All');
    const [deletingId, setDeletingId] = useState(null);

    const fetchData = useCallback(async () => {
        try {
            const [auctionsRes, paymentsRes, deliveriesRes] = await Promise.all([
                getAllPages('/api/auctions/my-listings'),
                axiosInstance.get('/api/payments/my-earnings'),
                axiosInstance.get('/api/deliveries/my-sales'),
            ]);
            const mine = auctionsRes.data;
            setAuctions(mine);
            setPayments(paymentsRes.data);
            setDeliveries(deliveriesRes.data);
        } catch (err) {
            console.error('Failed to load listings', err);
        } finally {
            setLoading(false);
        }
    }, []);

    const clock = useAuctionSync(fetchData, true);



    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    // The picker has already shrunk the picture, so large phone photos are fine.
    const handleImagePicked = (file) => {
        setFormError('');
        setForm(current => ({
            ...current,
            imageFile: file,
            imagePreview: URL.createObjectURL(file)
        }));
    };

    // When the form opens for a new auction, load the seller's products and branches.
    useEffect(() => {
        if (!showForm || editing) return undefined;
        let stopped = false;
        Promise.all([
            axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } }),
            axiosInstance.get('/api/product-listings/mine/summary'),
        ]).then(([productRes, summaryRes]) => {
            if (stopped) return;
            setStockProducts((productRes.data.content || []).filter(item => item.stockQuantity > 0));
            setStockBranches((summaryRes.data && summaryRes.data.branches) || []);
        }).catch(() => {
            if (!stopped) { setStockProducts([]); setStockBranches([]); }
        });
        return () => { stopped = true; };
    }, [showForm, editing]);

    const chooseProduct = (id) => {
        const product = stockProducts.find(item => item.id === id);
        setForm(current => {
            if (!product) return { ...current, productId: '', branchId: '' };
            const main = stockBranches.find(item => item.main) || stockBranches[0];
            return {
                ...current,
                productId: id,
                branchId: main ? main.id : '',
                // Fill in what the seller has not typed yet.
                title: current.title || product.title,
                description: current.description || product.description || '',
                category: current.category || product.category || '',
                imagePreview: current.imagePreview || product.imageUrl || null,
                presetImageUrl: current.imageFile ? current.presetImageUrl : (product.imageUrl || current.presetImageUrl),
            };
        });
    };

    const startEdit = (auction) => {
        setEditing(auction);
        setForm({
            title: auction.title || '',
            description: auction.description || '',
            startingPrice: String(auction.startingPrice ?? ''),
            startTime: toInputTime(auction.startTime),
            endTime: toInputTime(auction.endTime),
            imageFile: null,
            imagePreview: auction.imageUrl || null,
            keepImage: Boolean(auction.imageUrl),
            category: auction.category || '',
            reservePrice: '',
        });
        setFormError('');
        setFormSuccess('');
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const closeForm = () => {
        setShowForm(false);
        setEditing(null);
        setForm(EMPTY_FORM);
        setFormError('');
    };

    const handleCreateAuction = async (e) => {
        e.preventDefault();
        setFormError('');
        setFormSuccess('');

        const { title, description, startingPrice, startTime, endTime } = form;

        if (!title || !description || !startingPrice || !startTime || !endTime) {
            setFormError('All fields are required.');
            return;
        }
        if (parseFloat(startingPrice) <= 0) {
            setFormError('Starting price must be greater than zero.');
            return;
        }

        const now = new Date();
        const start = new Date(startTime);
        const end = new Date(endTime);
        // An auction that has already started keeps its start time.
        const startLocked = editing && new Date(editing.startTime) <= now;

        if (!startLocked && start < new Date(now.getTime() + 60000)) {
            setFormError('Start time must be at least 1 minute in the future.');
            return;
        }
        if (end <= start) {
            setFormError('End time must be after start time.');
            return;
        }

        try {
            setFormLoading(true);
            // null = no picture. When editing: undefined keeps the picture, '' removes it.
            let imageUrl = editing ? undefined : null;
            if (form.imageFile) {
                imageUrl = await uploadToCloudinary(form.imageFile);
            } else if (!editing && form.presetImageUrl && form.imagePreview) {
                // The picture comes from the chosen product.
                imageUrl = form.presetImageUrl;
            } else if (editing && !form.keepImage) {
                imageUrl = '';
            }
            const payload = {
                title,
                description,
                startingPrice: parseFloat(startingPrice),
                startTime: startLocked
                    ? toSaLocalDateTime(editing.startTime)
                    : toSaLocalDateTime(startTime),
                endTime: toSaLocalDateTime(endTime),
                imageUrl,
                category: form.category.trim() || null,
                productId: editing ? undefined : (form.productId || null),
                branchId: editing ? undefined : (form.branchId || null),
                reservePrice: form.reservePrice ? parseFloat(form.reservePrice) : 0,
            };
            if (editing) {
                await axiosInstance.put(`/api/auctions/${editing.id}`, payload);
                setFormSuccess('Auction updated.');
            } else {
                await axiosInstance.post('/api/auctions', payload);
                setFormSuccess('Auction created. Bids increase by at least R5. Accepted bids in the last three minutes reset the remaining time to three minutes.');
            }
            setForm(EMPTY_FORM);
            setEditing(null);
            setShowForm(false);
            fetchData();
        } catch (err) {
            setFormError(
                err instanceof UploadError
                    ? err.message
                    : err.response?.data?.message || (editing ? 'Failed to update auction.' : 'Failed to create auction.')
            );
        } finally {
            setFormLoading(false);
        }
    };

    const handleDelete = async (auctionId) => {
        if (!window.confirm('Remove this auction from your list?')) return;
        setDeletingId(auctionId);
        try {
            await axiosInstance.delete(`/api/auctions/${auctionId}`);
            fetchData();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to delete auction.');
        } finally {
            setDeletingId(null);
        }
    };

    const handleCreateDelivery = async (auctionId) => {
        try {
            const preparationEvidence = window.prompt('Before collection, confirm that the item matches the listing. Record its condition, packaging and photo reference:');
            if (!preparationEvidence?.trim()) return;
            await axiosInstance.post('/api/deliveries', { auctionId, preparationEvidence });
            fetchData();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to create delivery.');
        }
    };

    const startReopen = (auctionId) => {
        setReopenId(auctionId);
        setReopenAmount('1');
        setReopenUnit('days');
    };

    const handleReopen = async (auctionId) => {
        const amount = Number(reopenAmount);
        const minutes = Math.round(amount * (reopenUnit === 'days' ? 1440 : 60));
        if (!amount || minutes < 60 || minutes > 30 * 1440) {
            alert('Choose a period between 1 hour and 30 days.');
            return;
        }
        setReopenBusy(true);
        try {
            await axiosInstance.put(`/api/auctions/${auctionId}/reopen`, { durationMinutes: minutes });
            setReopenId(null);
            fetchData();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to reopen auction.');
        } finally {
            setReopenBusy(false);
        }
    };

    const deliveryExistsFor = (auctionId) =>
        deliveries.some(d => d.auctionId === auctionId);

    const filtered = (() => {
        switch (activeTab) {
            case 'Active': return auctions.filter(a => auctionState(a, clock) !== 'Closed');
            case 'Closed': return auctions.filter(a => auctionState(a, clock) === 'Closed');
            case 'No Winner': return auctions.filter(a => !a.active && !a.winnerEmail);
            default: return auctions;
        }
    })();

    const tabCount = (tab) => {
        switch (tab) {
            case 'Active': return auctions.filter(a => auctionState(a, clock) !== 'Closed').length;
            case 'Closed': return auctions.filter(a => auctionState(a, clock) === 'Closed').length;
            case 'No Winner': return auctions.filter(a => !a.active && !a.winnerEmail).length;
            default: return auctions.length;
        }
    };

    if (loading) return (
        <SellerShell embedded={embedded} layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.loading}>Loading auctions...</div>
        </SellerShell>
    );

    return (
        <SellerShell embedded={embedded} layoutClass={styles.layout} mainClass={styles.main}>
                <div className={embedded ? undefined : styles.content}>
                    {!embedded && (
                        <div className={styles.pageHeader}>
                            <div>
                                <h1 className={styles.pageTitle}>Auctions</h1>
                                <p className={styles.pageSubtitle}>
                                    {auctions.length} auction{auctions.length !== 1 ? 's' : ''} total
                                </p>
                            </div>
                            <button
                                className={styles.createBtn}
                                onClick={() => {
                                    setEditing(null);
                                    setForm(EMPTY_FORM);
                                    setShowForm(!showForm);
                                    setFormError('');
                                    setFormSuccess('');
                                }}
                            >
                                {showForm ? 'Cancel' : '+ New Auction'}
                            </button>
                        </div>
                    )}

                    {/* Success message */}
                    {formSuccess && (
                        <div className={styles.alertSuccess}>{formSuccess}</div>
                    )}

                    {/* Create auction form */}
                    {showForm && (
                        <div className={styles.formCard}>
                            <h2 className={styles.formTitle}>{editing ? 'Edit auction' : 'Create New Auction'}</h2>
                            {editing && (
                                <p className={styles.pageSubtitle}>
                                    You can change this auction until the first bid. After that its terms are fixed.
                                </p>
                            )}
                            {formError && (
                                <div className={styles.alertError}>{formError}</div>
                            )}
                            <form onSubmit={handleCreateAuction} noValidate>
                                <div className={styles.formGrid}>
                                    <div className={`${styles.field} ${styles.full}`}>
                                        <label className={styles.label}>Title</label>
                                        <input
                                            className={styles.input}
                                            type="text"
                                            name="title"
                                            placeholder="e.g. Vintage Leica M6 Camera"
                                            value={form.title}
                                            onChange={handleChange}
                                        />
                                    </div>
                                    <div className={`${styles.field} ${styles.full}`}>
                                        <label className={styles.label}>Description</label>
                                        <textarea
                                            className={styles.textarea}
                                            name="description"
                                            placeholder="Describe the item in detail..."
                                            value={form.description}
                                            onChange={handleChange}
                                            rows={3}
                                        />
                                    </div>
                                    {!editing && stockProducts.length > 0 && (
                                        <div className={styles.field}>
                                            <label className={styles.label}>Take it from your stock (optional)</label>
                                            <select
                                                className={styles.input}
                                                value={form.productId}
                                                onChange={e => chooseProduct(e.target.value)}
                                            >
                                                <option value="">No, this is a one-off item</option>
                                                {stockProducts.map(item => (
                                                    <option key={item.id} value={item.id}>
                                                        {item.title} ({item.stockQuantity} in stock)
                                                    </option>
                                                ))}
                                            </select>
                                            <span className={styles.hint}>
                                                One unit is set aside for this auction, so it cannot also be sold
                                                online or at the counter. It goes back if the auction ends without a sale.
                                            </span>
                                        </div>
                                    )}
                                    {!editing && form.productId && stockBranches.length > 0 && (
                                        <div className={styles.field}>
                                            <label className={styles.label}>From which branch?</label>
                                            <select
                                                className={styles.input}
                                                value={form.branchId}
                                                onChange={e => setForm(current => ({ ...current, branchId: e.target.value }))}
                                            >
                                                {stockBranches.map(item => (
                                                    <option key={item.id} value={item.id}>{item.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div className={styles.field}>
                                        <label className={styles.label}>Category (optional)</label>
                                        <input
                                            className={styles.input}
                                            type="text"
                                            name="category"
                                            list="auction-categories"
                                            placeholder="e.g. Electronics"
                                            value={form.category}
                                            onChange={handleChange}
                                            maxLength={100}
                                        />
                                        <datalist id="auction-categories">
                                            {CATEGORY_SUGGESTIONS.map(name => <option key={name} value={name} />)}
                                        </datalist>
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Starting price (R)</label>
                                        <input
                                            className={styles.input}
                                            type="number"
                                            name="startingPrice"
                                            placeholder="500"
                                            value={form.startingPrice}
                                            onChange={handleChange}
                                            min="1"
                                        />
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>
                                            Reserve price (R) — optional
                                        </label>
                                        <input
                                            className={styles.input}
                                            type="number"
                                            name="reservePrice"
                                            placeholder="Leave blank for no reserve"
                                            value={form.reservePrice}
                                            onChange={handleChange}
                                            min="0"
                                        />
                                        <span style={{ fontSize: '11px', color: '#6B7280', marginTop: '3px' }}>
                                            If set, the auction only completes if bidding reaches this amount.
                                        </span>
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Item image (optional)</label>
                                        <ImagePicker
                                            onPick={handleImagePicked}
                                            onError={setFormError}
                                            disabled={formLoading}
                                        />
                                        {form.imagePreview && (
                                            <div className={styles.imagePreviewWrap}>
                                                <img
                                                    src={form.imagePreview}
                                                    alt="Preview"
                                                    className={styles.imagePreview}
                                                />
                                                <button
                                                    type="button"
                                                    className={styles.removeImage}
                                                    onClick={() => setForm({
                                                        ...form,
                                                        imageFile: null,
                                                        imagePreview: null,
                                                        presetImageUrl: '',
                                                        keepImage: false
                                                    })}
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>Start time</label>
                                        <input
                                            className={styles.input}
                                            type="datetime-local"
                                            name="startTime"
                                            value={form.startTime}
                                            onChange={handleChange}
                                            disabled={Boolean(editing && new Date(editing.startTime) <= new Date())}
                                        />
                                    </div>
                                    <div className={styles.field}>
                                        <label className={styles.label}>End time</label>
                                        <input
                                            className={styles.input}
                                            type="datetime-local"
                                            name="endTime"
                                            value={form.endTime}
                                            onChange={handleChange}
                                        />
                                    </div>
                                </div>
                                <div className={styles.formActions}>
                                    <button
                                        type="button"
                                        className={styles.cancelBtn}
                                        onClick={closeForm}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className={styles.submitBtn}
                                        disabled={formLoading}
                                    >
                                        {formLoading ? 'Saving...' : (editing ? 'Save changes' : 'Create Auction')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Tabs */}
                    <div className={styles.tabs}>
                        {TABS.map(tab => (
                            <button
                                key={tab}
                                className={`${styles.tab} ${activeTab === tab ? styles.tabActive : ''}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab}
                                <span className={styles.tabCount}>{tabCount(tab)}</span>
                            </button>
                        ))}
                    </div>

                    {/* Listings */}
                    {filtered.length === 0 ? (
                        <div className={styles.emptyState}>
                            <div className={styles.emptyIcon}><Icon name="tag" size={30} /></div>
                            <h3 className={styles.emptyTitle}>No listings here</h3>
                            <p className={styles.emptySub}>
                                {activeTab === 'All'
                                    ? "You haven't created any auctions yet."
                                    : `No ${activeTab.toLowerCase()} listings.`}
                            </p>
                            {activeTab === 'All' && (
                                <button
                                    className={styles.createBtn}
                                    onClick={() => setShowForm(true)}
                                >
                                    + Create your first auction
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className={styles.listingsList}>
                            {filtered.map(auction => {
                                const payment = latestPayment(payments, auction);
                                const paymentReady = payment &&
                                    payment.status === 'HELD' && ['PREPARATION','COLLECTION_PENDING'].includes(auction.orderStatus);
                                const auctionPayment = latestPayment(payments, auction);
                                const paymentLocked = auctionPayment &&
                                    (auctionPayment.status === 'HELD' || auctionPayment.status === 'RELEASED');
                                const auctionDelivery = deliveries.find(d => d.auctionId === auction.id);
                                const deliveryLocked = auctionDelivery &&
                                    auctionDelivery.status !== 'PENDING' &&
                                    auctionDelivery.status !== 'CANCELLED';
                                const canEdit = auctionState(auction, clock) !== 'Closed'
                                    && !auction.hasBids && !auction.winnerEmail && !auction.orderStatus;
                                const canDelete = auction.noBuyer || (!auction.hasBids && !auction.winnerEmail && !auction.orderStatus
                                    && !auctionPayment && !auctionDelivery && !paymentLocked && !deliveryLocked);

                                return (
                                    <div key={auction.id} className={styles.listingCard}>
                                        {/* Image */}
                                        <div className={styles.listingImageWrap}>
                                            {auction.imageUrl ? (
                                                <img
                                                    src={auction.imageUrl}
                                                    alt={auction.title}
                                                    className={styles.listingImage}
                                                />
                                            ) : (
                                                <div className={styles.listingImagePlaceholder}>
                                                    <Icon name="tag" size={30} />
                                                </div>
                                            )}
                                            <span className={`${styles.listingStatus} ${
                                                auctionState(auction, clock) !== 'Closed' ? styles.statusActive : styles.statusClosed
                                            }`}>
                                                {auctionLabel(auction, clock)}
                                            </span>
                                        </div>

                                        {/* Info */}
                                        <div className={styles.listingInfo}>
                                            <h3 className={styles.listingTitle}>{auction.title}</h3>
                                            <p className={styles.listingDesc}>{auction.description}</p>

                                            <div className={styles.listingMeta}>
                                                <div className={styles.metaItem}>
                                                    <span className={styles.metaLabel}>Current price</span>
                                                    <span className={styles.metaValue}>
                                                        R{auction.currentPrice?.toLocaleString()}
                                                    </span>
                                                </div>
                                                {!auction.active && auction.winnerEmail && (
                                                    <div className={styles.metaItem}>
                                                        <span className={styles.metaLabel}>Winner</span>
                                                        <span className={styles.metaValue}>
                                                            {auction.winnerEmail}
                                                        </span>
                                                    </div>
                                                )}
                                                {payment && (
                                                    <div className={styles.metaItem}>
                                                        <span className={styles.metaLabel}>Payment</span>
                                                        <span className={`${styles.metaValue} ${
                                                            payment.status === 'HELD' ? styles.textBlue :
                                                            payment.status === 'RELEASED' ? styles.textGreen :
                                                            styles.textAmber
                                                        }`}>
                                                            {payment.status === 'HELD'     ? 'Payment confirmed' :
                                                             payment.status === 'RELEASED' ? `R${payment.sellerAmount?.toLocaleString()} released` :
                                                             payment.status === 'REFUNDED' ? 'Refunded' :
                                                             'Awaiting payment'}
                                                        </span>
                                                    </div>
                                                )}
                                                {!payment && !auction.active && auction.winnerEmail && (
                                                    <div className={styles.metaItem}>
                                                        <span className={styles.metaLabel}>Payment</span>
                                                        <span className={styles.textAmber}>
                                                            {auction.noBuyer ? 'Nobody paid. Reopen or remove it.' : 'Awaiting payment'}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className={styles.listingActions}>
                                            {/* Create delivery */}
                                            {!auction.active && auction.winnerEmail && !auction.noBuyer &&
                                             !deliveryExistsFor(auction.id) && (
                                                <button
                                                    className={styles.actionBtn}
                                                    onClick={() => handleCreateDelivery(auction.id)}
                                                    disabled={!paymentReady}
                                                    style={{
                                                        opacity: paymentReady ? 1 : 0.4,
                                                        cursor: paymentReady ? 'pointer' : 'not-allowed'
                                                    }}
                                                    title={!paymentReady
                                                        ? 'Waiting for buyer payment'
                                                        : 'Create delivery'}
                                                >
                                                    {paymentReady ? 'Create delivery' : 'Awaiting payment'}
                                                </button>
                                            )}

                                            {/* Delivery exists */}
                                            {!auction.active && deliveryExistsFor(auction.id) && (
                                                <span className={styles.deliveryCreated}>
                                                    Delivery created
                                                </span>
                                            )}

                                            {/* Reopen, with a period the seller chooses */}
                                            {auction.canRelist && reopenId !== auction.id && (
                                                <button
                                                    className={styles.actionBtn}
                                                    onClick={() => startReopen(auction.id)}
                                                >
                                                    Reopen
                                                </button>
                                            )}
                                            {auction.canRelist && reopenId === auction.id && (
                                                <span className={styles.reopenRow}>
                                                    <label>Run for{' '}
                                                        <input
                                                            type="number" min="1" max="720"
                                                            className={styles.reopenInput}
                                                            value={reopenAmount}
                                                            onChange={e => setReopenAmount(e.target.value)}
                                                        />
                                                    </label>
                                                    <select
                                                        className={styles.reopenInput}
                                                        value={reopenUnit}
                                                        onChange={e => setReopenUnit(e.target.value)}
                                                    >
                                                        <option value="hours">hours</option>
                                                        <option value="days">days</option>
                                                    </select>
                                                    <button
                                                        className={styles.actionBtn}
                                                        disabled={reopenBusy}
                                                        onClick={() => handleReopen(auction.id)}
                                                    >
                                                        {reopenBusy ? '...' : 'Reopen now'}
                                                    </button>
                                                    <button
                                                        className={styles.actionBtn}
                                                        onClick={() => setReopenId(null)}
                                                    >
                                                        Cancel
                                                    </button>
                                                </span>
                                            )}

                                            {/* Edit, until the first bid */}
                                            {canEdit && (
                                                <button
                                                    className={styles.actionBtn}
                                                    onClick={() => startEdit(auction)}
                                                >
                                                    Edit
                                                </button>
                                            )}

                                            {/* Delete */}
                                            {canDelete && (
                                                <button
                                                    className={styles.deleteBtn}
                                                    onClick={() => handleDelete(auction.id)}
                                                    disabled={deletingId === auction.id}
                                                >
                                                    {deletingId === auction.id ? '...' : 'Delete'}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {!embedded && <div style={{ height: '72px' }} />}
                </div>
        </SellerShell>
    );
}