import { useAuth } from '../../context/AuthContext';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import styles from './ItemPages.module.css';

// The page frame shared by the item page and the seller page.
export default function ItemShell({ children }) {
    const { user } = useAuth();

    return (
        <div className={styles.layout}>
            <Sidebar role={user?.role} />
            <div className={styles.main}>
                <TopBar />
                <div className={styles.content}>
                    {children}
                    <Footer />
                    <div style={{ height: '72px' }} />
                </div>
            </div>
            <BottomNav role={user?.role} />
        </div>
    );
}