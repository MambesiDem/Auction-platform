import { useEffect, useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import styles from '../pages/seller/SellerProfilePage.module.css';

const TYPES = [
    { value: 'CHEQUE', label: 'Cheque or current' },
    { value: 'SAVINGS', label: 'Savings' },
    { value: 'BUSINESS', label: 'Business' },
];

const EMPTY = { bankName: '', accountHolder: '', accountType: 'SAVINGS', accountNumber: '', branchCode: '' };

// Where the store's earnings are paid. Only the owner sees this card.
export default function PayoutDetailsCard({ profile }) {
    const [loading, setLoading] = useState(true);
    const [saved, setSaved] = useState(null);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        let stopped = false;
        axiosInstance.get(`/api/seller-profiles/${profile.id}/payout-details`)
            .then(res => {
                if (stopped) return;
                setSaved(res.data.saved ? res.data : null);
                setEditing(!res.data.saved);
            })
            .catch(() => { if (!stopped) setMessage({ type: 'error', text: 'Could not load your payout details.' }); })
            .finally(() => { if (!stopped) setLoading(false); });
        return () => { stopped = true; };
    }, [profile.id]);

    const set = (key) => (e) => setForm(current => ({ ...current, [key]: e.target.value }));

    const startEdit = () => {
        setForm({
            ...EMPTY,
            bankName: saved?.bankName || '',
            accountHolder: saved?.accountHolder || '',
            accountType: saved?.accountType || 'SAVINGS',
            branchCode: saved?.branchCode || '',
        });
        setEditing(true);
        setMessage(null);
    };

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
            const res = await axiosInstance.put(`/api/seller-profiles/${profile.id}/payout-details`, form);
            setSaved(res.data);
            setEditing(false);
            setForm(EMPTY);
            setMessage({ type: 'ok', text: 'Payout details saved.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Could not save your payout details.' });
        } finally {
            setBusy(false);
        }
    };

    if (loading) return null;

    return (
        <div className={styles.card}>
            <h3 className={styles.soonTitle}>Payout details</h3>
            <p className={styles.note}>
                This is the bank account your earnings are paid into. Only you, as the owner, can see or change it.
                We show only the last 4 digits of the account number once it is saved.
            </p>

            {profile.verificationLevel < 1 && (
                <p className={styles.note} style={{ color: 'var(--red, #b3261e)' }}>
                    Your earnings are paid out once your store is verified. Request verification on this page.
                </p>
            )}

            {saved && !editing && (
                <div style={{ marginTop: 12, fontSize: 14, lineHeight: 1.7 }}>
                    <div><strong>{saved.bankName}</strong> · {saved.accountType.toLowerCase()} account</div>
                    <div>{saved.accountHolder}</div>
                    <div>Account {saved.accountNumberMasked} · Branch {saved.branchCode}</div>
                    <button type="button" className={styles.saveBtn} style={{ marginTop: 12 }} onClick={startEdit}>
                        Change details
                    </button>
                </div>
            )}

            {editing && (
                <form onSubmit={submit} style={{ marginTop: 14 }}>
                    <div className={styles.field}>
                        <label className={styles.label}>Bank</label>
                        <input className={styles.input} value={form.bankName} onChange={set('bankName')} maxLength={80} required />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Account holder</label>
                        <input className={styles.input} value={form.accountHolder} onChange={set('accountHolder')} maxLength={120} required />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Account type</label>
                        <select className={styles.input} value={form.accountType} onChange={set('accountType')}>
                            {TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                        </select>
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Account number</label>
                        <input className={styles.input} inputMode="numeric" autoComplete="off"
                            value={form.accountNumber} onChange={set('accountNumber')} maxLength={20} required />
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>Branch code (6 digits)</label>
                        <input className={styles.input} inputMode="numeric" autoComplete="off"
                            value={form.branchCode} onChange={set('branchCode')} maxLength={10} required />
                    </div>
                    <button type="submit" className={styles.saveBtn} disabled={busy}>
                        {busy ? 'Saving…' : 'Save payout details'}
                    </button>
                    {saved && (
                        <button type="button" className={styles.saveBtn}
                            style={{ marginLeft: 8, background: 'transparent', color: 'var(--navy)' }}
                            onClick={() => setEditing(false)}>
                            Cancel
                        </button>
                    )}
                </form>
            )}

            {message && (
                <p className={styles.note} role="status"
                    style={{ color: message.type === 'error' ? 'var(--red, #b3261e)' : 'var(--navy)' }}>
                    {message.text}
                </p>
            )}
        </div>
    );
}
