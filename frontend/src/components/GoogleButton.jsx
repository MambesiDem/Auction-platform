import { useEffect, useRef } from 'react';
import styles from '../pages/Auth.module.css';

const CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;

let scriptPromise = null;

function loadGoogleScript() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
        return Promise.resolve();
    }
    if (!scriptPromise) {
        scriptPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.onload = resolve;
            script.onerror = () => {
                scriptPromise = null;
                reject(new Error('Google script did not load'));
            };
            document.head.appendChild(script);
        });
    }
    return scriptPromise;
}

// "Continue with Google". Google confirms the email itself, so no code is needed afterwards.
// Shows nothing when REACT_APP_GOOGLE_CLIENT_ID is not set.
export default function GoogleButton({ onCredential, text = 'continue_with' }) {
    const holder = useRef(null);
    const handler = useRef(onCredential);
    handler.current = onCredential;

    useEffect(() => {
        if (!CLIENT_ID) return undefined;
        let cancelled = false;

        loadGoogleScript()
            .then(() => {
                if (cancelled || !holder.current) return;
                window.google.accounts.id.initialize({
                    client_id: CLIENT_ID,
                    callback: (response) => {
                        if (response && response.credential && handler.current) {
                            handler.current(response.credential);
                        }
                    },
                });
                window.google.accounts.id.renderButton(holder.current, {
                    theme: 'outline',
                    size: 'large',
                    shape: 'rectangular',
                    text,
                    width: Math.min(holder.current.offsetWidth || 320, 400),
                });
            })
            .catch(() => { /* No network to Google: the email form still works. */ });

        return () => { cancelled = true; };
    }, [text]);

    if (!CLIENT_ID) return null;

    return (
        <div className={styles.googleBlock}>
            <div ref={holder} className={styles.googleHolder} />
            <div className={styles.orRow}><span>or use your email</span></div>
        </div>
    );
}
