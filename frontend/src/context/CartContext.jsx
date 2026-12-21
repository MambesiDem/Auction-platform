import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

// The cart lives in this browser, one per signed-in person, and holds nothing back. Items are
// only reserved when a store's items are checked out.
const PREFIX = 'connsb-cart:';
const MAX_QTY = 1000;

const CartContext = createContext(null);

function read(key) {
    try {
        const parsed = JSON.parse(localStorage.getItem(key));
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(i => i && typeof i.id === 'string' && Number.isInteger(i.qty) && i.qty > 0);
    } catch (e) {
        return [];
    }
}

function write(key, items) {
    try {
        localStorage.setItem(key, JSON.stringify(items));
    } catch (e) { /* storage full or blocked: the cart still works until the page closes */ }
}

function merge(first, second) {
    const byId = new Map();
    [...first, ...second].forEach(i => {
        const have = byId.get(i.id);
        byId.set(i.id, { id: i.id, qty: Math.min(MAX_QTY, (have ? have.qty : 0) + i.qty) });
    });
    return Array.from(byId.values());
}

export function CartProvider({ children }) {
    const { user } = useAuth();
    const owner = user?.email || 'guest';
    const key = PREFIX + owner;
    const [items, setItems] = useState(() => read(key));

    // Switching person loads their cart. Signing in brings the visitor's cart along.
    useEffect(() => {
        if (owner === 'guest') {
            setItems(read(PREFIX + 'guest'));
            return;
        }
        const guest = read(PREFIX + 'guest');
        const mine = read(key);
        if (guest.length > 0) {
            const combined = merge(mine, guest);
            write(key, combined);
            try { localStorage.removeItem(PREFIX + 'guest'); } catch (e) { /* ignore */ }
            setItems(combined);
        } else {
            setItems(mine);
        }
    }, [owner, key]);

    const update = useCallback(change => {
        setItems(current => {
            const next = change(current);
            write(key, next);
            return next;
        });
    }, [key]);

    const add = useCallback((id, qty = 1) => {
        update(current => merge(current, [{ id, qty }]));
    }, [update]);

    const setQty = useCallback((id, qty) => {
        update(current => (qty < 1
            ? current.filter(i => i.id !== id)
            : current.map(i => (i.id === id ? { ...i, qty: Math.min(qty, MAX_QTY) } : i))));
    }, [update]);

    const remove = useCallback(ids => {
        const gone = new Set(Array.isArray(ids) ? ids : [ids]);
        update(current => current.filter(i => !gone.has(i.id)));
    }, [update]);

    const count = useMemo(() => items.reduce((sum, i) => sum + i.qty, 0), [items]);
    const qtyOf = useCallback(id => items.find(i => i.id === id)?.qty || 0, [items]);

    const value = useMemo(
        () => ({ items, count, add, setQty, remove, qtyOf }),
        [items, count, add, setQty, remove, qtyOf]
    );

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
    return useContext(CartContext);
}
