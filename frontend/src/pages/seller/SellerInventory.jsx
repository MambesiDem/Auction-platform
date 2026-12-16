import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import styles from './SellerInventory.module.css';

const money = (value) => `R${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
})}`;

const REASON_LABELS = {
    INITIAL: 'Listing created',
    RESTOCK: 'Stock received',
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
    MOVED_TO_SELLABLE: 'Moved to sellable stock',
    MOVED_TO_STORAGE: 'Put away in storage',
};

const FILTERS = [
    ['all', 'All', null],
    ['sales', 'Sales', ['SOLD_IN_STORE', 'ONLINE_SALE', 'RESERVATION_RELEASED']],
    ['receiving', 'Receiving', ['RESTOCK', 'INITIAL']],
    ['adjust', 'Adjustments', ['DAMAGED', 'CORRECTION', 'STOCKTAKE']],
    ['auctions', 'Auctions', ['AUCTION_COMMIT', 'AUCTION_RELEASED']],
    ['moves', 'Moves', ['TRANSFER_IN', 'TRANSFER_OUT', 'MOVED_TO_SELLABLE', 'MOVED_TO_STORAGE']],
];

const when = (value) => (value ? new Date(value).toLocaleString([], {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
}) : '');

// The whole picture of a seller's stock: how much there is, where it is and what needs attention.
export default function SellerInventory() {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [moves, setMoves] = useState([]);
    const [movePage, setMovePage] = useState(0);
    const [moreMoves, setMoreMoves] = useState(false);
    const [filter, setFilter] = useState('all');

    const loadMoves = useCallback(async (page) => {
        try {
            const res = await axiosInstance.get('/api/product-listings/mine/stock-movements', {
                params: { page, size: 25 },
            });
            setMoves(current => (page === 0 ? res.data.content : [...current, ...res.data.content]));
            setMovePage(page);
            setMoreMoves(!res.data.last);
        } catch (err) {
            setError('Could not load your stock activity.');
        }
    }, []);

    useEffect(() => {
        axiosInstance.get('/api/inventory/overview')
            .then(res => setData(res.data))
            .catch(() => setError('Could not load your inventory. Please try again.'));
        loadMoves(0);
    }, [loadMoves]);

    const shownMoves = useMemo(() => {
        const group = FILTERS.find(([key]) => key === filter);
        return group && group[2] ? moves.filter(m => group[2].includes(m.reason)) : moves;
    }, [moves, filter]);

    if (!data) {
        return (
            <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
                <div className={styles.content}>
                    <h1 className={styles.title}>Inventory</h1>
                    {error ? <div className={styles.error}>{error}</div> : <p className={styles.muted}>Loading…</p>}
                </div>
            </SellerShell>
        );
    }

    const total = data.unitsAvailable + data.unitsReservedOnline + data.unitsInAuctions + data.unitsAwaitingHandover;
    const pct = (n) => (total > 0 ? (n / total) * 100 : 0);
    const segments = [
        ['Available to sell', data.unitsAvailable, 'var(--green)', 'Buyers and your counter can sell these now.'],
        ['Reserved by buyers', data.unitsReservedOnline, '#E0A93B', 'Buy Now orders waiting for payment.'],
        ['Held for auctions', data.unitsInAuctions, 'var(--navy)', 'One unit per auction that is live or not yet settled.'],
        ['Paid, not handed over', data.unitsAwaitingHandover, '#8A8FA3', 'Sold online, still with you until collected or delivered.'],
    ];
    const needAttention = data.lowStock + data.outOfStock;
    const maxBranch = Math.max(1, ...data.branches.map(b => b.units));

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Inventory</h1>
                        <p className={styles.subtitle}>How much stock you have, where it is, and what needs attention.</p>
                    </div>
                    <div className={styles.actions}>
                        <Link to="/seller/storage" className={styles.btn}>Storage</Link>
                        <Link to="/seller/items" className={styles.btn}>Manage products</Link>
                        <Link to="/seller/receive-stock" className={`${styles.btn} ${styles.btnPrimary}`}>Receive stock</Link>
                    </div>
                </div>

                {error && <div className={styles.error}>{error}</div>}

                <div className={styles.kpis}>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>Products tracked</span>
                        <span className={styles.kpiValue}>{data.productsTracked}</span>
                        <span className={styles.kpiNote}>{data.published} for sale · {data.drafts} draft{data.drafts === 1 ? '' : 's'}</span>
                    </div>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>Units available</span>
                        <span className={styles.kpiValue}>{data.unitsAvailable}</span>
                        <span className={styles.kpiNote}>Worth {money(data.retailValue)} at your prices</span>
                    </div>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>In storage</span>
                        <span className={styles.kpiValue}>{data.unitsInStorage || 0}</span>
                        <span className={styles.kpiNote}>Not for sale until moved to sellable stock</span>
                    </div>
                    <div className={`${styles.kpi} ${needAttention > 0 ? styles.kpiWarn : ''}`}>
                        <span className={styles.kpiLabel}>Needs attention</span>
                        <span className={styles.kpiValue}>{needAttention}</span>
                        <span className={styles.kpiNote}>{data.outOfStock} out · {data.lowStock} low (≤ {data.lowThreshold})</span>
                    </div>
                    <div className={styles.kpi}>
                        <span className={styles.kpiLabel}>Damaged or lost</span>
                        <span className={styles.kpiValue}>{data.damagedUnits30d}</span>
                        <span className={styles.kpiNote}>Units, last 30 days</span>
                    </div>
                </div>

                <section className={styles.panel}>
                    <div className={styles.panelHead}>
                        <h2 className={styles.panelTitle}>Where your units are</h2>
                        <span className={styles.muted}>{total} unit{total === 1 ? '' : 's'} in total</span>
                    </div>
                    <div className={styles.bar} role="img"
                         aria-label={segments.map(([label, n]) => `${label}: ${n}`).join(', ')}>
                        {segments.map(([label, n, color]) => (
                            n > 0 ? <div key={label} className={styles.seg} style={{ width: `${pct(n)}%`, background: color }} /> : null
                        ))}
                    </div>
                    <div className={styles.legend}>
                        {segments.map(([label, n, color, note]) => (
                            <div key={label} className={styles.legendItem}>
                                <span className={styles.dot} style={{ background: color }} />
                                <span><strong>{n}</strong> {label}<span className={styles.legendNote}>{note}</span></span>
                            </div>
                        ))}
                    </div>
                    <p className={styles.explain}>
                        "Units available" is already after the other three, so nothing is counted twice and
                        you can never sell a unit that is reserved or in an auction.
                    </p>
                </section>

                <section className={styles.panel}>
                    <div className={styles.panelHead}>
                        <h2 className={styles.panelTitle}>Needs attention</h2>
                        <span className={styles.muted}>Out of stock first</span>
                    </div>
                    {data.attention.length === 0 ? (
                        <p className={styles.empty}>All your products are well stocked.</p>
                    ) : (
                        <div className={styles.list}>
                            {data.attention.map(p => (
                                <div key={p.id} className={styles.row}>
                                    {p.imageUrl ? <img src={p.imageUrl} alt="" className={styles.thumb} /> : <div className={styles.thumb} />}
                                    <div className={styles.rowMain}>
                                        <span className={styles.rowTitle}>{p.title}</span>
                                        <span className={styles.muted}>{p.stock} left</span>
                                    </div>
                                    <span className={`${styles.badge} ${p.stock === 0 ? styles.badgeOut : styles.badgeLow}`}>
                                        {p.stock === 0 ? 'Out of stock' : 'Low stock'}
                                    </span>
                                    <Link to="/seller/receive-stock" className={styles.btn}>Restock</Link>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {data.branches.length > 1 && (
                    <section className={styles.panel}>
                        <div className={styles.panelHead}>
                            <h2 className={styles.panelTitle}>Stock by branch</h2>
                            <Link to="/seller/branches" className={styles.muted}>Manage branches</Link>
                        </div>
                        <div className={styles.list}>
                            {data.branches.map(b => (
                                <div key={b.id} className={styles.row}>
                                    <div className={styles.rowMain}>
                                        <span className={styles.rowTitle}>{b.name}{b.main ? ' · Main' : ''}</span>
                                        <div className={styles.branchBar}>
                                            <div className={styles.branchFill} style={{ width: `${(b.units / maxBranch) * 100}%` }} />
                                        </div>
                                    </div>
                                    <span className={styles.muted}>{b.products} product{b.products === 1 ? '' : 's'}</span>
                                    <strong>{b.units} unit{b.units === 1 ? '' : 's'}</strong>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {data.auctions.length > 0 && (
                    <section className={styles.panel}>
                        <div className={styles.panelHead}>
                            <h2 className={styles.panelTitle}>Held for auctions</h2>
                            <Link to="/seller/items?tab=auctions" className={styles.muted}>Open auctions</Link>
                        </div>
                        <div className={styles.list}>
                            {data.auctions.map(a => (
                                <div key={a.id} className={styles.row}>
                                    <div className={styles.rowMain}>
                                        <span className={styles.rowTitle}>{a.title}</span>
                                        <span className={styles.muted}>
                                            {a.hasWinner ? 'Sold, waiting for the winner to pay' : `Ends ${when(a.endTime)}`}
                                        </span>
                                    </div>
                                    <strong>1 unit</strong>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {data.damagedUnits30d > 0 && (
                    <section className={styles.panel}>
                        <div className={styles.panelHead}>
                            <h2 className={styles.panelTitle}>Damaged or lost</h2>
                            <span className={styles.muted}>Last 30 days · {data.damagedUnits30d} unit{data.damagedUnits30d === 1 ? '' : 's'}</span>
                        </div>
                        <div className={styles.list}>
                            {data.losses.map((l, i) => (
                                <div key={`${l.title}-${i}`} className={styles.row}>
                                    <div className={styles.rowMain}>
                                        <span className={styles.rowTitle}>{l.title}</span>
                                        <span className={styles.muted}>{when(l.when)}{l.note ? ` · ${l.note}` : ''}</span>
                                    </div>
                                    <strong className={styles.minus}>−{l.units}</strong>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {data.draftsWithStock.length > 0 && (
                    <section className={styles.panel}>
                        <div className={styles.panelHead}>
                            <h2 className={styles.panelTitle}>Drafts holding stock</h2>
                            <span className={styles.muted}>Not for sale yet</span>
                        </div>
                        <div className={styles.list}>
                            {data.draftsWithStock.map(p => (
                                <div key={p.id} className={styles.row}>
                                    <div className={styles.rowMain}><span className={styles.rowTitle}>{p.title}</span></div>
                                    <strong>{p.stock} unit{p.stock === 1 ? '' : 's'}</strong>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                <section className={styles.panel}>
                    <div className={styles.panelHead}>
                        <h2 className={styles.panelTitle}>Stock activity</h2>
                        <span className={styles.muted}>Every change, newest first</span>
                    </div>
                    <div className={styles.chips} role="group" aria-label="Filter activity">
                        {FILTERS.map(([key, label]) => (
                            <button key={key} type="button"
                                    className={`${styles.chip} ${filter === key ? styles.chipActive : ''}`}
                                    onClick={() => setFilter(key)}>
                                {label}
                            </button>
                        ))}
                    </div>
                    {shownMoves.length === 0 ? (
                        <p className={styles.empty}>
                            {moves.length === 0 ? 'No stock activity yet.' : 'Nothing of this kind in what is loaded. Load more below.'}
                        </p>
                    ) : shownMoves.map(m => (
                        <div key={m.id} className={styles.moveRow}>
                            <div className={styles.rowMain}>
                                <span className={styles.rowTitle}>{m.listingTitle}</span>
                                <span className={styles.muted}>
                                    {REASON_LABELS[m.reason] || m.reason}
                                    {m.branchName ? ` · ${m.branchName}` : ''} · {when(m.createdAt)}
                                    {m.note ? ` · ${m.note}` : ''}
                                </span>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <span className={m.delta > 0 ? styles.plus : styles.minus}>
                                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                                </span>
                                <div className={styles.muted}>now {m.quantityAfter}</div>
                            </div>
                        </div>
                    ))}
                    {moreMoves && (
                        <button type="button" className={styles.more} onClick={() => loadMoves(movePage + 1)}>
                            Load more
                        </button>
                    )}
                </section>
            </div>
        </SellerShell>
    );
}
