import LegalLayout, { Notice, Table } from './LegalLayout';
import { LEGAL } from './legalConfig';

export default function PrivacyPolicy() {
    return (
        <LegalLayout
            title="Privacy Policy"
            intro={
                <>
                    <p>
                        This policy explains what personal information {LEGAL.brand} collects, why, who it is shared with,
                        and the rights you have under the Protection of Personal Information Act 4 of 2013 (POPIA).
                        It describes what the platform does today. If that changes, we update this page and the date above.
                    </p>
                    <Notice>
                        ConnSB is run by one person and is still growing. Where something is not yet built (for example, an
                        “delete my account” button), we say so plainly rather than promise it.
                    </Notice>
                </>
            }
        >
            <h2>1. Who is responsible for your information</h2>
            <p>
                The responsible party (the “we”, “us” in this policy) is {LEGAL.operator}, {LEGAL.operatorStatus}.
                Based in Cape Town, South Africa. Email: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
                Information Officer: {LEGAL.informationOfficer}.
            </p>
            <p>
                {LEGAL.brand} is a marketplace. Sellers list items, buyers buy or bid, and drivers deliver. When you deal with
                another user, some of your information is shown to them so the order can be completed (see section 5).
            </p>

            <h2>2. What we collect</h2>

            <h3>Account information</h3>
            <p>
                Your full name, email address, and a password (stored only as a one-way BCrypt hash; we cannot read it).
                Your role (buyer, seller, driver). If you sign in with Google, we receive your name and verified email
                address from Google, and we do not receive your Google password. We also keep whether your email is
                verified, and, if you ask for a code, a hashed one-time code that expires after 10 minutes.
            </p>

            <h3>Contact numbers</h3>
            <p>
                We do not ask for a phone number to create an account. We do collect phone numbers where they are needed to
                complete a sale: on saved addresses, on store locations and branches, as the pickup and drop-off contact for
                a delivery, and as the contact number on a seller verification request. A seller who records an in-person
                sale may also enter the customer’s phone number.
            </p>

            <h3>Seller verification</h3>
            <p>
                If you ask to be verified as a seller we collect your legal or trading name, your business registration
                number (if you have one), a contact phone number, and our records of the request (its status, the reviewer
                and any review note). We do not currently collect identity documents or copies of ID, and we do not ask for
                an ID number.
            </p>

            <h3>Driver information</h3>
            <p>
                Drivers send us their vehicle type and description, an optional number plate, the area where they deliver and a
                phone number. An administrator reviews these before the driver can take jobs, and we keep the decision, the
                reviewer’s note and the date. Drivers may also save bank details to be paid (see below). We do not currently
                collect a driver’s licence, ID document or criminal-record check.
            </p>

            <h3>Financial information</h3>
            <ul>
                <li>
                    <strong>Payments you make.</strong> Payments are processed by PayFast. You enter your card or bank
                    details on PayFast’s pages; they do not reach ConnSB. We send PayFast your first name, email address,
                    the item description, an order reference and return links, and we keep the payment records (amount,
                    status, timestamps, PayFast’s reference and a log of payment events).
                </li>
                <li>
                    <strong>Payouts to sellers and drivers.</strong> To pay a seller or driver we store the bank name, account holder, account
                    type, account number and branch code they enter. These are held in our database and are shown
                    only to the account owner (with the account number mostly hidden) and to administrators who process payouts. We do not currently apply extra
                    field-level encryption beyond what our database provider applies.
                </li>
                <li>
                    <strong>Commissions and earnings.</strong> We record the platform commission, delivery fees and driver
                    earnings for each order.
                </li>
            </ul>

            <h3>Marketplace activity</h3>
            <p>
                Items and auctions you list (text and photos), bids, watchlist and followed stores, cart contents, orders
                and their status, delivery codes, reviews you write, messages between buyers and sellers, and the records of
                problems, return requests, refunds and appeals (including the messages and events on each case).
            </p>

            <h3>Delivery and location information</h3>
            <p>
                Delivery and collection addresses (including map coordinates if you drop a pin), store and branch
                locations, the delivery job (pickup and drop-off details, status, driver) and, for drivers, the jobs they
                accept and complete. If you choose a location (or “near me”) to find nearby stores, that choice is saved in your own browser (see our
                <a href="/cookies"> Cookie Policy</a>).
            </p>

            <h3>Live driver location</h3>
            <p>
                A driver may choose to share their live position while they have an active delivery. We keep only the
                latest position for each delivery (no trail or history). The buyer and the seller of that delivery, the
                driver and ConnSB administrators can see it on a map. It is deleted when the delivery is confirmed, and
                any position not updated for 30 minutes is deleted automatically. Sharing stops when the driver turns it
                off or leaves the page. A driver’s position is also used in their own browser to show distances to jobs;
                that use is not sent to us.
            </p>

            <h3>Technical information</h3>
            <p>
                Like any website, our servers and hosts receive your IP address, browser and device type and the pages
                and requests you make. We do not run analytics or advertising trackers. We do not set cookies ourselves;
                we store a sign-in token and a few preferences in your browser’s local storage.
            </p>

            <h2>3. Why we use it (purpose and lawful basis)</h2>
            <Table
                head={['Purpose', 'Information used', 'Basis under POPIA']}
                rows={[
                    ['Create and secure your account, verify your email, reset your password', 'Account information', 'Needed to perform our agreement with you'],
                    ['Run auctions, Buy Now purchases, carts, orders and delivery', 'Account, marketplace, delivery information', 'Needed to perform our agreement with you'],
                    ['Take payments and pay sellers and drivers', 'Financial information', 'Needed to perform our agreement; legal obligations'],
                    ['Verify sellers, prevent fraud and abuse, resolve disputes', 'Verification, marketplace, technical information', 'Our legitimate interests; legal obligations'],
                    ['Send service emails (verification codes, order and payment notices)', 'Account information', 'Needed to perform our agreement'],
                    ['Keep records for tax, accounting and legal claims', 'Financial and order records', 'Legal obligations'],
                ]}
            />
            <p>
                We do not sell your personal information and we do not currently send marketing messages. If we ever
                start, we will ask for your consent first.
            </p>

            <h2>4. Where information comes from</h2>
            <p>
                Mostly from you. Some comes from other users (for example, a seller entering a customer’s phone number,
                or a buyer reviewing a seller), from Google when you use Google sign-in, and from PayFast about whether a
                payment succeeded.
            </p>

            <h2 id="sharing">5. Who we share it with</h2>
            <h3>Other users, only as needed for the order</h3>
            <ul>
                <li>Sellers see the buyer’s name, delivery address and contact number for orders they must fulfil.</li>
                <li>Buyers see the seller’s store name, branch location, and reviews. Store locations appear on the public store map.</li>
                <li>Buyers and sellers see an assigned driver’s live position, only while that delivery is active and only if the driver chose to share it.</li>
                <li>Drivers assigned to a job see the pickup and drop-off addresses, contact numbers and the job details. Drivers who are not approved see no jobs.</li>
                <li>Your name and reviews may be shown next to what you post.</li>
            </ul>

            <h3>Service providers who process information for us</h3>
            <Table
                head={['Provider', 'What for', 'Information involved']}
                rows={[
                    ['PayFast', 'Payments', 'Name, email, order reference and amount; you enter card/bank details with PayFast directly'],
                    ['Render', 'Hosts our server software', 'All data passing through the application'],
                    ['Aiven', 'Hosts our PostgreSQL database', 'All stored records described above'],
                    ['Vercel', 'Hosts the website you see', 'IP address and request details'],
                    ['Cloudinary', 'Stores and serves item and store photos', 'Images you upload; your IP when images load'],
                    ['Google', 'Sign in with Google', 'Your Google account email and name; Google may set its own cookies'],
                    ['Gmail (SMTP)', 'Sends our service emails', 'Your email address and the message'],
                    ['OpenStreetMap', 'Map tiles on the store map', 'Your IP address and the map area you view'],
                ]}
            />
            <p>
                Delivery is done by drivers registered on ConnSB. We do not currently pass your details to an outside
                courier company. If you tap a “directions” link, Google Maps opens and Google’s privacy policy applies.
            </p>

            <h3>Others</h3>
            <p>
                We may disclose information if the law requires it, to a court, regulator or the police, or to protect
                our rights or the safety of others. If ConnSB is ever sold or merged, your information may move to the
                new owner, who must keep protecting it.
            </p>

            <h2>6. Transfers outside South Africa</h2>
            <p>
                Our providers (Render, Aiven, Vercel, Cloudinary, Google, PayFast and Gmail) run cloud services that may
                store or process information in other countries. We have not confined your information to South African
                servers. When information is processed outside South Africa we rely on POPIA section 72: the provider is
                bound by law, binding rules or an agreement that gives a similar level of protection, or the transfer is
                needed to perform our agreement with you. By using ConnSB you accept these transfers.
            </p>

            <h2>7. How we protect it</h2>
            <p>What is in place today:</p>
            <ul>
                <li>The site and API are served over HTTPS.</li>
                <li>Passwords are stored as BCrypt hashes. One-time codes are stored hashed, expire, and are limited in attempts and resends.</li>
                <li>Signed-in requests use signed tokens, and each part of the API checks your role. Unlisted endpoints are blocked.</li>
                <li>Payments are verified with PayFast before an order is marked paid. Card details never reach us.</li>
                <li>Money-changing actions use database locking so two people cannot take the same item.</li>
                <li>Only drivers approved by an administrator can see delivery jobs and addresses.</li>
                <li>Real-email checks and email verification are required on the live site.</li>
            </ul>
            <p>
                What we do not have: formal security audits or penetration tests, two-factor sign-in, or separate encryption of
                individual database fields. No system is perfectly secure. If a breach could harm you, we will tell you and
                the Information Regulator as POPIA requires (section 22).
            </p>

            <h2>8. How long we keep it</h2>
            <p>
                We keep your information while your account is active. Order, payment, payout and dispute records are
                kept for as long as needed for accounting, tax and legal claims, generally up to five years after the
                transaction. There is no automatic clean-up job yet; we remove or de-identify information when asked or
                when we review the data.
            </p>

            <h2>9. Your rights</h2>
            <p>Under POPIA you may:</p>
            <ul>
                <li>ask whether we hold information about you, and ask for a copy;</li>
                <li>ask us to correct or delete information that is inaccurate, outdated or unlawfully held;</li>
                <li>object to us processing your information, or withdraw consent you gave;</li>
                <li>complain to the Information Regulator.</li>
            </ul>
            <p>
                You can already edit your saved addresses, store details, payout details and items yourself in the app.
                Everything else, including deleting your account, is by email to
                {' '}<a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. We will respond within 30 days. We may need to keep some
                records after deletion (section 8), and we will tell you what we kept and why. We may ask you to prove who
                you are first.
            </p>

            <h2>10. Children</h2>
            <p>
                ConnSB is for people aged {LEGAL.minimumAge} and over. We do not knowingly collect information from
                children. If you think a child has registered, please email us and we will remove the account.
            </p>

            <h2>11. Contact and complaints</h2>
            <p>
                Privacy questions and requests: {LEGAL.informationOfficer}, Information Officer, at
                {' '}<a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
            </p>
            <p>
                If we do not resolve your concern you may complain to the {LEGAL.regulatorName}:{' '}
                <a href={LEGAL.regulatorSite} target="_blank" rel="noreferrer">{LEGAL.regulatorSite}</a>,{' '}
                <a href={`mailto:${LEGAL.regulatorEmail}`}>{LEGAL.regulatorEmail}</a>.
            </p>

            <h2>12. Changes to this policy</h2>
            <p>
                We will change this policy when the platform changes. The “last updated” date at the top shows the
                current version. For significant changes we will notify signed-in users.
            </p>
        </LegalLayout>
    );
}
