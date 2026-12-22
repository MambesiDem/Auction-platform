import { Link } from 'react-router-dom';
import logo from '../assets/connsb-logo.png';
import styles from '../pages/Auth.module.css';
import { LEGAL_LINKS } from './legalLinks';

// The page around every sign-in screen: the ConnSB logo, a card, and a link back to browsing.
export default function AuthShell({ title, subtitle, children, footer, wide }) {
    return (
        <div className={styles.page}>
            <div className={`${styles.card} ${wide ? styles.cardWide : ''}`}>
                <Link to="/" className={styles.logoLink} aria-label="ConnSB, back to browsing">
                    <img className={styles.logo} src={logo} alt="ConnSB" />
                </Link>

                <h1 className={styles.title}>{title}</h1>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}

                {children}

                {footer && (
                    <>
                        <hr className={styles.divider} />
                        {footer}
                    </>
                )}

                <p style={{ margin: '14px 0 0', fontSize: '12px', textAlign: 'center', color: '#6b7280' }}>
                    {LEGAL_LINKS.map((l, i) => (
                        <span key={l.to}>
                            {i > 0 && ' · '}
                            <Link to={l.to} style={{ color: 'inherit' }}>{l.label}</Link>
                        </span>
                    ))}
                </p>
            </div>
        </div>
    );
}
