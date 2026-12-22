import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import AuthShell from '../components/AuthShell';
import PasswordField from '../components/PasswordField';
import styles from './Auth.module.css';

const COOLDOWN_SECONDS = 60;

// Forgotten password: ask for a code by email, then choose a new password with it.
export default function ForgotPassword() {
    const navigate = useNavigate();
    const [step, setStep] = useState('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');
    const [loading, setLoading] = useState(false);
    const [wait, setWait] = useState(0);

    useEffect(() => {
        if (wait <= 0) return undefined;
        const timer = setTimeout(() => setWait(w => w - 1), 1000);
        return () => clearTimeout(timer);
    }, [wait]);

    const requestCode = async (e) => {
        if (e) e.preventDefault();
        setError('');
        if (!email.trim()) {
            setError('Enter the email address of your account.');
            return;
        }
        try {
            setLoading(true);
            await axiosInstance.post('/api/users/forgot-password', { email: email.trim() });
            setStep('reset');
            setInfo('If that address has an account, a 6-digit code is on its way. Check your spam folder too.');
            setWait(COOLDOWN_SECONDS);
        } catch (err) {
            setError(err.response?.data?.message || 'We could not send the code. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const reset = async (e) => {
        e.preventDefault();
        setError('');
        if (!/^\d{6}$/.test(code.trim())) {
            setError('Enter the 6-digit code from the email.');
            return;
        }
        if (password.length < 8) {
            setError('Your new password must be at least 8 characters.');
            return;
        }
        try {
            setLoading(true);
            await axiosInstance.post('/api/users/reset-password', {
                email: email.trim(), code: code.trim(), newPassword: password,
            });
            navigate('/login', { state: { notice: 'Your password has been changed. Sign in with the new one.' } });
        } catch (err) {
            setError(err.response?.data?.message || 'We could not change the password. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            title="Reset your password"
            subtitle={step === 'email'
                ? 'Enter your email and we will send you a code.'
                : `Enter the code sent to ${email} and choose a new password.`}
            footer={<p className={styles.linkRow}><Link to="/login">Back to sign in</Link></p>}
        >
            {info && step === 'reset' && <div className={styles.notice}>{info}</div>}
            {error && <div className={styles.error}>{error}</div>}

            {step === 'email' ? (
                <form onSubmit={requestCode} noValidate>
                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="fp-email">Email address</label>
                        <input
                            id="fp-email"
                            className={styles.input}
                            type="email"
                            placeholder="jane@example.com"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <button className={styles.btnPrimary} type="submit" disabled={loading}>
                        {loading ? 'Sending...' : 'Send code'}
                    </button>
                </form>
            ) : (
                <form onSubmit={reset} noValidate>
                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="fp-code">6-digit code</label>
                        <input
                            id="fp-code"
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

                    <PasswordField
                        label="New password"
                        name="newPassword"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 8 characters"
                        autoComplete="new-password"
                        showStrength
                    />

                    <button className={styles.btnPrimary} type="submit" disabled={loading}>
                        {loading ? 'Saving...' : 'Change password'}
                    </button>

                    <p className={styles.linkRow} style={{ marginTop: 14 }}>
                        <button
                            type="button"
                            className={styles.textBtn}
                            onClick={() => requestCode()}
                            disabled={wait > 0 || loading}
                        >
                            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
                        </button>
                    </p>
                </form>
            )}
        </AuthShell>
    );
}
