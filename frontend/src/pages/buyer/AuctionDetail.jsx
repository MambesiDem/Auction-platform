import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { applyBid, auctionDate, useAuctionSync } from '../../utils/auctionLifecycle';
import BidModal from '../../components/BidModal';
import useLoginGate from '../../utils/useLoginGate';
import ItemShell from './ItemShell';
import styles from './ItemPages.module.css';
import Icon from '../../components/Icon';

const TYPE_LABELS = {
    INDIVIDUAL: 'Individual seller',
    INFORMAL_BUSINESS: 'Informal business',
    REGISTERED_BUSINESS: 'Registered business',
};

const rand = (value) =>
    `R${Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const when = (value) => {
    const date = value ? auctionDate(value) : null;
    if (!date || Number.isNaN(date.getTime())) return '–';
    return date.toLocaleString('en-ZA', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Johannesburg',
    });
};

function countdown(ms) {
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return h > 0 ? `${h}h ${m}m` : `${m}:${String(s).padStart(2, '0')}`;
}

function describe(auction) {
    const now = new Date();
    const start = auctionDate(auction.startTime);
    const end = auctionDate(auction.endTime);

    if (!auction.active) return { state: 'ended', label: 'Closed' };
    if (now < start) return { state: 'upcoming', label: `Starts in ${countdown(start - now)}` };
    if (now < end) return { state: 'live', label: `${countdown(end - now)} left` };
    return { state: 'ended', label: 'Ended' };
}

export default function AuctionDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const requireLogin = useLoginGate();
    const [auction, setAuction] = useState(null);
    const [status, setStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [bidding, setBidding] = useState(false);

    const fetchData = useCallback(async () => {
        try {
            const res = await axiosInstance.get(`/api/auctions/${id}`);
            setAuction(res.data);
            setError('');
        } catch (err) {
            setError(err.response?.data?.message || 'This auction could not be loaded.');
        } finally {
            setLoading(false);
        }
    }, [id]);

    // Live bids update the price while the page is open.
    const clock = useAuctionSync(fetchData, true, bid => {
        setAuction(prev => (prev ? applyBid([prev], bid)[0] || prev : prev));
    });

    useEffect(() => {
        setStatus(auction ? describe(auction) : null);
    }, [auction, clock]);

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

    if (!auction) {
        return (
            <ItemShell>
                {back}
                <div className={styles.errorBox} role="alert">
                    {error || 'This auction could not be found.'}
                </div>
            </ItemShell>
        );
    }

    const live = status?.state === 'live';
    const mine = Boolean(auction.ownerEmail); // only the seller (or an admin) is sent this
    const priceLabel = auction.hasBids ? 'Current bid' : 'Starting price';
    const myBid = Number(auction.myHighestBid);

    return (
        <ItemShell>
            {back}

            <div className={styles.detail}>
                <div className={styles.imageWrap}>
                    {auction.imageUrl ? (
                        <img src={auction.imageUrl} alt={auction.title} className={styles.image} />
                    ) : (
                        <div className={styles.imagePlaceholder}><Icon name="package" size={56} /></div>
                    )}
                </div>

                <div className={styles.info}>
                    <div className={styles.badges}>
                        {status && (
                            <span className={`${styles.badge} ${
                                status.state === 'live' ? styles.badgeLive
                                    : status.state === 'upcoming' ? styles.badgeUpcoming
                                        : styles.badgeEnded
                            }`}>
                                {status.label}
                            </span>
                        )}
                        {auction.extended && <span className={`${styles.badge} ${styles.badgeWarn}`}>Extended</span>}
                        {!auction.reserveMet && (
                            <span className={`${styles.badge} ${styles.badgeWarn}`}>Reserve not yet met</span>
                        )}
                    </div>

                    <h1 className={styles.title}>{auction.title}</h1>

                    <div className={styles.priceBox}>
                        <p className={styles.priceLabel}>{priceLabel}</p>
                        <p className={styles.price}>{rand(auction.currentPrice)}</p>
                        {myBid > 0 && (
                            <p className={styles.priceSub}>Your highest bid: {rand(myBid)}</p>
                        )}
                    </div>

                    <div className={styles.actions}>
                        {mine ? (
                            <button type="button" className={styles.disabledBtn} disabled>
                                This is your listing
                            </button>
                        ) : (
                            <button
                                type="button"
                                className={live ? styles.primaryBtn : styles.disabledBtn}
                                disabled={!live}
                                onClick={() => requireLogin() && setBidding(true)}
                            >
                                {status?.state === 'upcoming' ? 'Bidding not open yet'
                                    : live ? 'Place bid' : 'Auction ended'}
                            </button>
                        )}
                    </div>

                    <dl className={styles.facts}>
                        <div className={styles.fact}>
                            <dt>Bids</dt>
                            <dd>{auction.bidCount || 0}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt>Starting price</dt>
                            <dd>{rand(auction.startingPrice)}</dd>
                        </div>
                        {live && (
                            <div className={styles.fact}>
                                <dt>Next minimum bid</dt>
                                <dd>{rand(auction.nextMinimumBid)}</dd>
                            </div>
                        )}
                        <div className={styles.fact}>
                            <dt>Starts</dt>
                            <dd>{when(auction.startTime)}</dd>
                        </div>
                        <div className={styles.fact}>
                            <dt>Ends</dt>
                            <dd>{when(auction.endTime)}</dd>
                        </div>
                    </dl>

                    <p className={styles.note}>
                        A bid in the last {auction.extensionThresholdMinutes} minutes extends the
                        auction by {auction.extensionDurationMinutes} minutes.
                    </p>

                    {auction.sellerSlug && (
                        <div className={styles.sellerCard}>
                            <div className={styles.sellerAvatar}>
                                {auction.sellerName?.[0]?.toUpperCase() || 'S'}
                            </div>
                            <div className={styles.sellerText}>
                                <p className={styles.sellerName}>
                                    {auction.sellerName}
                                    {auction.sellerVerified && (
                                        <span className={styles.verified}>✓ Verified</span>
                                    )}
                                </p>
                                <p className={styles.sellerMeta}>
                                    {TYPE_LABELS[auction.sellerType] || 'Seller'}
                                </p>
                            </div>
                            <Link to={`/buyer/seller/${auction.sellerSlug}`} className={styles.sellerLink}>
                                View seller →
                            </Link>
                        </div>
                    )}
                </div>
            </div>

            <div className={styles.section}>
                <h2 className={styles.sectionTitle}>About this item</h2>
                <p className={styles.description}>{auction.description}</p>
            </div>

            {bidding && (
                <BidModal
                    auction={auction}
                    onClose={() => setBidding(false)}
                    onBidPlaced={fetchData}
                />
            )}
        </ItemShell>
    );
}