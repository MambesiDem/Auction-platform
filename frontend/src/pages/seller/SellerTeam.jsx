import { useCallback, useEffect, useState } from 'react';
import axiosInstance from '../../api/axiosInstance';
import SellerShell from '../../components/SellerShell';
import styles from './SellerTeam.module.css';

// What each role can do, in plain words. The server enforces all of this.
const ROLES = [
    {
        value: 'ADMINISTRATOR',
        label: 'Administrator',
        about: 'Everything except the team, payout details and verification: products, auctions, stock, sales, orders, earnings and the store profile.',
    },
    {
        value: 'STORE_MANAGER',
        label: 'Store manager',
        about: 'Products, auctions, branches, stock, receiving stock, sales and orders. Cannot see earnings or edit the store profile.',
    },
    {
        value: 'SALES',
        label: 'Sales',
        about: 'Records sales in the store, books pickups and handles orders. Cannot change products or see earnings.',
    },
    {
        value: 'VIEWER',
        label: 'Viewer',
        about: 'Can look at products, stock and orders. Cannot change anything.',
    },
];

const roleLabel = (value) => (value === 'OWNER'
    ? 'Owner'
    : (ROLES.find(r => r.value === value) || { label: value }).label);

const since = (value) => (value
    ? new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
    : '');

// The owner chooses who works for the store and what each person may do.
export default function SellerTeam() {
    const [store, setStore] = useState(null);
    const [team, setTeam] = useState([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState(null);
    const [email, setEmail] = useState('');
    const [role, setRole] = useState('SALES');
    const [busy, setBusy] = useState(false);

    const fail = (err, fallback) => setMessage({
        type: 'error',
        text: err.response?.data?.message || fallback,
    });

    const load = useCallback(async () => {
        try {
            const mine = await axiosInstance.get('/api/seller-profiles/mine');
            const current = mine.data.find(p => p.memberRole === 'OWNER') || mine.data[0];
            setStore(current || null);
            if (current && current.memberRole === 'OWNER') {
                const res = await axiosInstance.get(`/api/seller-profiles/${current.id}/team`);
                setTeam(res.data);
            }
        } catch (err) {
            fail(err, 'Could not load your team. Please try again.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const run = async (request, success, fallback) => {
        setBusy(true);
        setMessage(null);
        try {
            const res = await request();
            setTeam(res.data);
            setMessage({ type: 'ok', text: success });
            return true;
        } catch (err) {
            fail(err, fallback);
            return false;
        } finally {
            setBusy(false);
        }
    };

    const add = async (e) => {
        e.preventDefault();
        const done = await run(
            () => axiosInstance.post(`/api/seller-profiles/${store.id}/team`, { email: email.trim(), role }),
            'Added. They have been emailed.',
            'Could not add that person.'
        );
        if (done) setEmail('');
    };

    const change = (member, value) => run(
        () => axiosInstance.put(`/api/seller-profiles/${store.id}/team/${member.memberId}`, { role: value }),
        `${member.name} is now ${roleLabel(value).toLowerCase()}.`,
        'Could not change that role.'
    );

    const remove = (member) => {
        if (!window.confirm(`Remove ${member.name} from ${store.displayName}? They will lose access straight away.`)) return;
        run(
            () => axiosInstance.delete(`/api/seller-profiles/${store.id}/team/${member.memberId}`),
            `${member.name} was removed.`,
            'Could not remove that person.'
        );
    };

    if (loading) {
        return (
            <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
                <div className={styles.content}>
                    <h1 className={styles.title}>Team</h1>
                    <p className={styles.muted}>Loading…</p>
                </div>
            </SellerShell>
        );
    }

    if (!store || store.memberRole !== 'OWNER') {
        return (
            <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
                <div className={styles.content}>
                    <h1 className={styles.title}>Team</h1>
                    {message && <div className={styles.error}>{message.text}</div>}
                    <div className={styles.panel}>
                        <p className={styles.muted}>
                            Only the owner of a store can manage its team.
                            {store ? ` You are working in ${store.displayName} as ${roleLabel(store.memberRole).toLowerCase()}.` : ''}
                        </p>
                    </div>
                </div>
            </SellerShell>
        );
    }

    return (
        <SellerShell layoutClass={styles.layout} mainClass={styles.main}>
            <div className={styles.content}>
                <div className={styles.header}>
                    <h1 className={styles.title}>Team</h1>
                    <p className={styles.subtitle}>
                        The people who work for {store.displayName}, and what each of them can do.
                    </p>
                </div>

                {message && (
                    <div className={message.type === 'ok' ? styles.ok : styles.error}>{message.text}</div>
                )}

                <div className={styles.panel}>
                    <h2 className={styles.panelTitle}>Add someone</h2>
                    <p className={styles.muted}>
                        They need a ConnSB seller account first. We email them, and the next time they sign in
                        they work inside this store with the access their role gives them. They do not keep a
                        store of their own, so people who already run a store with products cannot be added.
                    </p>
                    <form className={styles.form} onSubmit={add}>
                        <input
                            className={styles.input}
                            type="email"
                            placeholder="their@email.com"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            aria-label="Email address"
                            required
                        />
                        <select
                            className={styles.select}
                            value={role}
                            onChange={e => setRole(e.target.value)}
                            aria-label="Role"
                        >
                            {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                        <button className={styles.primary} type="submit" disabled={busy || !email.trim()}>
                            {busy ? 'Working…' : 'Add'}
                        </button>
                    </form>
                    <p className={styles.hint}>{ROLES.find(r => r.value === role).about}</p>
                </div>

                <div className={styles.panel}>
                    <h2 className={styles.panelTitle}>People ({team.length})</h2>
                    <div className={styles.list}>
                        {team.map(member => (
                            <div className={styles.row} key={member.memberId}>
                                <div className={styles.rowMain}>
                                    <span className={styles.name}>
                                        {member.name}{member.you ? ' (you)' : ''}
                                    </span>
                                    <span className={styles.muted}>{member.email} · since {since(member.since)}</span>
                                </div>
                                {member.owner ? (
                                    <span className={styles.ownerBadge}>Owner</span>
                                ) : (
                                    <>
                                        <select
                                            className={styles.select}
                                            value={member.role}
                                            disabled={busy}
                                            onChange={e => change(member, e.target.value)}
                                            aria-label={`Role for ${member.name}`}
                                        >
                                            {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                                        </select>
                                        <button
                                            className={styles.danger}
                                            type="button"
                                            disabled={busy}
                                            onClick={() => remove(member)}
                                        >
                                            Remove
                                        </button>
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                <div className={styles.panel}>
                    <h2 className={styles.panelTitle}>What each role can do</h2>
                    <div className={styles.roles}>
                        {ROLES.map(r => (
                            <div key={r.value} className={styles.roleItem}>
                                <strong>{r.label}</strong>
                                <span className={styles.muted}>{r.about}</span>
                            </div>
                        ))}
                    </div>
                    <p className={styles.hint}>
                        Only you, the owner, can manage the team, save payout details and ask for verification.
                    </p>
                </div>
            </div>
        </SellerShell>
    );
}
