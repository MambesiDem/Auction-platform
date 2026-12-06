import { useState } from 'react';
import axiosInstance from '../api/axiosInstance';
import styles from './ReviewDialog.module.css';

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export default function ReviewDialog({ orderId, title, onClose, onDone }) {
    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);
    const [comment, setComment] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const shown = hover || rating;

    const submit = async (e) => {
        e.preventDefault();
        if (rating < 1) {
            setError('Choose a star rating.');
            return;
        }
        setSaving(true);
        setError('');
        try {
            await axiosInstance.post(`/api/orders/${orderId}/review`, {
                rating,
                comment: comment.trim() || null,
            });
            onDone();
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save your review.');
            setSaving(false);
        }
    };

    return (
        <div className={styles.overlay} onClick={onClose} role="presentation">
            <form
                className={styles.dialog}
                onClick={e => e.stopPropagation()}
                onSubmit={submit}
                role="dialog"
                aria-modal="true"
                aria-label="Review the seller"
            >
                <h2 className={styles.title}>Review this seller</h2>
                <p className={styles.sub}>{title}</p>

                <div className={styles.stars} onMouseLeave={() => setHover(0)}>
                    {[1, 2, 3, 4, 5].map(n => (
                        <button
                            key={n}
                            type="button"
                            className={`${styles.star} ${n <= shown ? styles.starOn : ''}`}
                            onMouseEnter={() => setHover(n)}
                            onClick={() => setRating(n)}
                            aria-label={`${n} star${n === 1 ? '' : 's'}`}
                        >
                            ★
                        </button>
                    ))}
                    <span className={styles.starLabel}>{LABELS[shown]}</span>
                </div>

                <textarea
                    className={styles.text}
                    rows={4}
                    maxLength={1000}
                    placeholder="How was the item, the packaging and the seller? (optional)"
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                />

                {error && <p className={styles.error} role="alert">{error}</p>}

                <div className={styles.actions}>
                    <button type="button" className={styles.cancel} onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button type="submit" className={styles.submit} disabled={saving}>
                        {saving ? 'Saving...' : 'Submit review'}
                    </button>
                </div>
            </form>
        </div>
    );
}