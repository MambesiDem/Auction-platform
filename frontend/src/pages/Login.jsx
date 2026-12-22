import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import PasswordField from '../components/PasswordField';
import { goAfterSignIn } from '../utils/afterSignIn';
import styles from './Auth.module.css';

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();
    const [form, setForm] = useState({ email: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const params = new URLSearchParams(window.location.search);
    const sessionExpired = params.get('expired');
    const notice = location.state?.notice;

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const finish = (data) => {
        const { token, ...userData } = data;
        login(userData, token);
        goAfterSignIn(navigate, userData, location.state?.from);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!form.email || !form.password) {
            setError('Email and password are required.');
            return;
        }

        try {
            setLoading(true);
            const response = await axiosInstance.post('/api/users/login', form);
            finish(response.data);
        } catch (err) {
            // Right password, but the email was never confirmed: go and enter the code.
            if (err.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
                navigate('/verify-email', {
                    state: { email: err.response.data.email || form.email, from: location.state?.from },
                });
                return;
            }
            setError(err.response?.data?.message || 'Invalid email or password.');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async (credential) => {
        setError('');
        try {
            setLoading(true);
            const response = await axiosInstance.post('/api/users/google', { credential });
            finish(response.data);
        } catch (err) {
            setError(err.response?.data?.message || 'Google sign-in failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            title="Welcome back"
            subtitle="Sign in to your account to continue."
            footer={(
                <>
                    <p className={styles.linkRow}>
                        Don't have an account? <Link to="/register">Register</Link>
                    </p>
                    <p className={styles.linkRow} style={{ marginTop: 8 }}>
                        <Link to="/">Continue browsing as a visitor</Link>
                    </p>
                </>
            )}
        >
            {notice && <div className={styles.notice}>{notice}</div>}

            {sessionExpired && !error && (
                <div className={styles.error}>
                    Your session has expired. Please sign in again.
                </div>
            )}

            {error && <div className={styles.error}>{error}</div>}

            <GoogleButton onCredential={handleGoogle} text="signin_with" />

            <form onSubmit={handleSubmit} noValidate>
                <div className={styles.field}>
                    <label className={styles.label} htmlFor="login-email">Email address</label>
                    <input
                        id="login-email"
                        className={styles.input}
                        type="email"
                        name="email"
                        placeholder="jane@example.com"
                        autoComplete="email"
                        value={form.email}
                        onChange={handleChange}
                    />
                </div>

                <PasswordField
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Your password"
                    autoComplete="current-password"
                />

                <div className={styles.rowBetween}>
                    <span />
                    <Link to="/forgot-password" className={styles.textBtn}>Forgot password?</Link>
                </div>

                <button
                    className={styles.btnPrimary}
                    type="submit"
                    disabled={loading}
                >
                    {loading ? 'Signing in...' : 'Sign in'}
                </button>
            </form>
        </AuthShell>
    );
}
