import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { getAllPages } from '../../api/transactions';
import { useAuctionSync, auctionState, auctionLabel } from '../../utils/auctionLifecycle';
import SellerShell from '../../components/SellerShell';
import Icon from '../../components/Icon';
import SellerProducts from './SellerProducts';
import SellerListings from './SellerListings';
import styles from './SellerItems.module.css';

const TABS = [
    ['all', 'All'],
    ['buynow', 'Buy Now'],
    ['auctions', 'Auctions'],
    ['drafts', 'Drafts'],
];

const money = (value) => `R${Number(value || 0).toLocaleString()}`;

// One page for everything a seller has for sale: Buy Now listings and auctions.
export default function SellerItems() {
    const [params, setParams] = useSearchParams();
    const tab = TABS.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'all';
    const business = sessionStorage.getItem('hasBranches') === 'true';

    const [picking, setPicking] = useState(false);
    const [buyNowSignal, setBuyNowSignal] = useState(0);
    const [auctionSignal, setAuctionSignal] = useState(0);

    const [products, setProducts] = useState([]);
    const [auctions, setAuctions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    const load = useCallback(async () => {
        try {
            const [productRes, auctionRes] = await Promise.all([
                axiosInstance.get('/api/product-listings/mine', { params: { page: 0, size: 100 } }),
                getAllPages('/api/auctions/my-listings'),
            ]);
            setProducts(productRes.data.content || []);
            setAuctions(auctionRes.data || []);
            setLoadError('');
        } catch (err) {
            setLoadError('Could not load your items. Please refresh and try again.');
        } finally {
            setLoading(false);
        }
    }, []);

    const clock = useAuctionSync(load, true);

    const selectTab = (next) => {
        setPicking(false);
        setParams(next === 'all' ? {} : { tab: next }, { replace: true });
    };

    const startNew = (method) => {
        setPicking(false);
        if (method === 'buynow') {
            setParams({ tab: 'buynow' }, { replace: true });
            setBuyNowSignal(current => current + 1);
        } else {
            setParams({ tab: 'auctions' }, { replace: true });
            setAuctionSignal(current => current + 1);
        }
    };

    // Links from other pages: /seller/items?new=buynow or ?new=auction
    useEffect(() => {
        const wanted = params.get('new');
        if (wanted === 'buynow' || wanted === 'auction') {
            if (wanted === 'buynow') setBuyNowSignal(current => current + 1);
            else setAuctionSignal(current => current + 1);
            setParams({ tab: wanted === 'buynow' ? 'buynow' : 'auctions' }, { replace: true });
        }
    }, [params, setParams]);

    const counts = {
        all: products.length + auctions.length,
        buynow: products.length,
        auctions: auctions.length,
        drafts: products.filter(p => p.status === 'DRAFT').length,
    };

    const rows = [
        ...products.map(p => ({
            key: `p${p.id}`,
            kind: 'buynow',
            id: p.id,
            title: p.title,
            imageUrl: p.imageUrl,
            price: money(p.unitPrice),
            detail: p.stockQuantity > 0
                ? `${p.stockQuantity} available`
                : 'Sold out',
            status: p.status === 'DRAFT' ? 'Draft' : (p.stockQuantity > 0 ? 'Published' : 'Sold out'),
            warn: p.lowStock && p.status !== 'DRAFT',
        })),
        ...auctions.map(a => {
            const state = auctionState(a, clock);
            return {
                key: `a${a.id}`,
                kind: 'auctions',
                title: a.title,
                imageUrl: a.imageUrl,
                price: money(a.currentPrice),
                detail: state === 'Closed' ? 'Ended' : `Ends ${new Date(a.endTime).toLocaleDateString()}`,
                status: auctionLabel(a, clock),
                warn: false,
            };
        }),
    ];

    const title = business ? 'Products & Listings' : 'My Items';

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.pageHeader}>
                    <div>
                        <h1 className={styles.pageTitle}>{title}</h1>
                        <p className={styles.pageSubtitle}>
                            Everything you sell on ConnSB, as Buy Now listings or auctions.
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        {business && (
                            <Link to="/seller/inventory" className={styles.secondaryLink}>
                                Inventory
                            </Link>
                        )}
                        <Link to="/seller/receive-stock" className={styles.secondaryLink}>
                            Receive stock
                        </Link>
                        <button type="button" className={styles.createBtn}
                                onClick={() => setPicking(current => !current)}>
                            {picking ? 'Cancel' : '+ Add item'}
                        </button>
                    </div>
                </div>

                {picking && (
                    <div className={styles.picker}>
                        <h2 className={styles.pickerTitle}>How do you want to sell it?</h2>
                        <div className={styles.pickerGrid}>
                            <button type="button" className={styles.pickerCard} onClick={() => startNew('buynow')}>
                                <span className={styles.pickerIcon}><Icon name="bag" size={22} /></span>
                                <span className={styles.pickerName}>Buy Now</span>
                                <span className={styles.pickerText}>
                                    Set a price and a quantity. Buyers can buy straight away.
                                </span>
                            </button>
                            <button type="button" className={styles.pickerCard} onClick={() => startNew('auction')}>
                                <span className={styles.pickerIcon}><Icon name="tag" size={22} /></span>
                                <span className={styles.pickerName}>Auction</span>
                                <span className={styles.pickerText}>
                                    Set a starting price and an end time. Buyers bid.
                                </span>
                            </button>
                        </div>
                    </div>
                )}

                <div className={styles.tabs}>
                    {TABS.map(([key, label]) => (
                        <button key={key} type="button"
                                className={`${styles.tab} ${tab === key ? styles.tabActive : ''}`}
                                onClick={() => selectTab(key)}>
                            {label}
                            {!loading && <span className={styles.tabCount}>{counts[key]}</span>}
                        </button>
                    ))}
                </div>

                {tab === 'all' && (
                    <>
                        {loadError && <div className={styles.alertError} role="alert">{loadError}</div>}
                        {loading ? (
                            <p className={styles.loading}>Loading your items...</p>
                        ) : rows.length === 0 ? (
                            <div className={styles.empty}>
                                <p className={styles.emptyTitle}>Add your first item</p>
                                <p className={styles.emptyText}>
                                    Sell with Buy Now or run an auction. You can save a draft first.
                                </p>
                                <button type="button" className={styles.createBtn} onClick={() => setPicking(true)}>
                                    + Add item
                                </button>
                            </div>
                        ) : (
                            <div className={styles.list}>
                                {rows.map(row => (
                                    <button key={row.key} type="button" className={styles.row}
                                            onClick={() => (row.kind === 'buynow'
                                                ? setParams({ tab: 'buynow', item: row.id, q: row.title }, { replace: true })
                                                : selectTab(row.kind))}>
                                        {row.imageUrl
                                            ? <img src={row.imageUrl} alt="" className={styles.thumb} />
                                            : <span className={styles.thumbEmpty}><Icon name="package" size={22} /></span>}
                                        <span className={styles.rowMain}>
                                            <span className={styles.rowTitle}>{row.title}</span>
                                            <span className={styles.rowMeta}>
                                                <span className={row.kind === 'buynow' ? styles.badgeBuy : styles.badgeAuction}>
                                                    {row.kind === 'buynow' ? 'Buy Now' : 'Auction'}
                                                </span>
                                                {row.detail}
                                                {row.warn && <span className={styles.lowTag}>Low stock</span>}
                                            </span>
                                        </span>
                                        <span className={styles.rowRight}>
                                            <span className={styles.rowPrice}>{row.price}</span>
                                            <span className={styles.status}>{row.status}</span>
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}

                {tab === 'buynow' && (
                    <SellerProducts embedded createSignal={buyNowSignal}
                                    focusId={params.get('item') || ''}
                                    initialSearch={params.get('q') || ''} />
                )}
                {tab === 'drafts' && (
                    <SellerProducts embedded hideTabs initialTab="DRAFT" createSignal={buyNowSignal} />
                )}
                {tab === 'auctions' && (
                    <SellerListings embedded createSignal={auctionSignal} />
                )}

                <div style={{ height: '72px' }} />
            </div>
        </SellerShell>
    );
}
