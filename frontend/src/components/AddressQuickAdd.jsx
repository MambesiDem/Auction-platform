import { useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import AddressFields, {
    EMPTY_ADDRESS,
    addressPayload,
    validateAddress,
} from './AddressFields';
import styles from './AddressUi.module.css';

const PHONE = /^\+?[0-9 ]{9,15}$/;

// A compact "add a delivery address" form that can sit inside another page
// (for example an order waiting for payment). It saves to the address book
// and hands the saved address back through onSaved.
export default function AddressQuickAdd({ idPrefix = 'quick', onSaved, onCancel }) {
    const { user } = useAuth();
    const [form, setForm] = useState({
        label: 'Home',
        recipientName: user?.fullName || '',
        phone: '',
        address: EMPTY_ADDRESS,
    });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const handleSave = async (event) => {
        event.preventDefault();
        if (busy) return;

        if (!form.label.trim()) {
            setError('Give this address a label, for example "Home" or "Work".');
            return;
        }
        if (!form.recipientName.trim()) {
            setError('Enter the name of the person receiving the delivery.');
            return;
        }
        if (!PHONE.test(form.phone.trim())) {
            setError('Enter a phone number the driver can call.');
            return;
        }

        const problem = validateAddress(form.address);
        if (problem) {
            setError(problem);
            return;
        }

        setBusy(true);
        setError('');

        try {
            const response = await axiosInstance.post('/api/addresses', {
                label: form.label.trim(),
                recipientName: form.recipientName.trim(),
                phone: form.phone.trim(),
                address: addressPayload(form.address),
            });
            await onSaved(response.data);
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save this address. Please try again.');
            setBusy(false);
        }
    };

    return (
        <form className={styles.form} onSubmit={handleSave} noValidate>
            <h4 className={styles.formTitle}>New delivery address</h4>

            {error && <div className={styles.formError} role="alert">{error}</div>}

            <div className={styles.fieldGrid}>
                <div className={styles.field}>
                    <label className={styles.label} htmlFor={`${idPrefix}-label`}>Label</label>
                    <input
                        id={`${idPrefix}-label`}
                        className={styles.input}
                        value={form.label}
                        onChange={event => setForm({ ...form, label: event.target.value })}
                        maxLength={40}
                        placeholder="Home"
                        disabled={busy}
                    />
                </div>

                <div className={styles.field}>
                    <label className={styles.label} htmlFor={`${idPrefix}-recipient`}>Recipient</label>
                    <input
                        id={`${idPrefix}-recipient`}
                        className={styles.input}
                        value={form.recipientName}
                        onChange={event => setForm({ ...form, recipientName: event.target.value })}
                        maxLength={100}
                        disabled={busy}
                    />
                </div>

                <div className={`${styles.field} ${styles.fieldFull}`}>
                    <label className={styles.label} htmlFor={`${idPrefix}-phone`}>Phone number</label>
                    <input
                        id={`${idPrefix}-phone`}
                        className={styles.input}
                        value={form.phone}
                        onChange={event => setForm({ ...form, phone: event.target.value })}
                        inputMode="tel"
                        placeholder="082 123 4567"
                        disabled={busy}
                    />
                </div>
            </div>

            <AddressFields
                idPrefix={idPrefix}
                values={form.address}
                onChange={address => setForm({ ...form, address })}
                disabled={busy}
                instructionsLabel="Delivery notes, such as a gate code (optional)"
            />

            <div className={styles.formActions}>
                {onCancel && (
                    <button type="button" className={styles.ghostBtn} onClick={onCancel} disabled={busy}>
                        Cancel
                    </button>
                )}
                <button type="submit" className={styles.primaryBtn} disabled={busy}>
                    {busy ? 'Saving...' : 'Save and use this address'}
                </button>
            </div>
        </form>
    );
}
