import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Visitors can look around freely. When one tries to act (bid, buy, save), this sends
// them to sign in and brings them back to the same page afterwards.
// Usage: if (!requireLogin()) return;
export default function useLoginGate() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    return useCallback(() => {
        if (user) return true;
        navigate('/login', { state: { from: `${location.pathname}${location.search}` } });
        return false;
    }, [user, navigate, location.pathname, location.search]);
}
