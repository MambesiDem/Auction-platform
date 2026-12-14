import { useEffect, useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import styles from '../pages/seller/SellerProfilePage.module.css';

const EMPTY = { kind: 'IDENTITY', legalName: '', registrationNumber: '', contactPhone: '' };

// Lets the store owner ask to be verified. An administrator checks the documents by phone or email.
export default function VerificationCard({ profile }) {
    const [state, setState] = useState(null);
    const [form, setForm] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        let stopped = false;
        axiosInstance.get(`/api/seller-profiles/${profile.id}/verification`)
            .then(res => { if (!stopped) setState(res.data); })
            .catch(() => {});
        return () => { stopped = true; };
    }, [profile.id]);

    const set = (key) => (e) => setForm(current => ({ ...current, [key]: e.target.value }));

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
            const res = await axiosInstance.post(`/api/seller-profiles/${profile.id}/verification`, form);
            setState(res.data);
            setForm(EMPTY);
        } catch (err) {
            setMessage(err.response?.data?.message || 'Could not send your request.');
        } finally {
            setBusy(false);
        }
    };

    if (!state) return null;
    const latest = state.latest;
    const pending = latest && latest.status === 'PENDING';

    return (
        <div className={styles.card}>
            <h3 className={styles.soonTitle}>Verification</h3>
            <p className={styles.note}>
                Verified stores get a badge that buyers can see. For your safety we do not collect ID documents on
                this site. After you send a request, we contact you to check them.
            </p>

            {state.verificationLevel > 0 && (
                <p style={{ fontSize: 14, marginTop: 10 }}>
                    <strong>Verified · level {state.verificationLevel}</strong>
                </p>
            )}

            {pending && (
                <p style={{ fontSize: 14, marginTop: 10 }}>
                    Your {latest.kind === 'IDENTITY' ? 'identity' : 'business'} request is waiting for review.
                </p>
            )}

            {latest && latest.status === 'REJECTED' && (
                <p className={styles.note} style={{ color: 'var(--red, #b3261e)' }}>
                    Your last request was declined: {latest.reviewNote}
                </p>
            )}

            {state.canRequest && (
                <form onSubmit={submit} style={{ marginTop: 14 }}>
                    <div className={styles.field}>
                        <label className={styles.label}>What do you want to verify?</label>
                        <select className={styles.input} value={form.kind} onChange={set('kind')}>
                            {state.verificationLevel < 1 && <option value="IDENTITY">My identity (level 1)</option>}
                            <option value="BUSINESS">My registered business (level 2)</option>
                        </select>
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label}>
                            {form.kind === 'BUSINESS' ? 'Registered business name' : 'Full legal name'}
                        </label>
                        <input className={styles.input} value={form.legalName} onChange={set('legalName')} maxLength={150} required />
                    </div>
                    {form.kind === 'BUSINESS' && (
                        <div className={styles.field}>
                            <label className={styles.label}>Business registration number</label>
                            <input className={styles.input} value={form.registrationNumber} onChange={set('registrationNumber')} maxLength={40} required />
                        </div>
                    )}
                    <div className={styles.field}>
                        <label className={styles.label}>Phone number we can reach you on</label>
                        <input className={styles.input} inputMode="tel" value={form.contactPhone} onChange={set('contactPhone')} maxLength={30} required />
                    </div>
                    <button type="submit" className={styles.saveBtn} disabled={busy}>
                        {busy ? 'Sending…' : 'Request verification'}
                    </button>
                </form>
            )}

            {message && <p className={styles.note} role="status" style={{ color: 'var(--red, #b3261e)' }}>{message}</p>}
        </div>
    );
}
