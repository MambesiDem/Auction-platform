import useShareLocation from './useShareLocation';
import styles from './DriverUi.module.css';
import card from './DeliveryCard.module.css';

const MESSAGE = {
    off: 'Off. Buyers and sellers cannot see where you are.',
    starting: 'Starting... allow location access if your browser asks.',
    live: 'On. The buyer and seller of your active deliveries can see you on a map.',
    denied: 'Location is blocked in your browser. Allow it for this site and try again.',
    unavailable: 'Could not get your position. Check that location is on for your device.',
    error: 'Could not send your position. Retrying...',
};

// A driver chooses to share their live position. It is sent only for active deliveries and not kept after handover.
export default function ShareLocationBar({ deliveryIds }) {
    const { sharing, state, lastSent, start, stop } = useShareLocation(deliveryIds);

    if (deliveryIds.length === 0) return null;

    return (
        <section className={styles.section}>
            <div className={styles.sectionHead}>
                <span className={styles.sectionTitle}>Share my live location</span>
                <button type="button" className={sharing ? styles.ghostBtn : styles.acceptBtn} onClick={sharing ? stop : start}>
                    {sharing ? 'Stop sharing' : 'Start sharing'}
                </button>
            </div>
            <p className={card.hidden} style={{ margin: 0 }}>
                {MESSAGE[state]}
                {state === 'live' && lastSent ? ` Last sent ${lastSent.toLocaleTimeString()}.` : ''}
            </p>
            <p className={card.hidden} style={{ margin: '6px 0 0' }}>
                Keep this page open while you drive. Only your latest position is kept, only the buyer and seller of the
                delivery can see it, and it is deleted when the delivery is confirmed.
            </p>
        </section>
    );
}
