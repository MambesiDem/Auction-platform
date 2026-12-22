import { useState } from 'react';
import styles from '../pages/Auth.module.css';

// How strong a password looks, in plain words. A hint only: the server enforces 8 characters.
export function passwordStrength(value) {
    if (!value) return null;
    let score = 0;
    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
    if (/\d/.test(value)) score += 1;
    if (/[^A-Za-z0-9]/.test(value)) score += 1;
    if (value.length < 8) return { label: 'Too short: use at least 8 characters', tone: 'strengthWeak' };
    if (score <= 2) return { label: 'Fair: add numbers, capitals or symbols', tone: 'strengthOk' };
    return { label: 'Strong password', tone: 'strengthGood' };
}

// A password box with a Show/Hide button and, for new passwords, a strength hint.
export default function PasswordField({
    label = 'Password', name = 'password', value, onChange, placeholder,
    autoComplete, showStrength = false,
}) {
    const [visible, setVisible] = useState(false);
    const strength = showStrength ? passwordStrength(value) : null;

    return (
        <div className={styles.field}>
            <label className={styles.label} htmlFor={`pw-${name}`}>{label}</label>
            <div className={styles.passwordWrap}>
                <input
                    id={`pw-${name}`}
                    className={styles.input}
                    type={visible ? 'text' : 'password'}
                    name={name}
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    value={value}
                    onChange={onChange}
                />
                <button
                    type="button"
                    className={styles.showBtn}
                    onClick={() => setVisible(v => !v)}
                    aria-label={visible ? 'Hide password' : 'Show password'}
                >
                    {visible ? 'Hide' : 'Show'}
                </button>
            </div>
            {strength && <p className={`${styles.strength} ${styles[strength.tone]}`}>{strength.label}</p>}
        </div>
    );
}
