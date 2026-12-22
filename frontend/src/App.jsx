import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import ShopRoute from './components/ShopRoute';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import Login from './pages/Login';
import PaymentPage    from './pages/buyer/PaymentPage';
import PaymentSuccess from './pages/buyer/PaymentSuccess';
import PaymentCancel  from './pages/buyer/PaymentCancel';
import BuyerHome from './pages/buyer/BuyerHome';
import BuyerBrowse from './pages/buyer/BuyerBrowse';
import BuyerBids from './pages/buyer/BuyerBids';
import BuyerOrders from './pages/buyer/BuyerOrders';
import BuyerProfile from './pages/buyer/BuyerProfile';
import BuyerWatchlist from './pages/buyer/BuyerWatchlist';
import BuyerMessages from './pages/buyer/BuyerMessages';
import AuctionDetail from './pages/buyer/AuctionDetail';
import BuyNowDetail from './pages/buyer/BuyNowDetail';
import SellerPublicPage from './pages/buyer/SellerPublicPage';
import SellerHome from './pages/seller/SellerHome';
import SellerItems from './pages/seller/SellerItems';
import SellerSales from './pages/seller/SellerSales';
import SellerFinances from './pages/seller/SellerFinances';
import SellerInventory from './pages/seller/SellerInventory';
import SellerStorage from './pages/seller/SellerStorage';
import SellerTeam from './pages/seller/SellerTeam';
import SellerReceiveStock from './pages/seller/SellerReceiveStock';
import SellerBranches from './pages/seller/SellerBranches';
import SellerOrders from './pages/seller/SellerOrders';
import SellerAnalytics from './pages/seller/SellerAnalytics';
import DriverHome from './pages/driver/DriverHome';
import DriverJobs from './pages/driver/DriverJobs';
import DriverDeliveries from './pages/driver/DriverDeliveries';
import DriverSoon from './pages/driver/DriverSoon';
import DriverEarnings from './pages/driver/DriverEarnings';
import DriverProfile from './pages/driver/DriverProfile';
import SellerProfilePage from './pages/seller/SellerProfilePage';
import BuyerAddresses from './pages/buyer/BuyerAddresses';
import StartSelling from './pages/buyer/StartSelling';
import StoresDirectory from './pages/buyer/StoresDirectory';

// Buyers and sellers can both use the shop.
const SHOPPERS = ['BUYER', 'SELLER'];

const StoreMap = lazy(() => import('./pages/buyer/StoreMap'));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy'));
const Terms = lazy(() => import('./pages/legal/Terms'));
const CookiePolicy = lazy(() => import('./pages/legal/CookiePolicy'));
// const BuyerDashboard = lazy(() => import('./pages/buyer/BuyerDashboard'));
//const SellerDashboard = lazy(() => import('./pages/seller/SellerDashboard'));
//const DriverDashboard = lazy(() => import('./pages/driver/DriverDashboard'));
// Old links to /buyer/browse keep working and land on Home with the same search.
function BrowseToHome() {
    const { search } = useLocation();
    return <Navigate to={`/${search}`} replace />;
}

const BuyerCart = lazy(() => import('./pages/buyer/BuyerCart'));
const AdminDashboard  = lazy(() => import('./pages/admin/AdminDashboard'));

export default function App() {
    return (
        <AuthProvider>
            <CartProvider>
            <BrowserRouter>
                <Suspense fallback={
                    <div style={{ padding: '48px', textAlign: 'center', fontSize: '14px', color: '#6b7280' }}>
                        Loading...
                    </div>
                }>
                    <Routes>

                        {/* The storefront is the home page for everyone */}
                        <Route path="/" element={
                            <ShopRoute>
                                <BuyerBrowse />
                            </ShopRoute>
                        } />

                        {/* Guest only — logged in users are redirected away */}
                        <Route path="/register" element={
                            <GuestRoute><Register /></GuestRoute>
                        } />
                        {/* Legal pages: open to everyone, signed in or not */}
                        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                        <Route path="/terms" element={<Terms />} />
                        <Route path="/cookies" element={<CookiePolicy />} />

                        <Route path="/login" element={
                            <GuestRoute><Login /></GuestRoute>
                        } />
                        <Route path="/verify-email" element={
                            <GuestRoute><VerifyEmail /></GuestRoute>
                        } />
                        <Route path="/forgot-password" element={
                            <GuestRoute><ForgotPassword /></GuestRoute>
                        } />

                        {/* Buyer only */}
                        <Route path="/buyer/dashboard" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerHome />
                            </ProtectedRoute>
                        } />

                        <Route path="/buyer/browse" element={<BrowseToHome />} />

                        {/* An auction item page, a Buy Now item page, and a seller's public profile */}
                        <Route path="/buyer/auction/:id" element={
                            <ShopRoute>
                                <AuctionDetail />
                            </ShopRoute>
                        } />
                        <Route path="/buyer/item/:id" element={
                            <ShopRoute>
                                <BuyNowDetail />
                            </ShopRoute>
                        } />
                        <Route path="/buyer/seller/:slug" element={
                            <ShopRoute>
                                <SellerPublicPage />
                            </ShopRoute>
                        } />

                        <Route path="/buyer/cart" element={
                            <ShopRoute>
                                <BuyerCart />
                            </ShopRoute>
                        } />

                        <Route path="/buyer/map" element={
                            <ShopRoute>
                                <StoreMap />
                            </ShopRoute>
                        } />

                        <Route path="/buyer/stores" element={
                            <ShopRoute>
                                <StoresDirectory />
                            </ShopRoute>
                        } />

                        <Route path="/buyer/bids" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerBids />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/watchlist" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerWatchlist />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/orders" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerOrders />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/messages" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerMessages />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/profile" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerProfile />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/settings" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerHome />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/payments" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerHome />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/searches" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerHome />
                            </ProtectedRoute>
                        } />
                        <Route path="/buyer/addresses" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <BuyerAddresses />
                            </ProtectedRoute>
                        } />

                        {/* A buyer opens a seller profile */}
                        <Route path="/buyer/start-selling" element={
                            <ProtectedRoute allowedRoles={['BUYER']}>
                                <StartSelling />
                            </ProtectedRoute>
                        } />

                        {/* Seller only */}
                        <Route path="/seller/dashboard" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerHome />
                            </ProtectedRoute>
                        } />

                        <Route path="/seller/receive-stock" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerReceiveStock />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/inventory" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerInventory />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/storage" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerStorage />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/team" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerTeam />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/finances" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerFinances />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/sales" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerSales />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/items" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerItems />
                            </ProtectedRoute>
                        } />
                        {/* Old addresses keep working */}
                        <Route path="/seller/products" element={<Navigate to="/seller/items?tab=buynow" replace />} />
                        <Route path="/seller/listings" element={<Navigate to="/seller/items?tab=auctions" replace />} />
                        <Route path="/seller/branches" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerBranches />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/orders" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerOrders />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/analytics" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerAnalytics />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/store-preview/:slug" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerPublicPage preview />
                            </ProtectedRoute>
                        } />
                        <Route path="/seller/profile" element={
                            <ProtectedRoute allowedRoles={['SELLER']}>
                                <SellerProfilePage />
                            </ProtectedRoute>
                        } />
                        {/* These pages do not exist yet, so they go to the Overview */}
                        <Route path="/seller/settings" element={<Navigate to="/seller/dashboard" replace />} />
                        <Route path="/seller/payments" element={<Navigate to="/seller/dashboard" replace />} />
                        <Route path="/seller/messages" element={<Navigate to="/seller/dashboard" replace />} />

                        {/* Driver only */}
                        <Route path="/driver/dashboard" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverHome />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/jobs" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverJobs />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/deliveries" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverDeliveries />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/earnings" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverEarnings />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/profile" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverProfile />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/account" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <BuyerProfile />
                            </ProtectedRoute>
                        } />
                        <Route path="/driver/settings" element={
                            <ProtectedRoute allowedRoles={['DRIVER']}>
                                <DriverSoon
                                    title="Settings"
                                    text="Account settings are coming. You can change your name and password under Profile."
                                />
                            </ProtectedRoute>
                        } />

                        {/* Admin only */}
                        <Route path="/admin/dashboard" element={
                            <ProtectedRoute allowedRoles={['ADMIN']}>
                                <AdminDashboard />
                            </ProtectedRoute>
                        } />

                        <Route path="/payment/:auctionId" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <PaymentPage />
                            </ProtectedRoute>
                        } />
                        <Route path="/payment/success" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <PaymentSuccess />
                            </ProtectedRoute>
                        } />
                        <Route path="/payment/cancel" element={
                            <ProtectedRoute allowedRoles={SHOPPERS}>
                                <PaymentCancel />
                            </ProtectedRoute>
                        } />

                        {/* Catch all, send unknown routes to the storefront */}
                        <Route path="*" element={<Navigate to="/" replace />} />

                    </Routes>
                </Suspense>
            </BrowserRouter>
            </CartProvider>
        </AuthProvider>
    );
}