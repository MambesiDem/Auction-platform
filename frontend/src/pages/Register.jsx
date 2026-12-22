import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axiosInstance from '../api/axiosInstance';
import { useAuth } from '../context/AuthContext';
import AuthShell from '../components/AuthShell';
import GoogleButton from '../components/GoogleButton';
import PasswordField from '../components/PasswordField';
import { goAfterSignIn } from '../utils/afterSignIn';
import { SELLER_TYPES } from '../constants/sellerTypes';
import styles from './Auth.module.css';
import extras from './RegisterExtras.module.css';

const ROLE_CHOICES = [
    {
        value: 'BUYER',
        title: 'I want to buy',
        text: 'Browse, bid and buy. You can start selling later from your account.',
    },
    {
        value: 'SELLER',
        title: 'I want to sell',
        text: 'Open a seller profile. You can still shop and bid from your business menu.',
    },
    {
        value: 'DRIVER',
        title: 'I want to deliver',
        text: 'Collect parcels from sellers and deliver them to buyers.',
    },
];

export default function Register() {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [form, setForm] = useState({
        fullName: '',
        email: '',
        password: '',
        role: '',
        sellerType: 'INDIVIDUAL',
        businessName: '',
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const isSeller = form.role === 'SELLER';
    const isBusiness = isSeller && form.sellerType !== 'INDIVIDUAL';

    const sellerFields = () => {
        if (!isSeller) return {};
        return {
            sellerType: form.sellerType,
            ...(isBusiness ? { businessName: form.businessName.trim() } : {}),
        };
    };

    // "Sign up with Google": the same choices as the form, but Google confirms the email.
    const handleGoogle = async (credential) => {
        setError('');
        if (!form.role) {
            setError('Choose how you will use ConnSB above, then use Google again.');
            return;
        }
        if (isBusiness && form.businessName.trim().length < 2) {
            setError('Enter your business or trading name, then use Google again.');
            return;
        }
        try {
            setLoading(true);
            const response = await axiosInstance.post('/api/users/google', {
                credential,
                role: form.role,
                ...sellerFields(),
            });
            const { token, ...userData } = response.data;
            login(userData, token);
            goAfterSignIn(navigate, userData);
        } catch (err) {
            setError(err.response?.data?.message || 'Google sign-up failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!form.fullName || !form.email || !form.password || !form.role) {
            setError('All fields are required. Choose how you will use ConnSB.');
            return;
        }

        if (form.password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }

        if (isBusiness && form.businessName.trim().length < 2) {
            setError('Enter your business or trading name.');
            return;
        }

        const payload = {
            fullName: form.fullName,
            email: form.email,
            password: form.password,
            role: form.role,
            ...sellerFields(),
        };

        try {
            setLoading(true);
            const response = await axiosInstance.post('/api/users/register', payload);
            if (response.data?.verificationRequired) {
                // A code was emailed. The account works once it is entered.
                navigate('/verify-email', { state: { email: form.email, fresh: true } });
            } else {
                navigate('/login');
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Registration failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell
            title="Create an account"
            subtitle="Choose how you will use ConnSB."
            wide
            footer={(
                <p className={styles.linkRow}>
                    Already have an account? <Link to="/login">Sign in</Link>
                </p>
            )}
        >
                {error && <div className={styles.error}>{error}</div>}

                <form onSubmit={handleSubmit} noValidate>
                    <div className={extras.typeBlock}>
                        <div className={extras.typeGrid} role="radiogroup" aria-label="How you will use ConnSB">
                            {ROLE_CHOICES.map(option => (
                                <label
                                    key={option.value}
                                    className={`${extras.typeOption} ${
                                        form.role === option.value ? extras.typeOptionActive : ''
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="role"
                                        value={option.value}
                                        checked={form.role === option.value}
                                        onChange={handleChange}
                                    />
                                    <span>
                                        <span className={extras.typeTitle}>{option.title}</span>
                                        <span className={extras.typeText}>{option.text}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </div>

                    {isSeller && (
                        <div className={extras.typeBlock}>
                            <span className={extras.typeLabel}>How do you sell?</span>

                            <div className={extras.typeGrid} role="radiogroup" aria-label="Seller type">
                                {SELLER_TYPES.map(option => (
                                    <label
                                        key={option.value}
                                        className={`${extras.typeOption} ${
                                            form.sellerType === option.value ? extras.typeOptionActive : ''
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="sellerType"
                                            value={option.value}
                                            checked={form.sellerType === option.value}
                                            onChange={handleChange}
                                        />
                                        <span>
                                            <span className={extras.typeTitle}>{option.title}</span>
                                            <span className={extras.typeText}>{option.text}</span>
                                            <span className={extras.typeText}>
                                                To get paid you will need: {option.needs}.
                                            </span>
                                        </span>
                                    </label>
                                ))}
                            </div>

                            <p className={extras.hint}>
                                You can list items straight away. Verification is needed before
                                payouts and higher limits.
                            </p>
                        </div>
                    )}

                    {isBusiness && (
                        <div className={styles.field}>
                            <label className={styles.label}>Business or trading name</label>
                            <input
                                className={styles.input}
                                type="text"
                                name="businessName"
                                placeholder="e.g. Thabo's Electronics"
                                maxLength={150}
                                value={form.businessName}
                                onChange={handleChange}
                            />
                        </div>
                    )}

                    <GoogleButton onCredential={handleGoogle} text="signup_with" />

                    <div className={styles.field}>
                        <label className={styles.label}>Full name</label>
                        <input
                            className={styles.input}
                            type="text"
                            name="fullName"
                            placeholder="Jane Doe"
                            value={form.fullName}
                            onChange={handleChange}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label}>Email address</label>
                        <input
                            className={styles.input}
                            type="email"
                            name="email"
                            placeholder="jane@example.com"
                            value={form.email}
                            onChange={handleChange}
                        />
                    </div>

                    <PasswordField
                        value={form.password}
                        onChange={handleChange}
                        placeholder="Min. 8 characters"
                        autoComplete="new-password"
                        showStrength
                    />

                    <button
                        className={styles.btnPrimary}
                        type="submit"
                        disabled={loading}
                    >
                        {loading ? 'Creating account...' : 'Create account'}
                    </button>
                </form>
        </AuthShell>
    );
}