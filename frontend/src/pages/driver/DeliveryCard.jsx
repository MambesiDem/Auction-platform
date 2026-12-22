import { useState } from 'react';
import Icon from '../../components/Icon';
import { directionsUrl } from '../../utils/geo';
import {
    STEPS, STATUS_LABELS, TRACK, statusClass, rand, jobTitle, isBuyNow, timeAgo, DeliveryMoney,
} from './driverParts';
import styles from './DriverUi.module.css';
import card from './DeliveryCard.module.css';

const formatAddress = (a) =>
    a ? [a.line1, a.line2, a.suburb, a.city, a.postalCode].filter(Boolean).join(', ') : '';

// One stop (pickup or drop-off). The full address and phone appear once the job is yours.
function Stop({ kind, delivery, next }) {
    const pickup = kind === 'pickup';
    const address = pickup ? delivery.pickupAddress : delivery.dropoffAddress;
    const area = pickup ? delivery.pickupArea : delivery.dropoffArea;
    const name = pickup ? delivery.pickupLocationName : delivery.dropoffRecipientName;
    const phone = pickup ? delivery.pickupPhone : delivery.dropoffPhone;
    const hasPin = address && address.latitude != null && address.longitude != null;

    return (
        <div className={`${card.stop} ${next ? card.stopNext : ''}`}>
            <p className={card.stopLabel}>{pickup ? 'Pickup' : 'Drop-off'}{next ? ' · next stop' : ''}</p>
            {name && <p className={card.stopName}>{name}</p>}
            <p className={card.stopAddr}>
                {address ? formatAddress(address) : (area || 'Address not available')}
                {address?.instructions && <><br />Note: {address.instructions}</>}
            </p>
            {!address && <p className={card.hidden}>The full address is shown after you accept.</p>}
            <div className={card.stopLinks}>
                {phone && <a href={`tel:${phone}`}>Call {phone}</a>}
                {hasPin && (
                    <a href={directionsUrl(address.latitude, address.longitude)} target="_blank" rel="noopener noreferrer">
                        Directions
                    </a>
                )}
            </div>
        </div>
    );
}

export default function DeliveryCard({ delivery, onStep, defaultOpen = false }) {
    const [open, setOpen] = useState(defaultOpen);
    const step = STEPS[delivery.status];
    const stepIndex = TRACK.findIndex(item => item.key === delivery.status);
    const nextStop = delivery.status === 'ACCEPTED' ? 'pickup'
        : (delivery.status === 'PICKED_UP' || delivery.status === 'IN_TRANSIT') ? 'dropoff' : null;
    const updated = timeAgo(delivery.updatedAt);

    const route = [delivery.pickupArea, delivery.dropoffArea].filter(Boolean).join('  →  ');
    const summary = step ? `Next: ${step.title}`
        : delivery.status === 'DELIVERED' ? 'Delivered' : delivery.status === 'CANCELLED' ? 'Cancelled' : '';

    return (
        <div className={card.card}>
            <button type="button" className={card.head} onClick={() => setOpen(o => !o)} aria-expanded={open}>
                <span className={card.headLeft}>
                    <span className={card.icon} aria-hidden="true"><Icon name="package" size={24} /></span>
                    <span className={card.titleBlock}>
                        <h3 className={card.title}>
                            {jobTitle(delivery)}
                            {isBuyNow(delivery) && <span className={card.chip}>Buy Now</span>}
                        </h3>
                        {route && <p className={card.route}>{route}</p>}
                        {!open && summary && <p className={card.summary}>{summary}{updated ? ` · updated ${updated}` : ''}</p>}
                    </span>
                </span>
                <span className={card.headRight}>
                    {delivery.payout != null && <span className={card.earn}>{rand(delivery.payout)}</span>}
                    <span className={`${styles.statusBadge} ${statusClass(delivery.status)}`}>
                        {STATUS_LABELS[delivery.status] || delivery.status}
                    </span>
                    <span className={`${card.chevron} ${open ? card.chevronOpen : ''}`} aria-hidden="true">▾</span>
                </span>
            </button>

            {open && (
                <div className={card.body}>
                    {delivery.status !== 'CANCELLED' && (
                        <div className={styles.tracker} style={{ padding: '0 0 16px' }}>
                            {TRACK.map((item, index) => (
                                <div key={item.key} className={styles.trackerStep}>
                                    <div className={`${styles.trackerDot} ${index <= stepIndex ? styles.trackerDotDone : ''}`}>
                                        {index <= stepIndex ? '✓' : index + 1}
                                    </div>
                                    <p className={`${styles.trackerLabel} ${index <= stepIndex ? styles.trackerLabelDone : ''}`}>
                                        {item.label}
                                    </p>
                                    {index < TRACK.length - 1 && (
                                        <div className={`${styles.trackerLine} ${index < stepIndex ? styles.trackerLineDone : ''}`} />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    <div className={card.stops}>
                        <Stop kind="pickup" delivery={delivery} next={nextStop === 'pickup'} />
                        <Stop kind="dropoff" delivery={delivery} next={nextStop === 'dropoff'} />
                    </div>

                    <DeliveryMoney job={delivery} />

                    <div className={card.rows}>
                        {delivery.distanceKm != null && (
                            <div className={card.row}><span className={card.rowLabel}>Distance</span><span className={card.rowValue}>{delivery.distanceKm} km</span></div>
                        )}
                        {delivery.sellerEmail && (
                            <div className={card.row}><span className={card.rowLabel}>Seller</span><span className={card.rowValue}>{delivery.sellerEmail}</span></div>
                        )}
                        {delivery.buyerEmail && (
                            <div className={card.row}><span className={card.rowLabel}>Buyer</span><span className={card.rowValue}>{delivery.buyerEmail}</span></div>
                        )}
                    </div>

                    {step && (
                        <div className={styles.stepBox} style={{ margin: 0 }}>
                            <div className={styles.stepText}>
                                <p className={styles.stepTitle}>{step.title}</p>
                                <p className={styles.stepBody}>{step.text}</p>
                            </div>
                            <button type="button" className={styles.acceptBtn} onClick={() => onStep(delivery)}>
                                {step.action}
                            </button>
                        </div>
                    )}

                    {delivery.status === 'DELIVERED' && <p className={styles.doneNote} style={{ padding: 0 }}>Delivery confirmed. Thank you.</p>}
                    {delivery.status === 'CANCELLED' && <p className={styles.doneNote} style={{ padding: 0 }}>This delivery was cancelled.</p>}
                </div>
            )}
        </div>
    );
}
