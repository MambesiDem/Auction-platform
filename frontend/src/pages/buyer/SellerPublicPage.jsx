import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { getAllPages } from '../../api/transactions';
import { auctionState } from '../../utils/auctionLifecycle';
import ItemShell from './ItemShell';
import SellerReviews from './SellerReviews';
import SellerActions from './SellerActions';
import styles from './ItemPages.module.css';
import previewStyles from './SellerPreview.module.css';
import browse from './BuyerBrowse.module.css';
import Icon from '../../components/Icon';
import MapView from '../../components/MapView';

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

// A seller looking at their own store the way buyers see it. Nothing in it can be used.
function PreviewShell({ children, onBack }) {
    const frameRef = useRef(null);

    useEffect(() => {
        const frame = frameRef.current;
        if (!frame) return undefined;
        // "inert" stops every click, tap and key press inside, and hides it from tab order.
        frame.setAttribute('inert', '');
        return () => frame.removeAttribute('inert');
    }, []);

    return (
        <div className={previewStyles.page}>
            <div className={previewStyles.bar} role="status">
                <div>
                    <strong>Preview</strong>
                    <span> This is how buyers see your store. It is read-only, so nothing here can be clicked.</span>
                </div>
                <button type="button" className={previewStyles.backBtn} onClick={onBack}>
                    Back to your profile
                </button>
            </div>
            <div
                ref={frameRef}
                className={previewStyles.frame}
                onClickCapture={event => event.preventDefault()}
            >
                {children}
            </div>
        </div>
    );
}

export default function SellerPublicPage({ preview = false }) {
    const { slug } = useParams();
    const navigate = useNavigate();
    const [card, setCard] = useState(null);
    const [auctions, setAuctions] = useState([]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [pins, setPins] = useState([]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setNotFound(false);

        async function load() {
            const [cardResult, auctionResult, itemResult] = await Promise.allSettled([
                axiosInstance.get(`/api/public/sellers/${encodeURIComponent(slug)}`),
                getAllPages('/api/auctions', { activeOnly: true }),
                axiosInstance.get('/api/product-listings', { params: { seller: slug, size: 24 } }),
            ]);
            if (cancelled) return;

            if (cardResult.status === 'fulfilled') {
                setCard(cardResult.value.data);
            } else {
                setCard(null);
                setNotFound(true);
            }

            if (auctionResult.status === 'fulfilled') {
                setAuctions(
                    auctionResult.value.data.filter(
                        a => a.sellerSlug === slug && auctionState(a) !== 'Closed'
                    )
                );
            } else {
                console.error('Could not load seller auctions', auctionResult.reason);
            }

            if (itemResult.status === 'fulfilled') {
                setItems(itemResult.value.data.content || []);
            } else {
                console.error('Could not load seller items', itemResult.reason);
            }
            setLoading(false);
        }

        load();
        return () => { cancelled = true; };
    }, [slug]);

    useEffect(() => {
        let alive = true;
        axiosInstance.get('/api/public/store-map', { params: { slug } })
            .then(res => { if (alive) setPins(res.data || []); })
            .catch(() => { if (alive) setPins([]); });
        return () => { alive = false; };
    }, [slug]);

    const Shell = preview ? PreviewShell : ItemShell;
    const shellProps = preview ? { onBack: () => navigate('/seller/profile') } : {};

    const back = preview ? null : (
        <button type="button" className={styles.back} onClick={() => navigate(-1)}>
            ← Back
        </button>
    );

    if (loading) {
        return (
            <Shell {...shellProps}>
                <div className={styles.loading}>Loading...</div>
            </Shell>
        );
    }

    if (notFound || !card) {
        return (
            <Shell {...shellProps}>
                {back}
                <div className={styles.errorBox} role="alert">
                    This seller could not be found.
                </div>
            </Shell>
        );
    }

    const since = card.memberSince
        ? new Date(card.memberSince).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })
        : null;

    return (
        <Shell {...shellProps}>
            {back}

            <div className={styles.profileHead}>
                <div className={styles.profileAvatar}>
                    {card.logoUrl ? (
                        <img src={card.logoUrl} alt={`${card.displayName} logo`} className={styles.avatarImg} />
                    ) : (
                        card.displayName?.[0]?.toUpperCase() || 'S'
                    )}
                </div>
                <div>
                    <h1 className={styles.profileName}>
                        {card.displayName}
                        {card.verified && <span className={styles.verified}>✓ Verified</span>}
                    </h1>
                    <p className={styles.sellerMeta}>
                        {TYPE_LABELS[card.sellerType] || 'Seller'}
                        {since && <> · Selling since {since}</>}
                    </p>
                    {card.tagline && <p className={styles.sellerTagline}>{card.tagline}</p>}
                    {preview ? (
                        <p className={styles.sellerMeta}>
                            {card.followers} follower{card.followers === 1 ? '' : 's'}
                        </p>
                    ) : (
                        <SellerActions slug={slug} followers={card.followers} />
                    )}
                    <div className={styles.profileStats}>
                        <div>
                            <p className={styles.statValue}>
                                {card.reviewCount > 0 ? `★ ${card.averageRating.toFixed(1)}` : '—'}
                            </p>
                            <p className={styles.statLabel}>
                                {card.reviewCount > 0
                                    ? `${card.reviewCount} review${card.reviewCount === 1 ? '' : 's'}`
                                    : 'No reviews yet'}
                            </p>
                        </div>
                        <div>
                            <p className={styles.statValue}>{card.liveAuctions}</p>
                            <p className={styles.statLabel}>Live auctions</p>
                        </div>
                        <div>
                            <p className={styles.statValue}>{card.liveListings}</p>
                            <p className={styles.statLabel}>Buy Now items</p>
                        </div>
                    </div>
                </div>
            </div>

            {card.about && (
                <>
                    <h2 className={styles.sectionTitle}>About</h2>
                    <p className={styles.sellerAbout}>{card.about}</p>
                </>
            )}

            <h2 className={styles.sectionTitle}>Live auctions</h2>

            {auctions.length === 0 ? (
                <div className={styles.emptyBox}>This seller has no live auctions right now.</div>
            ) : (
                <div className={browse.grid}>
                    {auctions.map(auction => (
                        <div
                            key={auction.id}
                            className={browse.card}
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate(`/buyer/auction/${auction.id}`)}
                        >
                            <div className={browse.cardImageWrap}>
                                {auction.imageUrl ? (
                                    <img src={auction.imageUrl} alt={auction.title} className={browse.cardImage} />
                                ) : (
                                    <div className={browse.cardImagePlaceholder}><span><Icon name="package" size={34} /></span></div>
                                )}
                            </div>
                            <div className={browse.cardBody}>
                                <h3 className={browse.cardTitle}>{auction.title}</h3>
                                <p className={browse.cardDesc}>{auction.description}</p>
                                <div className={browse.cardFooter}>
                                    <div>
                                        <p className={browse.cardPriceLabel}>Current bid</p>
                                        <p className={browse.cardPrice}>
                                            R{auction.currentPrice?.toLocaleString()}
                                        </p>
                                    </div>
                                    <button type="button" className={browse.bidBtn}>View</button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {pins.length > 0 && (
                <>
                    <h2 className={styles.sectionTitle} style={{ marginTop: '28px' }}>Where to find us</h2>
                    <MapView pins={pins} height={300} />
                </>
            )}

            <h2 className={styles.sectionTitle} style={{ marginTop: '28px' }}>Buy Now items</h2>

            {items.length === 0 ? (
                <div className={styles.emptyBox}>This seller has no Buy Now items right now.</div>
            ) : (
                <div className={browse.grid}>
                    {items.map(item => (
                        <div
                            key={item.id}
                            className={browse.card}
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate(`/buyer/item/${item.id}`)}
                        >
                            <div className={browse.cardImageWrap}>
                                {item.imageUrl ? (
                                    <img src={item.imageUrl} alt={item.title} className={browse.cardImage} />
                                ) : (
                                    <div className={browse.cardImagePlaceholder}><span><Icon name="package" size={34} /></span></div>
                                )}
                            </div>
                            <div className={browse.cardBody}>
                                <h3 className={browse.cardTitle}>{item.title}</h3>
                                <p className={browse.cardDesc}>{item.description}</p>
                                <div className={browse.cardFooter}>
                                    <div>
                                        <p className={browse.cardPriceLabel}>
                                            {item.stockQuantity < 1 ? 'Sold out' : 'Price'}
                                        </p>
                                        <p className={browse.cardPrice}>{rand(item.unitPrice)}</p>
                                    </div>
                                    <button type="button" className={browse.bidBtn}>View</button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <SellerReviews slug={slug} />
        </Shell>
    );
}