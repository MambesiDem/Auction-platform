import LegalLayout, { Notice } from './LegalLayout';
import { LEGAL } from './legalConfig';

export default function Terms() {
    return (
        <LegalLayout
            title="Terms and Conditions"
            intro={
                <>
                    <p>
                        These terms are the agreement between you and {LEGAL.operator} (“{LEGAL.brand}”, “we”) for using the
                        {' '}{LEGAL.brand} website and services. By creating an account or using the platform you accept them.
                        Please also read our <a href="/privacy-policy">Privacy Policy</a> and <a href="/cookies">Cookie Policy</a>.
                    </p>
                    <Notice>
                        ConnSB is early-stage. Parts of the service (including live payments) may still be in testing, and
                        some rules below (for example time limits) may change as we learn. Changes are published here.
                    </Notice>
                </>
            }
        >
            <h2>1. About ConnSB</h2>
            <p>
                {LEGAL.brand} is an online marketplace in South Africa. Sellers list items for auction or for Buy Now.
                Buyers bid or buy. Drivers registered on the platform can deliver orders. Our details: {LEGAL.operator},
                {' '}{LEGAL.operatorStatus}; registration number: {LEGAL.registrationNumber}; based in Cape Town, South Africa;
                email: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
            </p>
            <p>
                We are a marketplace. Unless an order says otherwise, the contract of sale is between the buyer and the
                seller, not with {LEGAL.brand}. We provide the platform, the payment flow, delivery coordination and
                dispute handling.
            </p>

            <h2>2. Your account</h2>
            <ul>
                <li>You must be at least {LEGAL.minimumAge} years old and able to enter a binding contract.</li>
                <li>Give true information and keep it current. Use your own real email address. On the live site you must confirm it with a code we send you.</li>
                <li>Keep your password secret. You are responsible for what happens under your account. Tell us at once if you suspect misuse.</li>
                <li>One person may hold buyer and seller roles on the same account. Drivers have a separate driver account.</li>
                <li>We may suspend or ban accounts that break these terms, commit fraud, or put others at risk.</li>
            </ul>

            <h2>3. Selling</h2>
            <ul>
                <li>You may sell only what you are legally allowed to sell and that you own or have the right to sell. Listings must be accurate, with true descriptions, condition, price and photos.</li>
                <li>Prohibited items include anything illegal, stolen, counterfeit, dangerous or that infringes someone’s rights. We may remove listings at any time.</li>
                <li>
                    Sellers can ask to be verified. Verification (by name, registration details and contact number) shows
                    we reviewed the request; it is not a guarantee about the seller or their goods.
                </li>
                <li>You are responsible for your own tax, licensing and consumer-law obligations as a seller.</li>
                <li>Keep your payout bank details correct. We pay the account you give us.</li>
                <li>Prepare and hand over paid orders promptly. If you cannot fulfil an order, cancel it so the buyer can be refunded.</li>
            </ul>

            <h2>4. Auctions</h2>
            <ul>
                <li>A bid is a binding offer. You cannot withdraw it. The highest valid bid when the auction ends wins.</li>
                <li>
                    The winner must pay within the payment window shown on the order (currently 15 minutes).
                    If the winner does not pay, the seller may offer the item to the next bidder, reopen the auction or remove it.
                    A winner may be given up to three payment attempts.
                </li>
                <li>Repeatedly winning and not paying may lead to suspension.</li>
            </ul>

            <h2>5. Buy Now and the cart</h2>
            <ul>
                <li>Putting an item in the cart does not reserve it. When you start checkout for one store’s items we hold them for a short time (currently 10 minutes) so you can pay. If you do not pay in time they are released.</li>
                <li>A checkout covers items from one store. Each order has its own delivery price and its own payment.</li>
            </ul>

            <h2>6. Prices, fees and payment</h2>
            <ul>
                <li>Prices are in South African rand. The price of an order is shown before you pay: item price, delivery fee (if any) and any other charge.</li>
                <li>
                    Sellers pay ConnSB a commission on the item price (currently 8%), deducted from the seller’s proceeds.
                    Delivery fees are calculated by distance (a base amount for the first 5 km plus an amount per extra
                    kilometre, up to 50 km); ConnSB keeps a share (currently 10%) and the driver receives the rest. These
                    figures may change; the amounts for a given order are shown to you before you pay.
                </li>
                <li>
                    Payments are made through PayFast. We never see your full card or bank details. The platform may be
                    running in test mode while it launches; in test mode no real money moves.
                </li>
                <li>
                    After a successful payment we record the order as paid. We release the seller’s money after delivery is
                    confirmed (see section 8) and a short review period has passed. This review period is a safeguard
                    on our side. It is not an escrow or trust account, and it is not a guarantee from PayFast or any bank.
                </li>
            </ul>

            <h2>7. Delivery and collection</h2>
            <ul>
                <li>Items may be collected from the seller’s store or delivered by a ConnSB driver, depending on what the order offers.</li>
                <li>Give a correct delivery address and a number where you can be reached. Someone must be available to receive the item.</li>
                <li>
                    Each delivery has a code. The buyer gives the code to the driver (or, for collection, to the seller) on
                    handover. Only share it when you have the item in your hands. A confirmed handover is what makes an order
                    eligible for payout.
                </li>
                <li>Delivery times shown are estimates, not guarantees.</li>
                <li>Once a driver accepts, they may choose to share their live location with the buyer and seller until the delivery is confirmed. Drivers should keep it on, but it depends on their device and signal, so it may not always be available.</li>
            </ul>

            <h2>8. Problems, returns and refunds</h2>
            <ul>
                <li>
                    If an item is not as described, is damaged, or never arrives, the buyer can report a problem on the
                    order. Do this soon after delivery, before the review period ends.
                </li>
                <li>A report opens a case. The seller and ConnSB support can ask for details, authorise a return, approve a refund or reject the report. A buyer may appeal a rejection once through the same case.</li>
                <li>Returned items must be sent back as agreed in the case. Refunds go back to the original payment method through PayFast and may take some days to appear.</li>
                <li>Nothing here limits the rights you have under South African law, including the Consumer Protection Act 68 of 2008 and the Electronic Communications and Transactions Act 25 of 2002. For example, those laws may give a buyer extra rights to cancel or return goods bought online from a business, but they treat auctions differently. Which rights apply depends on who the seller is and how the sale was made.</li>
            </ul>

            <h2>9. Conduct</h2>
            <p>You agree not to:</p>
            <ul>
                <li>manipulate bids or prices, shill bid, or collude with others;</li>
                <li>take payment or deals off the platform to avoid fees on a sale that began here;</li>
                <li>post false reviews, abusive or illegal messages, or harass anyone;</li>
                <li>use the platform to commit fraud, or to attack, scrape or overload it;</li>
                <li>share your account or sign up using someone else’s email address.</li>
            </ul>

            <h2>10. Reviews and messages</h2>
            <p>
                Reviews must be honest and based on a real order. You grant us a non-exclusive licence to display the
                content you post (listings, photos, reviews) on the platform. You keep your ownership of it, and you
                confirm you have the right to post it.
            </p>

            <h2>11. Drivers</h2>
            <p>
                Drivers use the platform to accept delivery jobs and are paid the driver share of the delivery fee. Drivers
                are independent and are not employees of {LEGAL.brand}. They must follow traffic and other laws and look
                after the goods they carry.
            </p>

            <h2>12. Our responsibility</h2>
            <ul>
                <li>We work to keep the platform available and accurate, but we cannot promise it will always run without errors or interruptions.</li>
                <li>We are not the seller of items listed by sellers and do not check every listing. We are not responsible for the quality, safety or legality of those items beyond the dispute process above.</li>
                <li>To the extent the law allows, we are not liable for indirect or consequential loss, or for losses caused by other users, by events outside our control (for example load-shedding or network failures) or by third-party providers.</li>
                <li>Nothing in these terms excludes liability that cannot lawfully be excluded, such as for gross negligence or fraud.</li>
            </ul>

            <h2>13. Privacy</h2>
            <p>
                How we handle personal information is explained in the <a href="/privacy-policy">Privacy Policy</a>.
            </p>

            <h2>14. Ending your account</h2>
            <p>
                You may stop using ConnSB at any time. To delete your account, email us (there is not yet a delete button).
                Open orders, payments and disputes must be settled first. We may suspend or close accounts that break
                these terms. Sections that by their nature should survive (payments owed, records we must keep,
                liability) continue after the account ends.
            </p>

            <h2>15. Changes</h2>
            <p>
                We may update these terms. The date at the top shows the current version. If you keep using the platform
                after a change, you accept the new terms. For significant changes we will notify signed-in users.
            </p>

            <h2>16. Law and disputes</h2>
            <p>
                South African law governs these terms. If we cannot sort out a disagreement by talking, either of us may
                take it to a competent South African court. Consumers may also complain to the National Consumer Commission
                or the relevant ombud.
            </p>

            <h2>17. Contact</h2>
            <p>
                {LEGAL.operator}. Email: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
            </p>
        </LegalLayout>
    );
}
