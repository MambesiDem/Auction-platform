import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import TopBar from './TopBar';

// The frame around every seller page: menu, top bar and phone navigation.
// A page shown inside another seller page (embedded) leaves the frame to its host.
export default function SellerShell({ embedded = false, layoutClass, mainClass, children }) {
    if (embedded) return <>{children}</>;
    return (
        <div className={layoutClass}>
            <Sidebar role="SELLER" />
            <div className={mainClass}>
                <TopBar />
                {children}
            </div>
            <BottomNav role="SELLER" />
        </div>
    );
}
