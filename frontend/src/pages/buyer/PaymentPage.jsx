import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import OrderDelivery from '../../components/OrderDelivery';
import ItemShell from './ItemShell';

const rand = (value) =>
    `R${Number(value).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export default function PaymentPage() {
    const { auctionId } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [order, setOrder] = useState(null);
    const [quote, setQuote] = useState(null);

    useEffect(() => {
        axiosInstance.get(`/api/auctions/${auctionId}`)
            .then(r => setOrder(r.data))
            .catch(e => setError(e.response?.data?.message || 'Cannot load this order.'));
    }, [auctionId]);

    // The delivery picker reports the delivery price whenever it changes.
    const handleQuote = useCallback((orderId, result) => setQuote(result), []);

    const handlePay = async () => {
        try {
            setLoading(true);
            setError('');
            const response = await axiosInstance.post(`/api/payments/initiate/${auctionId}`);
            const target = typeof response.data === 'string' ? response.data.trim() : '';
            if (!/^https:\/\//i.test(target)) {
                throw new Error('Unexpected payment response');
            }
            // Redirect to PayFast
            window.location.href = target;
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to initiate payment.');
            setLoading(false);
        }
    };

    const canPay = Boolean(order?.canPay);
    const deliveryReady = Boolean(quote?.available);
    const itemPrice = order ? Number(order.currentPrice) : 0;
    const total = deliveryReady ? itemPrice + Number(quote.price) : null;

    return (
        <ItemShell>
            <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0 24px' }}>
                <div style={{
                    background: '#fff', border: '0.5px solid #e5e7eb',
                    borderRadius: '12px', padding: '32px 28px',
                    width: '100%', maxWidth: '460px'
                }}>
                    <p style={{ fontSize: '20px', fontWeight: '500', marginBottom: '8px' }}>
                        Complete your payment
                    </p>
                    <p style={{ fontSize: '13px', color: '#6b7280', marginBottom: '24px' }}>
                        Choose where to deliver, then you will be redirected to PayFast to pay securely.
                        Payment confirmation, delivery and seller payout are separate events.
                    </p>

                    {error && (
                        <div style={{
                            background: '#fef2f2', border: '0.5px solid #fca5a5',
                            borderRadius: '8px', padding: '10px 14px',
                            fontSize: '13px', color: '#b91c1c', marginBottom: '16px'
                        }}>
                            {error}
                        </div>
                    )}

                    {order && (
                        <p style={{ fontSize: '14px', marginBottom: '16px' }}>
                            <strong>{order.title}: {rand(itemPrice)}</strong>
                            <br />
                            <span style={{ fontSize: '13px', color: '#6b7280' }}>
                                {canPay
                                    ? 'This order is eligible for payment.'
                                    : `Payment is unavailable: ${(order.paymentEligibility || 'CHECK_ORDER').replaceAll('_', ' ').toLowerCase()}.`}
                            </span>
                        </p>
                    )}

                    {canPay && order.orderId && (
                        <OrderDelivery
                            orderId={order.orderId}
                            itemTotal={itemPrice}
                            onQuote={handleQuote}
                        />
                    )}

                    {total != null && (
                        <p style={{
                            display: 'flex', justifyContent: 'space-between',
                            fontSize: '15px', fontWeight: '600', margin: '16px 0'
                        }}>
                            <span>Total to pay</span>
                            <span>{rand(total)}</span>
                        </p>
                    )}

                    <div style={{
                        background: '#f3f4f6', borderRadius: '8px',
                        padding: '14px 16px', margin: '16px 0 20px'
                    }}>
                        <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>
                            Payment and order tracking
                        </p>
                        <p style={{ fontSize: '13px', color: '#1a1a1a' }}>
                            A problem report is reviewed before a refund is requested. Refund and payout completion are shown only after provider confirmation.
                        </p>
                    </div>

                    <button
                        onClick={handlePay}
                        disabled={loading || !canPay || !deliveryReady}
                        style={{
                            width: '100%', height: '40px',
                            background: loading || !canPay || !deliveryReady ? '#93c5fd' : '#185FA5',
                            color: '#fff', border: 'none',
                            borderRadius: '8px', fontSize: '14px',
                            fontWeight: '500',
                            cursor: loading || !canPay || !deliveryReady ? 'not-allowed' : 'pointer'
                        }}
                    >
                        {loading ? 'Redirecting to PayFast...' : 'Pay with PayFast'}
                    </button>

                    {canPay && !deliveryReady && (
                        <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px', textAlign: 'center' }}>
                            Choose a delivery address to continue.
                        </p>
                    )}

                    <button
                        onClick={() => navigate('/buyer/dashboard')}
                        style={{
                            width: '100%', height: '40px', marginTop: '10px',
                            background: 'transparent', border: '0.5px solid #d1d5db',
                            borderRadius: '8px', fontSize: '13px',
                            color: '#6b7280', cursor: 'pointer'
                        }}
                    >
                        Back to dashboard
                    </button>
                </div>
            </div>
        </ItemShell>
    );
}