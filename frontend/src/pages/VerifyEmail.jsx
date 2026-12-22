import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import { goAfterSignIn } from '../utils/afterSignIn';
import styles from './Auth.module.css';

const COOLDOWN_SECONDS = 60;

// Step two of signing up: type the six-digit code that was emailed.
export default function VerifyEmail() {
    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();

    const email = location.state?.email || '';
    const fresh = Boolean(location.state?.fresh);

    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [info, setInfo] = useState(fresh ? `We emailed a 6-digit code to ${email}.` : '');
    const [loading, setLoading] = useState(false);
    const [wait, setWait] = useState(fresh ? COOLDOWN_SECONDS : 0);

    useEffect(() => {
        if (wait <= 0) return undefined;
        const timer = setTimeout(() => setWait(w => w - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);

    // Opened by hand, with no address to confirm.
    if (!email) {
        return <Navigate to="/login" replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!/^\d{6}$/.test(code.trim())) {
            setError('Enter the 6-digit code from the email.');
            return;
        }
        try {
            setLoading(true);
            const response = await axiosInstance.post('/api/users/verify-email', { email, code: code.trim() });
            const { token, ...userData } = response.data;
            login(userData, token);
            goAfterSignIn(navigate, userData, location.state?.from);
        } catch (err) {
            setError(err.response?.data?.message || 'We could not confirm that code. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const resend = async () => {
        setError('');
        setInfo('');
        try {
            await axiosInstance.post('/api/users/resend-code', { email });
            setInfo(`A new code is on its way to ${email}.`);
            setWait(COOLDOWN_SECONDS);
        } catch (err) {
            setError(err.response?.data?.message || 'We could not send a new code. Please try again.');
        }
    };

    return (
        <AuthShell
            title="Confirm your email"
            subtitle={`Enter the code we sent to ${email}. Check your spam folder if it is not in your inbox.`}
            footer={(
                <p className={styles.linkRow}>
                    Wrong address? <Link to="/register">Start again</Link>
                </p>
            )}
        >
            {info && <div className={styles.notice}>{info}</div>}
            {error && <div className={styles.error}>{error}</div>}

            <form onSubmit={handleSubmit} noValidate>
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="otp-code">6-digit code</label>
                    <input
                        id="otp-code"
                        className={`${styles.input} ${styles.codeInput}`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                        autoFocus
                    />
                </div>

                <button className={styles.btnPrimary} type="submit" disabled={loading}>
                    {loading ? 'Checking...' : 'Confirm and continue'}
                </button>
            </form>

            <p className={styles.linkRow} style={{ marginTop: 14 }}>
                Did not get it?{' '}
                <button type="button" className={styles.textBtn} onClick={resend} disabled={wait > 0}>
                    {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                </button>
            </p>
        </AuthShell>
    );
}
