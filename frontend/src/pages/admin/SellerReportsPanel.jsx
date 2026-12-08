import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import styles from './AdminDashboard.module.css';

const REASON_LABELS = {
    SCAM: 'Scam or fraud',
    FAKE_OR_COUNTERFEIT: 'Fake or counterfeit',
    NOT_AS_DESCRIBED: 'Not as described',
    ABUSIVE: 'Abusive behaviour',
    OTHER: 'Other',
};

const STATUS_LABELS = {
    OPEN: 'Open',
    DISMISSED: 'Dismissed',
    ACTION_TAKEN: 'Action taken',
};

// Reports that buyers send about a store. An administrator reads each one and closes it.
export default function SellerReportsPanel() {
    const [filter, setFilter] = useState('OPEN');
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notes, setNotes] = useState({});
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await axiosInstance.get('/api/admin/seller-reports', {
                params: filter ? { status: filter } : {},
            });
            setReports(res.data);
            setError('');
        } catch (err) {
            setError(err.response?.data?.message || 'Could not load seller reports.');
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const resolve = async (id, status) => {
        setBusyId(id);
        setError('');
        try {
            await axiosInstance.put(`/api/admin/seller-reports/${id}`, {
                status,
                note: (notes[id] || '').trim(),
            });
            await load();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not update that report.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className={styles.section}>
            <div className={styles.sectionHeader}>
                <span className={styles.sectionTitle}>Seller reports</span>
                <select
                    value={filter}
                    onChange={event => setFilter(event.target.value)}
                    aria-label="Filter seller reports"
                >
                    <option value="OPEN">Open</option>
                    <option value="DISMISSED">Dismissed</option>
                    <option value="ACTION_TAKEN">Action taken</option>
                    <option value="">All</option>
                </select>
            </div>

            {error && <p className={styles.empty} role="alert">{error}</p>}

            {loading ? (
                <p className={styles.empty}>Loading reports...</p>
            ) : reports.length === 0 ? (
                <p className={styles.empty}>No reports to show.</p>
            ) : (
                <div className={styles.tableWrap}>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th>Store</th>
                                <th>Reason</th>
                                <th>Details</th>
                                <th>Reported by</th>
                                <th>Status</th>
                                <th>Review</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reports.map(report => (
                                <tr key={report.id}>
                                    <td>
                                        <a href={`/seller/${report.sellerSlug}`} target="_blank" rel="noreferrer">
                                            {report.sellerName}
                                        </a>
                                        {report.openReportsAboutSeller > 1 && (
                                            <div>{report.openReportsAboutSeller} open reports</div>
                                        )}
                                    </td>
                                    <td>{REASON_LABELS[report.reason] || report.reason}</td>
                                    <td style={{ maxWidth: 280, overflowWrap: 'anywhere' }}>
                                        {report.details || 'No details given'}
                                    </td>
                                    <td>
                                        {report.reporterEmail}
                                        <div>{new Date(report.createdAt).toLocaleDateString('en-ZA')}</div>
                                    </td>
                                    <td>
                                        {STATUS_LABELS[report.status] || report.status}
                                        {report.resolvedBy && <div>by {report.resolvedBy}</div>}
                                        {report.adminNote && <div>{report.adminNote}</div>}
                                    </td>
                                    <td>
                                        {report.status === 'OPEN' ? (
                                            <>
                                                <input
                                                    type="text"
                                                    placeholder="Note (optional)"
                                                    maxLength={1000}
                                                    value={notes[report.id] || ''}
                                                    onChange={event =>
                                                        setNotes(current => ({ ...current, [report.id]: event.target.value }))
                                                    }
                                                    aria-label="Note for this report"
                                                />
                                                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                                                    <button
                                                        type="button"
                                                        disabled={busyId === report.id}
                                                        onClick={() => resolve(report.id, 'DISMISSED')}
                                                    >
                                                        Dismiss
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyId === report.id}
                                                        onClick={() => resolve(report.id, 'ACTION_TAKEN')}
                                                    >
                                                        Action taken
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            'Closed'
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
