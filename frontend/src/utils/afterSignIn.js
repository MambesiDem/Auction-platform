// Where a person goes after signing in, whichever way they signed in.
export function goAfterSignIn(navigate, userData, from) {
    // Back to the page they were on, if they came from the storefront.
    if (from && (userData.role === 'BUYER' || userData.role === 'SELLER')) {
        navigate(from, { replace: true });
        return;
    }

    switch (userData.role) {
        case 'SELLER': navigate('/seller/dashboard'); break;
        case 'BUYER':  navigate('/');  break;
        case 'DRIVER': navigate('/driver/dashboard'); break;
        case 'ADMIN':  navigate('/admin/dashboard');  break;
        default:       navigate('/');
    }
}
