import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// The storefront: open to visitors, buyers and sellers.
// Drivers and admins have their own workspace and are sent there.
export default function ShopRoute({ children }) {
    const { user } = useAuth();

    if (!user || user.role === 'BUYER' || user.role === 'SELLER') {
        return children;
    }

    return <Navigate to={user.role === 'ADMIN' ? '/admin/dashboard' : '/driver/dashboard'} replace />;
}
