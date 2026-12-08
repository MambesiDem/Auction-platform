import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import { formatAddress } from './AddressFields';
import AddressQuickAdd from './AddressQuickAdd';
import styles from './OrderDelivery.module.css';

const rand = (value) =>
    `R${Number(value || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

/**
 * Shown on an order that is waiting for payment. The buyer picks where it goes,
 * sees the delivery price and the total to pay. onQuote(orderId, quote) tells the
 * page whether the order is ready to pay.
 */
export default function OrderDelivery({ orderId, itemTotal, onQuote }) {
    const [quote, setQuote] = useState(null); // null while loading
    const [addresses, setAddresses] = useState([]);
    const [addressesLoaded, setAddressesLoaded] = useState(false);
    const [editing, setEditing] = useState(false);
    const [adding, setAdding] = useState(false);
    const [choice, setChoice] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const loadQuote = useCallback(async () => {
        let result;

        try {
            const response = await axiosInstance.get(`/api/orders/${orderId}/delivery-quote`);
            result = response.data;
        } catch (err) {
            result = {
                available: false,
                message: err.response?.data?.message || 'Could not work out the delivery price.',
                price: null,
            };
        }

        setQuote(result);
        onQuote(orderId, result);
    }, [orderId, onQuote]);

    useEffect(() => {
        loadQuote();
    }, [loadQuote]);

    const showPicker = editing || (quote !== null && !quote.available);

    // Saved addresses are only needed when the buyer has to pick or change one.
    useEffect(() => {
        if (!showPicker || addressesLoaded) return undefined;

        let alive = true;

        axiosInstance.get('/api/addresses')
            .then(response => { if (alive) setAddresses(response.data || []); })
            .catch(() => { if (alive) setAddresses([]); })
            .finally(() => { if (alive) setAddressesLoaded(true); });

        return () => { alive = false; };
    }, [showPicker, addressesLoaded]);

    useEffect(() => {
        if (addressesLoaded && !choice && addresses.length > 0) {
            const preferred = addresses.find(item => item.isDefault) || addresses[0];
            setChoice(preferred.id);
        }
    }, [addressesLoaded, choice, addresses]);

    // Attach an address from the address book to this order and refresh the price.
    const attach = async (userAddressId) => {
        await axiosInstance.put(`/api/orders/${orderId}/dropoff-address`, { userAddressId });
        setEditing(false);
        setAdding(false);
        await loadQuote();
    };

    // A new address was just saved: add it to the list and use it for this order.
    const handleNewAddress = async (item) => {
        setAddresses(current => [...current, item]);
        setChoice(item.id);
        setError('');

        try {
            await attach(item.id);
        } catch (err) {
            setAdding(false);
            setError(err.response?.data?.message || 'Saved the address, but could not use it for this order. Pick it below.');
        }
    };

    const save = async () => {
        if (!choice || busy) return;

        setBusy(true);
        setError('');

        try {
            await attach(choice);
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the address. Please try again.');
        } finally {
            setBusy(false);
        }
    };

    const ready = quote !== null && quote.available;
    const total = ready ? Number(itemTotal || 0) + Number(quote.price) : null;

    return (
        <div className={styles.box}>
            <div className={styles.row}>
                <span className={styles.label}>Delivery</span>
                <span className={styles.value}>
                    {quote === null ? 'Working it out...' : ready ? rand(quote.price) : '-'}
                </span>
            </div>

            {ready && (
                <div className={`${styles.row} ${styles.total}`}>
                    <span className={styles.label}>Total to pay</span>
                    <span className={styles.value}>{rand(total)}</span>
                </div>
            )}

            {quote !== null && !quote.available && quote.message && (
                <p className={styles.warn}>{quote.message}</p>
            )}

            {showPicker && (
                <div className={styles.picker}>
                    {!addressesLoaded ? (
                        <p className={styles.hint}>Loading your addresses...</p>
                    ) : adding || addresses.length === 0 ? (
                        <>
                            {addresses.length === 0 && (
                                <p className={styles.hint}>
                                    Where should this be delivered? Add an address to see the delivery price.
                                </p>
                            )}
                            <AddressQuickAdd
                                idPrefix={`order-${orderId}`}
                                onSaved={handleNewAddress}
                                onCancel={addresses.length > 0 ? () => setAdding(false) : undefined}
                            />
                        </>
                    ) : (
                        <>
                            <label className={styles.pickLabel} htmlFor={`deliver-${orderId}`}>
                                Deliver to
                            </label>
                            <select
                                id={`deliver-${orderId}`}
                                className={styles.select}
                                value={choice}
                                onChange={event => setChoice(event.target.value)}
                                disabled={busy || !addressesLoaded}
                            >
                                {addresses.map(item => (
                                    <option key={item.id} value={item.id}>
                                        {item.label} · {formatAddress(item.address)}
                                    </option>
                                ))}
                            </select>

                            <div className={styles.actions}>
                                <button
                                    type="button"
                                    className={styles.saveBtn}
                                    onClick={save}
                                    disabled={busy || !choice}
                                >
                                    {busy ? 'Saving...' : 'Use this address'}
                                </button>

                                <button
                                    type="button"
                                    className={styles.linkBtn}
                                    onClick={() => { setAdding(true); setError(''); }}
                                    disabled={busy}
                                >
                                    Add a new address
                                </button>

                                {editing && ready && (
                                    <button
                                        type="button"
                                        className={styles.linkBtn}
                                        onClick={() => { setEditing(false); setError(''); }}
                                        disabled={busy}
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}

            {ready && !editing && (
                <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => { setEditing(true); setError(''); }}
                >
                    Change delivery address
                </button>
            )}

            {error && <p className={styles.error} role="alert">{error}</p>}
        </div>
    );
}