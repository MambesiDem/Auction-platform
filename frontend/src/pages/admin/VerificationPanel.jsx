import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';

// Seller verification requests waiting for an administrator.
export default function VerificationPanel() {
    const [rows, setRows] = useState([]);
    const [notes, setNotes] = useState({});
    const [busyId, setBusyId] = useState(null);
    const [error, setError] = useState('');

    const load = useCallback(() => {
        axiosInstance.get('/api/admin/verification-requests')
            .then(res => setRows(res.data))
            .catch(() => setError('Could not load verification requests.'));
    }, []);

    useEffect(() => { load(); }, [load]);

    const decide = async (id, approve) => {
        setBusyId(id);
        setError('');
        try {
            await axiosInstance.put(`/api/admin/verification-requests/${id}`, { approve, note: notes[id] || '' });
            load();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the decision.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <section style={{ marginTop: 32 }}>
            <h2>Seller verification requests</h2>
            <p style={{ fontSize: 13, opacity: 0.7 }}>
                Phone or email the seller, check their ID or registration documents, then approve or decline.
            </p>
            {error && <p>{error}</p>}
            {rows.length === 0 && <p>No requests waiting.</p>}
            {rows.map(r => (
                <div key={r.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 12, margin: '10px 0' }}>
                    <div><strong>{r.storeName}</strong> · {r.kind === 'IDENTITY' ? 'Identity' : 'Business'}</div>
                    <div>Name: {r.legalName}{r.registrationNumber ? ` · Reg: ${r.registrationNumber}` : ''}</div>
                    <div>Phone: {r.contactPhone} · Owner: {r.ownerEmail}</div>
                    <input
                        placeholder="Note (required if declining)"
                        value={notes[r.id] || ''}
                        onChange={e => setNotes(current => ({ ...current, [r.id]: e.target.value }))}
                        style={{ padding: 6, margin: '8px 0', width: '100%', maxWidth: 420 }}
                    />
                    <div>
                        <button disabled={busyId === r.id} onClick={() => decide(r.id, true)}>Approve</button>{' '}
                        <button disabled={busyId === r.id} onClick={() => decide(r.id, false)}>Decline</button>
                    </div>
                </div>
            ))}
        </section>
    );
}
