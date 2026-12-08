import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
    const { user } = useAuth();
    const location = useLocation();

    // Not logged in: send to login, and come back here afterwards
    if (!user) {
        return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
    }

    // Logged in but wrong role: send to their own dashboard
    if (allowedRoles && !allowedRoles.includes(user.role)) {
        return <Navigate to={getDashboardPath(user.role)} replace />;
    }

    return children;
}

function getDashboardPath(role) {
    switch (role) {
        case 'BUYER':  return '/buyer/dashboard';
        case 'SELLER': return '/seller/dashboard';
        case 'DRIVER': return '/driver/dashboard';
        case 'ADMIN':  return '/admin/dashboard';
        default:       return '/login';
    }
}
