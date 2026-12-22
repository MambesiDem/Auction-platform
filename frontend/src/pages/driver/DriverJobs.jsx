import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useDriverData from './useDriverData';
import useMyPosition from './useMyPosition';
import ApprovalBanner from './ApprovalBanner';
import { DriverLayout, Notice, JobCard, jobTitle, rand } from './driverParts';
import { stopPin } from './stopPin';
import { distanceKm, formatKm } from '../../utils/geo';
import styles from './DriverUi.module.css';
import card from './DeliveryCard.module.css';

const StopMap = lazy(() => import('./StopMap'));

const SORTS = [
    { value: 'newest', label: 'Newest' },
    { value: 'nearest', label: 'Nearest pickup' },
    { value: 'earnings', label: 'Highest earnings' },
];

const hasPickupPin = (job) => job.pickupApproxLat != null && job.pickupApproxLng != null;

export default function DriverJobs() {
    const navigate = useNavigate();
    const { jobs, loading, error, refresh, accept, acceptingId } = useDriverData();
    const { pos, state, ask } = useMyPosition();
    const [notice, setNotice] = useState(null);
    const [sort, setSort] = useState('newest');
    const [view, setView] = useState('list');
    const [selectedId, setSelectedId] = useState(null);

    const rows = useMemo(() => {
        const withDistance = jobs.map(job => ({
            job,
            km: pos && hasPickupPin(job)
                ? distanceKm(pos[0], pos[1], job.pickupApproxLat, job.pickupApproxLng)
                : null,
        }));
        const copy = [...withDistance];
        if (sort === 'nearest' && pos) copy.sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9));
        else if (sort === 'earnings') copy.sort((a, b) => Number(b.job.payout ?? 0) - Number(a.job.payout ?? 0));
        else copy.sort((a, b) => new Date(b.job.createdAt) - new Date(a.job.createdAt));
        return copy;
    }, [jobs, pos, sort]);

    const handleAccept = async (job) => {
        if (!window.confirm(`Accept "${jobTitle(job)}"? You will collect it from the seller and deliver it to the buyer.`)) {
            return;
        }

        const result = await accept(job);

        setNotice(result.ok
            ? {
                type: 'success',
                text: 'Job accepted. Open My deliveries to arrange the pickup.',
                action: { label: 'My deliveries', onClick: () => navigate('/driver/deliveries') },
            }
            : { type: 'error', text: result.message });
    };

    const chooseSort = (value) => {
        setSort(value);
        if (value === 'nearest' && !pos && state !== 'asking') ask();
    };

    const pins = rows
        .filter(r => hasPickupPin(r.job))
        .map(({ job }) => stopPin(
            job.id, 'pickup', `${jobTitle(job)}${job.payout != null ? ` · you earn ${rand(job.payout)}` : ''}`,
            job.pickupApproxLat, job.pickupApproxLng, `${job.pickupArea || ''} (approximate)`));

    const selected = selectedId ? rows.find(r => r.job.id === selectedId) : null;

    return (
        <DriverLayout loading={loading}>
            <div className={styles.pageHeader}>
                <div>
                    <h1 className={styles.pageTitle}>Available jobs</h1>
                    <p className={styles.pageSubtitle}>
                        {jobs.length} job{jobs.length !== 1 ? 's' : ''} waiting for a driver
                    </p>
                </div>

                <button type="button" className={styles.ghostBtn} onClick={refresh}>
                    Refresh
                </button>
            </div>

            <ApprovalBanner />

            <Notice notice={notice} onClose={() => setNotice(null)} />

            {error && (
                <div className={styles.errorBar}>
                    <span>{error}</span>
                    <button type="button" className={styles.ghostBtn} onClick={refresh}>
                        Try again
                    </button>
                </div>
            )}

            {jobs.length > 0 && (
                <div className={styles.tabs} style={{ alignItems: 'center' }}>
                    {SORTS.map(s => (
                        <button key={s.value} type="button"
                                className={`${styles.tab} ${sort === s.value ? styles.tabActive : ''}`}
                                onClick={() => chooseSort(s.value)}>
                            {s.label}
                        </button>
                    ))}
                    <span style={{ flex: 1 }} />
                    {['list', 'map'].map(v => (
                        <button key={v} type="button"
                                className={`${styles.tab} ${view === v ? styles.tabActive : ''}`}
                                onClick={() => setView(v)}>
                            {v === 'list' ? 'List' : 'Map'}
                        </button>
                    ))}
                </div>
            )}

            {jobs.length > 0 && !pos && (
                <p className={card.hidden} style={{ marginBottom: 12 }}>
                    {state === 'denied'
                        ? 'Location is blocked in your browser, so distances are not shown.'
                        : state === 'unavailable'
                            ? 'Could not find your position, so distances are not shown.'
                            : <>Want to see how far each pickup is? <button type="button" className={styles.viewAll} onClick={ask}>Use my location</button> (kept in your browser only).</>}
                </p>
            )}

            {jobs.length === 0 ? (
                <div className={styles.empty}>
                    <div className={styles.emptyIcon}>🚚</div>
                    <h3 className={styles.emptyTitle}>No jobs right now</h3>
                    <p className={styles.emptySub}>
                        New jobs appear here when sellers book collection. This
                        page refreshes by itself.
                    </p>
                    <button type="button" className={styles.ghostBtn} onClick={refresh}>
                        Check again
                    </button>
                </div>
            ) : view === 'map' ? (
                <>
                    {pins.length === 0 ? (
                        <p className={card.hidden}>These jobs have no map position yet. Use the list.</p>
                    ) : (
                        <Suspense fallback={<div className={styles.loading}>Loading map...</div>}>
                            <StopMap pins={pins} userPos={pos} selectedId={selectedId}
                                     onSelect={(pin) => setSelectedId(pin.locationId)} height={380} />
                        </Suspense>
                    )}
                    <p className={card.hidden} style={{ margin: '8px 0 12px' }}>
                        Pins are approximate (about 1 km). The exact address is shown after you accept.
                    </p>
                    {selected && (
                        <JobCard job={selected.job} highlight
                                 fromMe={selected.km != null ? formatKm(selected.km) : null}
                                 onAccept={handleAccept} accepting={acceptingId === selected.job.id} />
                    )}
                </>
            ) : (
                <div className={styles.list}>
                    {rows.map(({ job, km }) => (
                        <JobCard
                            key={job.id}
                            job={job}
                            fromMe={km != null ? formatKm(km) : null}
                            onAccept={handleAccept}
                            accepting={acceptingId === job.id}
                        />
                    ))}
                </div>
            )}
        </DriverLayout>
    );
}
