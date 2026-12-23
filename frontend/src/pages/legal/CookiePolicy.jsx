import LegalLayout, { Table } from './LegalLayout';
import { LEGAL } from './legalConfig';

export default function CookiePolicy() {
    return (
        <LegalLayout
            title="Cookie Policy"
            intro={
                <p>
                    This page explains what {LEGAL.brand} stores in your browser. It should be read with our{' '}
                    <a href="/privacy-policy">Privacy Policy</a>.
                </p>
            }
        >
            <h2>1. Cookies</h2>
            <p>
                ConnSB itself does not set cookies. We do not use advertising, analytics or tracking cookies.
            </p>

            <h2>2. Local storage we use instead</h2>
            <p>
                To keep you signed in and remember your choices, the site saves small items in your browser’s local
                storage or session storage. They stay on your device and are not a cookie. You can clear them in your
                browser settings (you will be signed out).
            </p>
            <Table
                head={['Item', 'What it is for', 'Kept']}
                rows={[
                    ['Sign-in token and basic profile (name, role)', 'Keeps you signed in and shows the right menus', 'Until you sign out'],
                    ['Cart', 'Remembers the items in your cart on this device', 'Until you empty it or clear your browser'],
                    ['Saved location', 'Remembers the area or “near me” location you chose, to sort nearby stores', 'Until you change or remove it'],
                    ['Your position, if you allow it', 'Kept in memory only while a page is open, never in storage: used to sort jobs and show distances', 'Until you leave the page'],
                    ['Small display choices (for example hiding the seller checklist, last mode)', 'Remembers how you like the app', 'Until you clear your browser, or the tab closes for session items'],
                ]}
            />

            <h2>3. Cookies from other companies</h2>
            <p>
                Some services on our pages are run by other companies. When you use them they may set their own cookies
                or read your IP address, under their own policies:
            </p>
            <ul>
                <li><strong>Google</strong>, when you use “Sign in with Google”.</li>
                <li><strong>PayFast</strong>, on its payment pages when you pay.</li>
                <li><strong>OpenStreetMap</strong>, when the store map loads map tiles.</li>
                <li><strong>Cloudinary</strong>, when item and store images load.</li>
            </ul>

            <h2>4. Your choices</h2>
            <p>
                You can block or delete cookies and local storage in your browser. If you do, you will be signed out and
                some features (such as keeping your cart) will not work. Because ConnSB sets no optional cookies, there is
                no cookie banner to switch off. If that changes, we will ask for your consent first.
            </p>

            <h2>5. Contact</h2>
            <p>
                Questions: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
            </p>
        </LegalLayout>
    );
}
