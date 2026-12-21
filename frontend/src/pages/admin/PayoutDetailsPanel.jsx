import { useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import styles from './AdminDashboard.module.css';

// Bank details that sellers have saved, for administrators making a payout.
export default function PayoutDetailsPanel() {
    const [rows, setRows] = useState([]);
    const [query, setQuery] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        axiosInstance.get('/api/admin/payout-details')
            .then(res => setRows(res.data))
            .catch(() => setError('Could not load payout details.'));
    }, []);

    const q = query.trim().toLowerCase();
    const shown = q
        ? rows.filter(r => `${r.storeName} ${r.ownerEmail}`.toLowerCase().includes(q))
        : rows;

    return (
        <section style={{ marginTop: 32 }}>
            <h2>Seller payout details</h2>
            <p style={{ fontSize: 13, opacity: 0.7 }}>
                Use these when you make a payout, then record the bank reference on the payment.
            </p>
            <input
                placeholder="Search by store or owner email"
                value={query}
                onChange={e => setQuery(e.target.value)}
                style={{ padding: 8, margin: '8px 0', width: '100%', maxWidth: 360 }}
            />
            {error && <p>{error}</p>}
            {!error && shown.length === 0 && <p>No payout details saved yet.</p>}
            <div className={styles.tableWrap} style={{ overflowX: 'auto' }}>
                {shown.length > 0 && (
                    <table className={styles.table}>
                        <thead>
                            <tr><th>Store</th><th>Owner</th><th>Bank</th><th>Holder</th><th>Type</th><th>Account</th><th>Branch</th></tr>
                        </thead>
                        <tbody>
                            {shown.map(r => (
                                <tr key={r.sellerProfileId}>
                                    <td>{r.storeName}</td>
                                    <td>{r.ownerEmail}</td>
                                    <td>{r.bankName}</td>
                                    <td>{r.accountHolder}</td>
                                    <td>{r.accountType.toLowerCase()}</td>
                                    <td>{r.accountNumber}</td>
                                    <td>{r.branchCode}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}
