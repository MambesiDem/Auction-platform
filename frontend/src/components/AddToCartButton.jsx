import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';

/**
 * Adds one more of an item to the cart. Nothing is reserved. Briefly says it worked and
 * offers the cart. Stops at the stock that is on sale.
 */
export default function AddToCartButton({ listingId, stock, quantity = 1, className, disabledClassName, onAdded }) {
    const { add, qtyOf } = useCart();
    const navigate = useNavigate();
    const [justAdded, setJustAdded] = useState(false);
    const timer = useRef(null);

    useEffect(() => () => clearTimeout(timer.current), []);

    const soldOut = stock < 1;
    const inCart = qtyOf(listingId);
    const atMax = !soldOut && inCart >= stock;

    const handleClick = () => {
        if (justAdded) {
            navigate('/buyer/cart');
            return;
        }
        const room = stock - inCart;
        if (room < 1) return;
        add(listingId, Math.min(quantity, room));
        onAdded?.();
        setJustAdded(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setJustAdded(false), 2500);
    };

    const label = soldOut
        ? 'Sold out'
        : justAdded
            ? 'Added · View cart'
            : atMax
                ? 'All in your cart'
                : 'Add to cart';

    return (
        <button
            type="button"
            className={`${className || ''} ${soldOut || (atMax && !justAdded) ? (disabledClassName || '') : ''}`}
            disabled={soldOut || (atMax && !justAdded)}
            onClick={handleClick}
        >
            {label}
        </button>
    );
}
