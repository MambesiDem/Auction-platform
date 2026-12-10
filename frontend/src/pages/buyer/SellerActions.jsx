import { useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import useLoginGate from '../../utils/useLoginGate';
import styles from './SellerActions.module.css';

const REASONS = [
    { value: 'SCAM', label: 'Scam or fraud' },
    { value: 'FAKE_OR_COUNTERFEIT', label: 'Fake or counterfeit goods' },
    { value: 'NOT_AS_DESCRIBED', label: 'Items not as described' },
    { value: 'ABUSIVE', label: 'Abusive or threatening behaviour' },
    { value: 'OTHER', label: 'Something else' },
];

const messageFrom = (err, fallback) => err.response?.data?.message || fallback;

// Follow and Report for a public store page. Visitors are sent to sign in first.
export default function SellerActions({ slug, followers }) {
    const { user } = useAuth();
    const requireLogin = useLoginGate();
    const [following, setFollowing] = useState(false);
    const [count, setCount] = useState(followers || 0);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);
    const [reporting, setReporting] = useState(false);
    const [reason, setReason] = useState('SCAM');
    const [details, setDetails] = useState('');
    const [sending, setSending] = useState(false);
    const [reportError, setReportError] = useState('');

    useEffect(() => {
        setCount(followers || 0);
    }, [followers]);

    useEffect(() => {
        if (!user) {
            setFollowing(false);
            return undefined;
        }
        let cancelled = false;
        axiosInstance.get(`/api/sellers/${encodeURIComponent(slug)}/follow`)
            .then(res => {
                if (cancelled) return;
                setFollowing(res.data.following);
                setCount(res.data.followers);
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [slug, user]);

    // Drivers and administrators do not shop, so they do not see these buttons.
    if (user && !['BUYER', 'SELLER'].includes(user.role)) return null;

    const toggleFollow = async () => {
        if (!requireLogin() || busy) return;
        setBusy(true);
        setNotice(null);
        try {
            const url = `/api/sellers/${encodeURIComponent(slug)}/follow`;
            const res = following ? await axiosInstance.delete(url) : await axiosInstance.post(url);
            setFollowing(res.data.following);
            setCount(res.data.followers);
        } catch (err) {
            setNotice(messageFrom(err, 'Could not update that. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const openReport = () => {
        if (!requireLogin()) return;
        setNotice(null);
        setReportError('');
        setReporting(true);
    };

    const sendReport = async (event) => {
        event.preventDefault();
        if (sending) return;
        setSending(true);
        setReportError('');
        try {
            await axiosInstance.post(`/api/sellers/${encodeURIComponent(slug)}/report`, {
                reason,
                details: details.trim(),
            });
            setReporting(false);
            setDetails('');
            setReason('SCAM');
            setNotice('Thank you. Your report was sent and our team will review it.');
        } catch (err) {
            setReportError(messageFrom(err, 'Could not send your report. Please try again.'));
        } finally {
            setSending(false);
        }
    };

    return (
        <div className={styles.wrap}>
            <div className={styles.row}>
                <button
                    type="button"
                    className={following ? styles.following : styles.follow}
                    onClick={toggleFollow}
                    disabled={busy}
                    aria-pressed={following}
                >
                    {following ? 'Following' : 'Follow'}
                </button>
                <span className={styles.count}>
                    {count} follower{count === 1 ? '' : 's'}
                </span>
                <button type="button" className={styles.reportLink} onClick={openReport}>
                    Report this seller
                </button>
            </div>

            {notice && <p className={styles.notice} role="status">{notice}</p>}

            {reporting && (
                <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Report this seller">
                    <form className={styles.modal} onSubmit={sendReport}>
                        <h2 className={styles.title}>Report this seller</h2>
                        <p className={styles.help}>
                            Tell us what is wrong. An administrator will review your report.
                            The seller is not told who reported them.
                        </p>

                        <label className={styles.label} htmlFor="report-reason">Reason</label>
                        <select
                            id="report-reason"
                            className={styles.input}
                            value={reason}
                            onChange={event => setReason(event.target.value)}
                        >
                            {REASONS.map(option => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                        </select>

                        <label className={styles.label} htmlFor="report-details">
                            Details {reason === 'OTHER' ? '' : '(optional)'}
                        </label>
                        <textarea
                            id="report-details"
                            className={`${styles.input} ${styles.textarea}`}
                            rows={5}
                            maxLength={1000}
                            value={details}
                            onChange={event => setDetails(event.target.value)}
                            placeholder="What happened?"
                        />
                        <span className={styles.counter}>{details.length} / 1000</span>

                        {reportError && <p className={styles.error} role="alert">{reportError}</p>}

                        <div className={styles.actions}>
                            <button
                                type="button"
                                className={styles.cancel}
                                onClick={() => setReporting(false)}
                                disabled={sending}
                            >
                                Cancel
                            </button>
                            <button type="submit" className={styles.submit} disabled={sending}>
                                {sending ? 'Sending...' : 'Send report'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
