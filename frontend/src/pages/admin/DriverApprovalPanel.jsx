import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import styles from './AdminDashboard.module.css';

const FILTERS = [
    { value: 'PENDING', label: 'Waiting' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'SUSPENDED', label: 'Suspended' },
    { value: 'ALL', label: 'All' },
];

// Review driver applications. A driver can take jobs only after approval here.
export default function DriverApprovalPanel() {
    const [filter, setFilter] = useState('PENDING');
    const [rows, setRows] = useState([]);
    const [error, setError] = useState('');
    const [notes, setNotes] = useState({});
    const [busyId, setBusyId] = useState(null);

    const load = useCallback(() => {
        axiosInstance.get('/api/admin/drivers', { params: { status: filter } })
            .then(res => { setRows(res.data); setError(''); })
            .catch(() => setError('Could not load drivers.'));
    }, [filter]);

    useEffect(() => { load(); }, [load]);

    const decide = async (row, decision) => {
        setBusyId(row.id);
        setError('');
        try {
            await axiosInstance.put(`/api/admin/drivers/${row.id}/decision`, { decision, note: notes[row.id] || '' });
            setNotes(n => ({ ...n, [row.id]: '' }));
            load();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the decision.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <section style={{ marginTop: 32 }}>
            <h2>Drivers</h2>
            <p style={{ fontSize: 13, opacity: 0.7 }}>
                Check the details, then approve. Drivers who are not approved cannot see or take jobs.
                A reason is required to reject or suspend.
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
                {FILTERS.map(f => (
                    <button key={f.value} type="button" onClick={() => setFilter(f.value)}
                            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #d1d5db', cursor: 'pointer',
                                     background: filter === f.value ? '#111827' : '#fff', color: filter === f.value ? '#fff' : '#111827' }}>
                        {f.label}
                    </button>
                ))}
            </div>
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!error && rows.length === 0 && <p>No drivers in this list.</p>}
            <div className={styles.tableWrap} style={{ overflowX: 'auto' }}>
                {rows.length > 0 && (
                    <table className={styles.table}>
                        <thead>
                            <tr><th>Driver</th><th>Vehicle</th><th>Area</th><th>Phone</th><th>Bank</th><th>Status</th><th>Decision</th></tr>
                        </thead>
                        <tbody>
                            {rows.map(r => (
                                <tr key={r.id}>
                                    <td>{r.name}<br /><small>{r.email}</small></td>
                                    <td>{r.vehicleType ? `${r.vehicleType.toLowerCase()}, ${r.vehicleDescription}` : '-'}
                                        {r.plateNumber && <><br /><small>{r.plateNumber}</small></>}</td>
                                    <td>{r.serviceArea || '-'}</td>
                                    <td>{r.contactPhone || '-'}</td>
                                    <td>{r.payoutSaved
                                        ? <>{r.bankName}<br /><small>{r.accountHolder}, {r.accountType.toLowerCase()}<br />{r.accountNumber}, {r.branchCode}</small></>
                                        : '-'}</td>
                                    <td>{r.status.toLowerCase()}{r.reviewNote && <><br /><small>{r.reviewNote}</small></>}</td>
                                    <td style={{ minWidth: 200 }}>
                                        <input placeholder="Reason (needed to reject or suspend)" value={notes[r.id] || ''}
                                               onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))}
                                               style={{ width: '100%', padding: 6, marginBottom: 6, boxSizing: 'border-box' }} />
                                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                            {r.status !== 'APPROVED' && (
                                                <button type="button" disabled={busyId === r.id} onClick={() => decide(r, 'APPROVE')}>Approve</button>
                                            )}
                                            {r.status === 'PENDING' && (
                                                <button type="button" disabled={busyId === r.id} onClick={() => decide(r, 'REJECT')}>Reject</button>
                                            )}
                                            {r.status === 'APPROVED' && (
                                                <button type="button" disabled={busyId === r.id} onClick={() => decide(r, 'SUSPEND')}>Suspend</button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}
