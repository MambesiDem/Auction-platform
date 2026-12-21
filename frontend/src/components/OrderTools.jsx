import { useEffect, useState } from 'react';
import axios from '../api/axiosInstance';
import { errorMessage, paymentLabel } from '../api/transactions';
import { useAuth } from '../context/AuthContext';
import styles from './OrderTools.module.css';

const PROBLEMS = [
    'Item not delivered',
    'Wrong item received',
    'Item damaged',
    'Not as described',
    'Other problem',
];

const rand = (value) =>
    `R${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * "Order details and help" button. It opens a pop-up with the order's payment and delivery
 * details, and where a problem can be reported or an open case followed.
 */
export default function OrderTools({ auction, payment, delivery, refresh }) {
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [orderCase, setCase] = useState(null);
    const [problem, setProblem] = useState(PROBLEMS[0]);
    const [reason, setReason] = useState('');
    const [evidence, setEvidence] = useState('');
    // A case step that needs a note first (return sent, return received, appeal).
    const [step, setStep] = useState(null);
    const [note, setNote] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [reported, setReported] = useState(false);

    const load = async () => {
        if (!auction.orderId) return;
        const res = await axios.get(`/api/cases/order/${auction.orderId}`);
        setCase(res.data || null);
    };

    useEffect(() => {
        if (!open) return;
        load().catch(e => setError(errorMessage(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, auction.orderId, auction.orderStatus]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => { if (e.key === 'Escape' && !busy) setOpen(false); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, busy]);

    const act = async (url, data, method = 'put') => {
        setBusy(true);
        setError('');
        try {
            await axios[method](url, data);
            await load();
            await refresh?.();
            return true;
        } catch (e) {
            setError(errorMessage(e));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const submitReport = async () => {
        const ok = await act(
            `/api/cases/order/${auction.orderId}`,
            { reason: `${problem}: ${reason.trim()}`, evidence },
            'post'
        );
        if (ok) { setReported(true); setReason(''); setEvidence(''); }
    };

    const sendStep = async () => {
        const ok = await act(`/api/cases/${orderCase.id}/${step.path}`, { evidence: note });
        if (ok) { setStep(null); setNote(''); }
    };

    const buyer = user?.role === 'BUYER';
    const paid = ['HELD', 'RELEASE_REQUESTED', 'RELEASED'].includes(payment?.status);
    const close = () => { if (!busy) setOpen(false); };

    return (
        <>
            <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
                Order details and help
            </button>

            {open && (
                <div className={styles.overlay} onClick={close}>
                    <div
                        className={styles.dialog}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="order-tools-title"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className={styles.head}>
                            <div>
                                <h2 id="order-tools-title" className={styles.title}>Order details and help</h2>
                                <p className={styles.sub}>
                                    {auction.title ? `${auction.title} · ` : ''}
                                    {(auction.orderStatus || 'Awaiting result').replaceAll('_', ' ')}
                                </p>
                            </div>
                            <button type="button" className={styles.close} aria-label="Close" onClick={close}>✕</button>
                        </div>

                        <div className={styles.body}>
                            {error && <div className={styles.error} role="alert">{error}</div>}

                            <div className={styles.section}>
                                <p className={styles.sectionTitle}>Payment and delivery</p>
                                <div className={styles.row}>
                                    <span>Payment</span>
                                    <span>{payment ? paymentLabel(payment.status) : 'Not paid yet'}</span>
                                </div>
                                {payment?.totalAmount != null && (
                                    <div className={styles.row}><span>Total</span><span>{rand(payment.totalAmount)}</span></div>
                                )}
                                {delivery && (
                                    <div className={styles.row}>
                                        <span>Delivery</span>
                                        <span>{String(delivery.status).replaceAll('_', ' ')}</span>
                                    </div>
                                )}
                                <p className={styles.hint} style={{ marginTop: 6 }}>
                                    A refund or payout is complete only after the payment provider confirms it.
                                </p>
                            </div>

                            {(delivery?.pickupCode || delivery?.deliveryCode) && (
                                <div className={styles.section}>
                                    <p className={styles.sectionTitle}>Codes</p>
                                    {delivery.pickupCode && (
                                        <div className={styles.codeBox}>
                                            <p className={styles.hint}>Collection code</p>
                                            <p className={styles.code}>{delivery.pickupCode}</p>
                                            <p className={styles.hint}>Give it only to the assigned driver when handing over this parcel.</p>
                                        </div>
                                    )}
                                    {delivery.deliveryCode && (
                                        <div className={styles.codeBox}>
                                            <p className={styles.hint}>Delivery code</p>
                                            <p className={styles.code}>{delivery.deliveryCode}</p>
                                            <p className={styles.hint}>
                                                Give it only when you receive the parcel. Receipt does not waive a valid product claim.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className={styles.section}>
                                <p className={styles.sectionTitle}>{orderCase ? 'Your case' : 'Report a problem'}</p>

                                {orderCase ? (
                                    <>
                                        <div className={styles.caseBox}>
                                            <strong>{orderCase.status.replaceAll('_', ' ')}</strong>
                                            <p style={{ margin: '4px 0 0' }}>{orderCase.reason}</p>
                                            {orderCase.decision && <p style={{ margin: '4px 0 0' }}>{orderCase.decision}</p>}
                                        </div>
                                        {orderCase.returnInstructions && (
                                            <p>Return instructions: {orderCase.returnInstructions}. Transport costs: {orderCase.returnCostAllocation}.</p>
                                        )}
                                        {orderCase.tracking && <p>Return tracking: {orderCase.tracking}</p>}

                                        {step ? (
                                            <>
                                                <label className={styles.label} htmlFor="order-step-note">{step.prompt}</label>
                                                <textarea id="order-step-note" className={styles.textarea} maxLength={4000}
                                                          value={note} onChange={e => setNote(e.target.value)} />
                                                <div className={styles.actions}>
                                                    <button type="button" className={styles.primary}
                                                            disabled={busy || !note.trim()} onClick={sendStep}>
                                                        {busy ? 'Sending...' : step.button}
                                                    </button>
                                                    <button type="button" className={styles.secondary}
                                                            disabled={busy} onClick={() => { setStep(null); setNote(''); }}>
                                                        Back
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <label className={styles.label} htmlFor="order-evidence">
                                                    Add evidence, a photo reference or an explanation
                                                </label>
                                                <textarea id="order-evidence" className={styles.textarea} maxLength={4000}
                                                          value={evidence} onChange={e => setEvidence(e.target.value)} />
                                                <div className={styles.actions}>
                                                    <button type="button" className={styles.primary}
                                                            disabled={busy || !evidence.trim()}
                                                            onClick={async () => {
                                                                if (await act(`/api/cases/${orderCase.id}/evidence`, { evidence })) setEvidence('');
                                                            }}>
                                                        Submit evidence
                                                    </button>
                                                    {buyer && orderCase.status === 'RETURN_AUTHORISED' && (
                                                        <button type="button" className={styles.secondary}
                                                                onClick={() => setStep({
                                                                    path: 'return-sent', button: 'Record dispatch',
                                                                    prompt: 'Carrier and return tracking reference. Follow the authorised packaging and delivery instructions.',
                                                                })}>
                                                            Record return dispatch
                                                        </button>
                                                    )}
                                                    {!buyer && orderCase.status === 'RETURN_IN_TRANSIT' && (
                                                        <button type="button" className={styles.secondary}
                                                                onClick={() => setStep({
                                                                    path: 'return-received', button: 'Confirm receipt',
                                                                    prompt: 'Receipt, condition, inspection result and photo reference for the returned item.',
                                                                })}>
                                                            Confirm return receipt
                                                        </button>
                                                    )}
                                                    {buyer && orderCase.status === 'REJECTED' && (
                                                        <button type="button" className={styles.secondary}
                                                                onClick={() => setStep({
                                                                    path: 'appeal', button: 'Send appeal',
                                                                    prompt: 'Why you appeal this decision, and any new evidence.',
                                                                })}>
                                                            Appeal decision
                                                        </button>
                                                    )}
                                                </div>
                                            </>
                                        )}

                                        {orderCase.history?.length > 0 && (
                                            <details style={{ marginTop: 12 }}>
                                                <summary>Case history</summary>
                                                {orderCase.history.map((h, i) => (
                                                    <p key={i} className={styles.history}>{h.recordedAt}: {h.detail}</p>
                                                ))}
                                            </details>
                                        )}
                                    </>
                                ) : reported ? (
                                    <p>Thanks. Your report was sent. Support will review the evidence from everyone involved.</p>
                                ) : buyer && paid && auction.orderStatus !== 'CANCELLED' ? (
                                    <>
                                        <p className={styles.hint}>
                                            Report non-delivery, an incorrect item, damage or a material problem with the listing.
                                            Support reviews evidence from all parties.
                                        </p>
                                        <label className={styles.label} htmlFor="order-problem">What went wrong?</label>
                                        <select id="order-problem" className={styles.field} value={problem}
                                                onChange={e => setProblem(e.target.value)}>
                                            {PROBLEMS.map(p => <option key={p} value={p}>{p}</option>)}
                                        </select>
                                        <label className={styles.label} htmlFor="order-reason">Tell us what happened</label>
                                        <textarea id="order-reason" className={styles.textarea} maxLength={1900}
                                                  value={reason} onChange={e => setReason(e.target.value)} />
                                        <label className={styles.label} htmlFor="order-evidence-new">Evidence or photo reference</label>
                                        <textarea id="order-evidence-new" className={styles.textarea} maxLength={4000}
                                                  value={evidence} onChange={e => setEvidence(e.target.value)} />
                                        <div className={styles.actions}>
                                            <button type="button" className={styles.primary}
                                                    disabled={busy || !reason.trim() || !evidence.trim()}
                                                    onClick={submitReport}>
                                                {busy ? 'Sending...' : 'Submit problem report'}
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <p>
                                        No case is open. For an unresolved payment, refund or collection-code issue,
                                        contact ConnSB support with the order reference.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
