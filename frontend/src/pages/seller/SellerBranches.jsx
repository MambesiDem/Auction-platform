import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import AddressFields, {
    EMPTY_ADDRESS,
    addressToForm,
    addressPayload,
    validateAddress,
    formatAddress,
} from '../../components/AddressFields';
import form from '../../components/AddressUi.module.css';
import styles from './SellerBranches.module.css';

import Icon from '../../components/Icon';
const MANAGE_ROLES = ['OWNER', 'ADMINISTRATOR', 'STORE_MANAGER'];
const PHONE = /^\+?[0-9 ]{9,15}$/;

const EMPTY_FORM = {
    name: '',
    phone: '',
    openingHours: '',
    collectionAvailable: true,
    address: EMPTY_ADDRESS,
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/* ---------- One business's branches ---------- */

function BranchesFor({ profile }) {
    const [branches, setBranches] = useState([]);
    const [stock, setStock] = useState({});
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState(null);
    const [editingId, setEditingId] = useState(null); // 'new', a branch id, or null
    const [values, setValues] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState('');
    const [busy, setBusy] = useState(false);

    const canManage = MANAGE_ROLES.includes(profile.memberRole);
    const base = `/api/seller-profiles/${profile.id}/locations`;

    const load = useCallback(async () => {
        try {
            const [branchResponse, stockResponse] = await Promise.all([
                axiosInstance.get(base),
                axiosInstance.get(`${base}/stock-summary`),
            ]);
            setBranches(branchResponse.data);
            setStock(stockResponse.data || {});
        } catch (err) {
            setNotice({
                type: 'error',
                text: err.response?.data?.message || 'Could not load your branches.',
            });
        } finally {
            setLoading(false);
        }
    }, [base]);

    useEffect(() => {
        load();
    }, [load]);

    const openNew = () => {
        setValues(EMPTY_FORM);
        setFormError('');
        setNotice(null);
        setEditingId('new');
    };

    const openEdit = (branch) => {
        setValues({
            name: branch.name,
            phone: branch.phone || '',
            openingHours: branch.openingHours || '',
            collectionAvailable: branch.collectionAvailable,
            address: addressToForm(branch.address),
        });
        setFormError('');
        setNotice(null);
        setEditingId(branch.id);
    };

    const closeForm = () => {
        setEditingId(null);
        setFormError('');
    };

    const handleSave = async (event) => {
        event.preventDefault();
        if (busy) return;

        if (values.name.trim().length < 2) {
            setFormError('Give this branch a name, for example "Sandton shop".');
            return;
        }
        if (values.phone.trim() && !PHONE.test(values.phone.trim())) {
            setFormError('Enter a valid phone number.');
            return;
        }
        const problem = validateAddress(values.address);
        if (problem) {
            setFormError(problem);
            return;
        }

        const payload = {
            name: values.name.trim(),
            phone: values.phone.trim() || null,
            openingHours: values.openingHours.trim() || null,
            collectionAvailable: values.collectionAvailable,
            address: addressPayload(values.address),
        };

        const isNew = editingId === 'new';
        const isFirst = isNew && branches.length === 0;

        setBusy(true);
        setFormError('');

        try {
            if (isNew) {
                await axiosInstance.post(base, payload);
            } else {
                await axiosInstance.put(`${base}/${editingId}`, payload);
            }

            setEditingId(null);
            setNotice({
                type: 'success',
                text: isFirst
                    ? 'Main branch added. Stock you already had now sits in this branch.'
                    : isNew ? 'Branch added.' : 'Branch updated.',
            });
            await load();
        } catch (err) {
            setFormError(
                err.response?.data?.message || 'Could not save this branch. Please try again.'
            );
        } finally {
            setBusy(false);
        }
    };

    const handleMakeMain = async (branch) => {
        if (busy) return;

        setBusy(true);
        setNotice(null);

        try {
            await axiosInstance.put(`${base}/${branch.id}/default`);
            setNotice({
                type: 'success',
                text: `"${branch.name}" is now your main branch. Orders are collected from here.`,
            });
            await load();
        } catch (err) {
            setNotice({
                type: 'error',
                text: err.response?.data?.message || 'Could not change the main branch.',
            });
        } finally {
            setBusy(false);
        }
    };

    const handleArchive = async (branch) => {
        if (busy) return;

        const held = stock[branch.id];
        const others = branches.filter(item => item.id !== branch.id);

        let warning = `Archive "${branch.name}"?`;
        if (held && held.units > 0) {
            warning += others.length > 0
                ? `\n\nIts ${plural(held.units, 'unit')} will move to ${branch.isDefault ? 'your new main branch' : 'your main branch'}.`
                : `\n\nIts ${plural(held.units, 'unit')} will stay in your products but will not be in any branch until you add one.`;
        }
        if (branch.isDefault && others.length > 0) {
            warning += '\n\nAnother branch becomes your main branch automatically.';
        }
        if (!window.confirm(warning)) return;

        setBusy(true);
        setNotice(null);

        try {
            await axiosInstance.delete(`${base}/${branch.id}`);
            setNotice({ type: 'success', text: 'Branch archived.' });
            await load();
        } catch (err) {
            setNotice({
                type: 'error',
                text: err.response?.data?.message || 'Could not archive this branch.',
            });
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className={styles.section}>
            <div className={styles.sectionHead}>
                <div>
                    <h2 className={styles.sectionTitle}>{profile.displayName}</h2>
                    <p className={styles.sectionSub}>
                        {loading
                            ? 'Loading...'
                            : `${branches.length} active ${branches.length === 1 ? 'branch' : 'branches'}`}
                        {profile.verificationLevel > 0
                            ? ` · Verified level ${profile.verificationLevel}`
                            : ' · Not verified yet'}
                    </p>
                </div>

                {canManage && editingId === null && (
                    <button type="button" className={styles.addBtn} onClick={openNew}>
                        + Add branch
                    </button>
                )}
            </div>

            {notice && (
                <div
                    className={`${form.notice} ${
                        notice.type === 'error' ? form.noticeError : form.noticeSuccess
                    }`}
                    role="status"
                >
                    <span>{notice.text}</span>
                    <button
                        type="button"
                        className={form.noticeClose}
                        aria-label="Dismiss message"
                        onClick={() => setNotice(null)}
                    >
                        <Icon name="close" size={14} />
                    </button>
                </div>
            )}

            {loading ? (
                <p className={styles.muted}>Loading your branches...</p>
            ) : branches.length === 0 && editingId !== 'new' ? (
                <div className={styles.empty}>
                    <div className={styles.emptyIcon}><Icon name="store" size={30} /></div>
                    <p className={styles.emptyTitle}>No branches yet</p>
                    <p className={styles.muted}>
                        {canManage
                            ? 'Add your first branch. It becomes your main branch, where orders are collected, and any stock you already have moves into it.'
                            : 'The owner or a manager can add your first branch.'}
                    </p>
                </div>
            ) : (
                <div className={styles.list}>
                    {branches.map(branch => {
                        const held = stock[branch.id];

                        return (
                            <div key={branch.id} className={styles.card}>
                                <div className={styles.cardTop}>
                                    <span className={styles.cardName}>{branch.name}</span>
                                    {branch.isDefault && (
                                        <span className={`${form.chip} ${form.chipNavy}`}>Main branch</span>
                                    )}
                                    {branch.collectionAvailable && (
                                        <span className={`${form.chip} ${form.chipGreen}`}>Collection</span>
                                    )}
                                </div>

                                <p className={form.itemText}>{formatAddress(branch.address)}</p>

                                {(branch.phone || branch.openingHours) && (
                                    <p className={form.itemMeta}>
                                        {branch.phone && <>Phone: {branch.phone}</>}
                                        {branch.phone && branch.openingHours && ' · '}
                                        {branch.openingHours && <>Hours: {branch.openingHours}</>}
                                    </p>
                                )}

                                <div className={styles.stockRow}>
                                    <div>
                                        <span className={styles.stockValue}>{held ? held.products : 0}</span>
                                        <span className={styles.stockLabel}>products here</span>
                                    </div>
                                    <div>
                                        <span className={styles.stockValue}>{held ? held.units : 0}</span>
                                        <span className={styles.stockLabel}>units in stock</span>
                                    </div>
                                </div>

                                {canManage && (
                                    <div className={form.itemActions}>
                                        <button type="button" className={form.smallBtn}
                                                onClick={() => openEdit(branch)} disabled={busy}>
                                            Edit
                                        </button>
                                        {!branch.isDefault && (
                                            <button type="button" className={form.smallBtn}
                                                    onClick={() => handleMakeMain(branch)} disabled={busy}>
                                                Make main
                                            </button>
                                        )}
                                        <button type="button"
                                                className={`${form.smallBtn} ${form.dangerBtn}`}
                                                onClick={() => handleArchive(branch)} disabled={busy}>
                                            Archive
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {editingId !== null && (
                <form className={form.form} onSubmit={handleSave} noValidate>
                    <h4 className={form.formTitle}>
                        {editingId === 'new'
                            ? (branches.length === 0 ? 'Add your main branch' : 'Add a branch')
                            : 'Edit branch'}
                    </h4>

                    {formError && (
                        <div className={form.formError} role="alert">{formError}</div>
                    )}

                    <div className={form.fieldGrid}>
                        <div className={form.field}>
                            <label className={form.label} htmlFor={`branch-name-${profile.id}`}>
                                Branch name
                            </label>
                            <input
                                id={`branch-name-${profile.id}`}
                                className={form.input}
                                value={values.name}
                                onChange={event => setValues({ ...values, name: event.target.value })}
                                maxLength={120}
                                placeholder="Main shop"
                                disabled={busy}
                                autoFocus
                            />
                        </div>

                        <div className={form.field}>
                            <label className={form.label} htmlFor={`branch-phone-${profile.id}`}>
                                Phone (optional)
                            </label>
                            <input
                                id={`branch-phone-${profile.id}`}
                                className={form.input}
                                value={values.phone}
                                onChange={event => setValues({ ...values, phone: event.target.value })}
                                inputMode="tel"
                                maxLength={20}
                                disabled={busy}
                            />
                        </div>

                        <div className={`${form.field} ${form.fieldFull}`}>
                            <label className={form.label} htmlFor={`branch-hours-${profile.id}`}>
                                Opening hours (optional)
                            </label>
                            <input
                                id={`branch-hours-${profile.id}`}
                                className={form.input}
                                value={values.openingHours}
                                onChange={event => setValues({ ...values, openingHours: event.target.value })}
                                maxLength={300}
                                placeholder="Mon-Sat 8:00-17:00"
                                disabled={busy}
                            />
                        </div>
                    </div>

                    <AddressFields
                        idPrefix={`branch-${profile.id}`}
                        values={values.address}
                        onChange={address => setValues({ ...values, address })}
                        disabled={busy}
                        showPin
                        instructionsLabel="Pickup notes for drivers (optional)"
                    />

                    <label className={form.check}>
                        <input
                            type="checkbox"
                            checked={values.collectionAvailable}
                            onChange={event => setValues({ ...values, collectionAvailable: event.target.checked })}
                            disabled={busy}
                        />
                        Orders can be collected from this branch
                    </label>

                    <div className={form.formActions}>
                        <button type="button" className={form.ghostBtn}
                                onClick={closeForm} disabled={busy}>
                            Cancel
                        </button>
                        <button type="submit" className={form.primaryBtn} disabled={busy}>
                            {busy ? 'Saving...' : 'Save branch'}
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}

/* ---------- Page ---------- */

export default function SellerBranches() {
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();

        axiosInstance
            .get('/api/seller-profiles/mine', { signal: controller.signal })
            .then(response => setProfiles(response.data))
            .catch(err => {
                if (err.code === 'ERR_CANCELED') return;
                setError('Could not load your seller profile. Please try again.');
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, []);

    const businesses = profiles.filter(profile => profile.sellerType !== 'INDIVIDUAL');

    return (
        <div className={styles.layout}>
            <Sidebar role="SELLER" />

            <div className={styles.main}>
                <TopBar />

                <div className={styles.content}>
                    <div className={styles.pageHeader}>
                        <h1 className={styles.pageTitle}>Branches</h1>
                        <p className={styles.pageSubtitle}>
                            Where your stock is kept. Your main branch is where drivers
                            collect orders from.
                        </p>
                    </div>

                    {error && <div className={styles.alertError} role="alert">{error}</div>}

                    {loading ? (
                        <p className={styles.muted}>Loading...</p>
                    ) : businesses.length === 0 ? (
                        <div className={styles.empty}>
                            <div className={styles.emptyIcon}><Icon name="store" size={30} /></div>
                            <p className={styles.emptyTitle}>Branches are for businesses</p>
                            <p className={styles.muted}>
                                You sell as an individual, so you have one pickup location, which you
                                manage on your profile. To keep stock in several branches, change how
                                you sell to a business.
                            </p>
                            <Link to="/seller/profile" className={styles.linkBtn}>Go to profile</Link>
                        </div>
                    ) : (
                        businesses.map(profile => (
                            <BranchesFor key={profile.id} profile={profile} />
                        ))
                    )}

                    <div style={{ height: '72px' }} />
                </div>
            </div>

            <BottomNav role="SELLER" />
        </div>
    );
}