import { Link } from 'react-router-dom';
import logo from '../assets/connsb-logo.png';
import { LEGAL } from '../pages/legal/legalConfig';
import styles from '../pages/legal/Legal.module.css';

// The public footer: where people find who runs ConnSB, how to reach us, and the legal documents.
export default function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={styles.footerInner}>
                <div className={styles.footerBrand}>
                    <img className={styles.footerLogo} src={logo} alt="ConnSB" />
                    <p>Buy. Bid. Sell. Deliver. A South African auction and Buy Now marketplace.</p>
                </div>

                <nav className={styles.footerCol} aria-label="Shop">
                    <h4>Shop</h4>
                    <Link to="/">Browse</Link>
                    <Link to="/buyer/stores">Stores</Link>
                    <Link to="/buyer/map">Store map</Link>
                </nav>

                <nav className={styles.footerCol} aria-label="Account">
                    <h4>Account</h4>
                    <Link to="/login">Sign in</Link>
                    <Link to="/register">Create an account</Link>
                    <Link to="/forgot-password">Forgot password</Link>
                </nav>

                <nav className={styles.footerCol} aria-label="Legal">
                    <h4>Legal and contact</h4>
                    <Link to="/privacy-policy">Privacy Policy</Link>
                    <Link to="/terms">Terms and Conditions</Link>
                    <Link to="/cookies">Cookie Policy</Link>
                    <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
                </nav>
            </div>
            <div className={styles.copy}>
                © {new Date().getFullYear()} {LEGAL.brand}. Cape Town, South Africa.
            </div>
        </footer>
    );
}
