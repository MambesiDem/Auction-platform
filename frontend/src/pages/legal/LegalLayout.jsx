import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import logo from '../../assets/connsb-logo.png';
import Footer from '../../components/Footer';
import { LEGAL } from './legalConfig';
import styles from './Legal.module.css';

// The page around a legal document. Open to everyone, signed in or not.
export default function LegalLayout({ title, intro, children }) {
    useEffect(() => {
        document.title = `${title} | ConnSB`;
        window.scrollTo(0, 0);
    }, [title]);

    return (
        <div className={styles.page}>
            <header className={styles.top}>
                <div className={styles.topInner}>
                    <Link to="/" aria-label="ConnSB, back to browsing">
                        <img className={styles.logo} src={logo} alt="ConnSB" />
                    </Link>
                    <Link to="/" className={styles.back}>Back to ConnSB</Link>
                </div>
            </header>

            <main className={styles.main}>
                <article className={styles.doc}>
                    <h1 className={styles.title}>{title}</h1>
                    <p className={styles.updated}>Last updated: {LEGAL.lastUpdated}</p>
                    {intro}
                    {children}
                </article>
            </main>

            <Footer />
        </div>
    );
}

export function Notice({ children }) {
    return <p className={styles.notice}>{children}</p>;
}

export function Table({ head, rows }) {
    return (
        <table className={styles.table}>
            <thead>
                <tr>{head.map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
                {rows.map((r) => (
                    <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>
                ))}
            </tbody>
        </table>
    );
}
