import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import styles from './DriverProfile.module.css';

// Tells a driver who is not yet approved why the job board is empty, and what to do next.
export default function ApprovalBanner() {
    const [profile, setProfile] = useState(null);

    useEffect(() => {
        let stopped = false;
        axiosInstance.get('/api/driver/profile')
            .then(res => { if (!stopped) setProfile(res.data); })
            .catch(() => {});
        return () => { stopped = true; };
    }, []);

    if (!profile || profile.status === 'APPROVED') return null;

    const copy = {
        NONE: ['Finish your driver profile', 'Tell us about your vehicle and where you deliver. An administrator approves you before you can take jobs.', 'Complete profile'],
        PENDING: ['Waiting for approval', 'Your details were sent. You will get an email when an administrator has checked them. You can update them meanwhile.', 'View my details'],
        REJECTED: ['Your application needs changes', profile.reviewNote || 'Please check your details and send them again.', 'Fix and resend'],
        SUSPENDED: ['Your driver account is suspended', profile.reviewNote || 'Contact support if you think this is a mistake.', 'View details'],
    }[profile.status] || [];

    const tone = { NONE: styles.none, PENDING: styles.pending, REJECTED: styles.rejected, SUSPENDED: styles.suspended }[profile.status];

    return (
        <div className={`${styles.status} ${tone} ${styles.banner}`}>
            <div>
                <span className={styles.statusTitle}>{copy[0]}</span>
                {copy[1]}
            </div>
            <Link to="/driver/profile" className={styles.link}>{copy[2]}</Link>
        </div>
    );
}
