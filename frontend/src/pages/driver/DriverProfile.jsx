import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { DriverLayout } from './driverParts';
import styles from './DriverUi.module.css';
import form from './DriverProfile.module.css';

const VEHICLES = [
    { value: 'BIKE', label: 'Bicycle' },
    { value: 'MOTORBIKE', label: 'Motorbike or scooter' },
    { value: 'CAR', label: 'Car' },
    { value: 'BAKKIE', label: 'Bakkie' },
    { value: 'VAN', label: 'Van' },
    { value: 'TRUCK', label: 'Truck' },
    { value: 'OTHER', label: 'Other' },
];

const ACCOUNT_TYPES = [
    { value: 'CHEQUE', label: 'Cheque or current' },
    { value: 'SAVINGS', label: 'Savings' },
    { value: 'BUSINESS', label: 'Business' },
];

const STATUS_TEXT = {
    NONE: ['none', 'Not sent yet', 'Fill in your details below. An administrator checks them before you can take jobs.'],
    PENDING: ['pending', 'Waiting for approval', 'An administrator is checking your details. You will get an email with the answer.'],
    APPROVED: ['approved', 'Approved', 'You can see and accept delivery jobs.'],
    REJECTED: ['rejected', 'Needs changes', 'Please fix your details and send them again.'],
    SUSPENDED: ['suspended', 'Suspended', 'You cannot take jobs right now. Contact support.'],
};

const EMPTY_PROFILE = { vehicleType: 'CAR', vehicleDescription: '', plateNumber: '', serviceArea: '', contactPhone: '' };
const EMPTY_PAYOUT = { bankName: '', accountHolder: '', accountType: 'SAVINGS', accountNumber: '', branchCode: '' };

export default function DriverProfile() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [profile, setProfile] = useState(EMPTY_PROFILE);
    const [payout, setPayout] = useState(EMPTY_PAYOUT);
    const [editPayout, setEditPayout] = useState(false);
    const [busy, setBusy] = useState('');
    const [profileMsg, setProfileMsg] = useState(null);
    const [payoutMsg, setPayoutMsg] = useState(null);

    const apply = (d) => {
        setData(d);
        setProfile({
            vehicleType: d.vehicleType || 'CAR',
            vehicleDescription: d.vehicleDescription || '',
            plateNumber: d.plateNumber || '',
            serviceArea: d.serviceArea || '',
            contactPhone: d.contactPhone || '',
        });
        setPayout({
            ...EMPTY_PAYOUT,
            bankName: d.bankName || '',
            accountHolder: d.accountHolder || '',
            accountType: d.accountType || 'SAVINGS',
            branchCode: d.branchCode || '',
        });
        setEditPayout(!d.payoutSaved);
    };

    useEffect(() => {
        let stopped = false;
        axiosInstance.get('/api/driver/profile')
            .then(res => { if (!stopped) apply(res.data); })
            .catch(() => { if (!stopped) setLoadError('Could not load your profile. Check your connection and refresh.'); })
            .finally(() => { if (!stopped) setLoading(false); });
        return () => { stopped = true; };
    }, []);

    const setP = (key) => (e) => setProfile(c => ({ ...c, [key]: e.target.value }));
    const setB = (key) => (e) => setPayout(c => ({ ...c, [key]: e.target.value }));

    const submitProfile = async (e) => {
        e.preventDefault();
        setBusy('profile');
        setProfileMsg(null);
        try {
            const res = await axiosInstance.put('/api/driver/profile', profile);
            apply(res.data);
            setProfileMsg({ ok: true, text: res.data.status === 'PENDING'
                ? 'Details sent. An administrator will check them and email you.'
                : 'Details saved.' });
        } catch (err) {
            setProfileMsg({ ok: false, text: err.response?.data?.message || 'Could not save your details.' });
        } finally {
            setBusy('');
        }
    };

    const submitPayout = async (e) => {
        e.preventDefault();
        setBusy('payout');
        setPayoutMsg(null);
        try {
            const res = await axiosInstance.put('/api/driver/payout-details', payout);
            apply(res.data);
            setPayout(p => ({ ...p, accountNumber: '' }));
            setPayoutMsg({ ok: true, text: 'Payout details saved.' });
        } catch (err) {
            setPayoutMsg({ ok: false, text: err.response?.data?.message || 'Could not save your payout details.' });
        } finally {
            setBusy('');
        }
    };

    const [tone, title, text] = STATUS_TEXT[data?.status] || STATUS_TEXT.NONE;
    const suspended = data?.status === 'SUSPENDED';
    const sendLabel = !data?.applied ? 'Send for approval' : data.status === 'REJECTED' ? 'Send again' : 'Save details';

    return (
        <DriverLayout loading={loading}>
            <div className={styles.pageHeader}>
                <div>
                    <h1 className={styles.pageTitle}>Driver profile</h1>
                    <p className={styles.pageSubtitle}>Your vehicle, where you deliver, and where your earnings are paid.</p>
                </div>
                <Link to="/driver/account" className={styles.ghostBtn} style={{ textDecoration: 'none' }}>
                    Change name or password
                </Link>
            </div>

            {loadError && <div className={styles.errorBar}><span>{loadError}</span></div>}

            {data && (
                <>
                    <div className={`${form.status} ${form[tone]}`}>
                        <span className={form.statusTitle}>{title}</span>
                        {text}
                        {data.reviewNote && data.status !== 'APPROVED' && <div>Note from the reviewer: {data.reviewNote}</div>}
                    </div>

                    <section className={styles.section}>
                        <div className={styles.sectionHead}><span className={styles.sectionTitle}>Your details</span></div>
                        <form onSubmit={submitProfile}>
                            <div className={form.grid}>
                                <div className={form.field}>
                                    <label className={form.label} htmlFor="vt">Vehicle type</label>
                                    <select id="vt" className={form.input} value={profile.vehicleType} onChange={setP('vehicleType')} disabled={suspended}>
                                        {VEHICLES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
                                    </select>
                                </div>
                                <div className={form.field}>
                                    <label className={form.label} htmlFor="vd">Vehicle description</label>
                                    <input id="vd" className={form.input} value={profile.vehicleDescription} onChange={setP('vehicleDescription')}
                                           placeholder="White Toyota Hilux" maxLength={80} disabled={suspended} required />
                                </div>
                                <div className={form.field}>
                                    <label className={form.label} htmlFor="pl">Number plate (optional)</label>
                                    <input id="pl" className={form.input} value={profile.plateNumber} onChange={setP('plateNumber')}
                                           placeholder="CA 123-456" maxLength={12} disabled={suspended} />
                                </div>
                                <div className={form.field}>
                                    <label className={form.label} htmlFor="ph">Phone number</label>
                                    <input id="ph" className={form.input} value={profile.contactPhone} onChange={setP('contactPhone')}
                                           placeholder="082 123 4567" inputMode="tel" disabled={suspended} required />
                                    <p className={form.hint}>Sellers and buyers may need to reach you during a delivery.</p>
                                </div>
                                <div className={`${form.field} ${form.wide}`}>
                                    <label className={form.label} htmlFor="sa">Area where you deliver</label>
                                    <input id="sa" className={form.input} value={profile.serviceArea} onChange={setP('serviceArea')}
                                           placeholder="Cape Town southern suburbs" maxLength={100} disabled={suspended} required />
                                </div>
                            </div>
                            <div className={form.actions}>
                                <button type="submit" className={form.primary} disabled={busy === 'profile' || suspended}>
                                    {busy === 'profile' ? 'Saving...' : sendLabel}
                                </button>
                                {profileMsg && <span className={profileMsg.ok ? form.msgOk : form.msgErr}>{profileMsg.text}</span>}
                            </div>
                        </form>
                    </section>

                    {data.applied && (
                        <section className={styles.section}>
                            <div className={styles.sectionHead}><span className={styles.sectionTitle}>Payout details</span></div>
                            {!editPayout && data.payoutSaved ? (
                                <>
                                    <p className={form.summary}>
                                        {data.bankName}, {data.accountType.toLowerCase()} account<br />
                                        Holder: {data.accountHolder}<br />
                                        Account: {data.accountNumberMasked}, branch code {data.branchCode}
                                    </p>
                                    <div className={form.actions}>
                                        <button type="button" className={styles.ghostBtn} onClick={() => { setEditPayout(true); setPayoutMsg(null); }}>
                                            Change
                                        </button>
                                        {payoutMsg && <span className={payoutMsg.ok ? form.msgOk : form.msgErr}>{payoutMsg.text}</span>}
                                    </div>
                                </>
                            ) : (
                                <form onSubmit={submitPayout}>
                                    <div className={form.grid}>
                                        <div className={form.field}>
                                            <label className={form.label} htmlFor="bn">Bank</label>
                                            <input id="bn" className={form.input} value={payout.bankName} onChange={setB('bankName')} maxLength={80} required />
                                        </div>
                                        <div className={form.field}>
                                            <label className={form.label} htmlFor="ah">Account holder</label>
                                            <input id="ah" className={form.input} value={payout.accountHolder} onChange={setB('accountHolder')} maxLength={120} required />
                                        </div>
                                        <div className={form.field}>
                                            <label className={form.label} htmlFor="at">Account type</label>
                                            <select id="at" className={form.input} value={payout.accountType} onChange={setB('accountType')}>
                                                {ACCOUNT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                                            </select>
                                        </div>
                                        <div className={form.field}>
                                            <label className={form.label} htmlFor="an">Account number</label>
                                            <input id="an" className={form.input} value={payout.accountNumber} onChange={setB('accountNumber')}
                                                   inputMode="numeric" autoComplete="off" required />
                                        </div>
                                        <div className={form.field}>
                                            <label className={form.label} htmlFor="bc">Branch code</label>
                                            <input id="bc" className={form.input} value={payout.branchCode} onChange={setB('branchCode')}
                                                   inputMode="numeric" placeholder="6 digits" required />
                                        </div>
                                    </div>
                                    <div className={form.actions}>
                                        <button type="submit" className={form.primary} disabled={busy === 'payout'}>
                                            {busy === 'payout' ? 'Saving...' : 'Save payout details'}
                                        </button>
                                        {data.payoutSaved && (
                                            <button type="button" className={styles.ghostBtn} onClick={() => setEditPayout(false)}>Cancel</button>
                                        )}
                                        {payoutMsg && <span className={payoutMsg.ok ? form.msgOk : form.msgErr}>{payoutMsg.text}</span>}
                                    </div>
                                </form>
                            )}
                        </section>
                    )}
                </>
            )}
        </DriverLayout>
    );
}
