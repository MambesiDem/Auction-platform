import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import Sidebar from '../../components/Sidebar';
import BottomNav from '../../components/BottomNav';
import TopBar from '../../components/TopBar';
import styles from './SellerProfilePage.module.css';
import SellerLocations from '../../components/SellerLocations';
import ImagePicker from '../../components/ImagePicker';
import { uploadToCloudinary, UploadError } from '../../utils/uploadToCloudinary';

import Icon from '../../components/Icon';
import PayoutDetailsCard from '../../components/PayoutDetailsCard';
import VerificationCard from '../../components/VerificationCard';
const SELLER_TYPES = [
    {
        value: 'INDIVIDUAL',
        title: 'Individual',
        text: 'You sell your own items, second-hand goods or things you make.',
    },
    {
        value: 'INFORMAL_BUSINESS',
        title: 'Small or informal business',
        text: 'A stall, home business or independent trader. Registration is not required.',
    },
    {
        value: 'REGISTERED_BUSINESS',
        title: 'Registered business',
        text: 'A company or registered trader with its own trading name.',
    },
];

// The verification level each type needs before a seller can switch to it.
const REQUIRED_LEVEL = { INDIVIDUAL: 0, INFORMAL_BUSINESS: 1, REGISTERED_BUSINESS: 2 };
const REQUIRED_HINT = {
    1: 'Verify your identity to unlock this.',
    2: 'Verify your business to unlock this.',
};

const TYPE_LABELS = Object.fromEntries(
    SELLER_TYPES.map(type => [type.value, type.title])
);

const ROLE_LABELS = {
    OWNER: 'Owner',
    ADMINISTRATOR: 'Administrator',
    STORE_MANAGER: 'Store manager',
    SALES: 'Sales',
    VIEWER: 'Viewer',
};

const EDIT_ROLES = ['OWNER', 'ADMINISTRATOR'];

function ProfileCard({ profile, onSaved, onNotice }) {
    const [displayName, setDisplayName] = useState(profile.displayName);
    const [sellerType, setSellerType] = useState(profile.sellerType);
    const [tagline, setTagline] = useState(profile.tagline || '');
    const [about, setAbout] = useState(profile.about || '');
    const [logoUrl, setLogoUrl] = useState(profile.logoUrl || '');
    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [saving, setSaving] = useState(false);

    const canEdit = EDIT_ROLES.includes(profile.memberRole);
    const changed =
        displayName.trim() !== profile.displayName ||
        sellerType !== profile.sellerType ||
        tagline.trim() !== (profile.tagline || '') ||
        about.trim() !== (profile.about || '') ||
        logoUrl !== (profile.logoUrl || '');
    const nameValid = displayName.trim().length >= 2;

    const handleSave = async (event) => {
        event.preventDefault();
        if (!canEdit || !changed || !nameValid || saving || uploadingLogo) return;

        setSaving(true);

        try {
            const response = await axiosInstance.put(
                `/api/seller-profiles/${profile.id}`,
                {
                    displayName: displayName.trim(),
                    sellerType,
                    tagline: tagline.trim(),
                    about: about.trim(),
                    logoUrl,
                }
            );

            onSaved(response.data);
            onNotice({ type: 'success', text: 'Your seller profile has been updated.' });
        } catch (err) {
            onNotice({
                type: 'error',
                text: err.response?.data?.message ||
                    'Could not save your profile. Please try again.',
            });
        } finally {
            setSaving(false);
        }
    };

    // The logo is uploaded as soon as it is chosen, and saved with the other changes.
    const handleLogoPicked = async (file) => {
        setUploadingLogo(true);
        try {
            setLogoUrl(await uploadToCloudinary(file));
        } catch (err) {
            onNotice({
                type: 'error',
                text: err instanceof UploadError ? err.message : 'The logo could not be uploaded. Please try again.',
            });
        } finally {
            setUploadingLogo(false);
        }
    };

    return (
        <form className={styles.card} onSubmit={handleSave}>
            <div className={styles.cardHead}>
                <div className={styles.avatar} aria-hidden="true">
                    {logoUrl ? (
                        <img src={logoUrl} alt="" className={styles.logoImg} />
                    ) : (
                        profile.displayName?.[0]?.toUpperCase() || 'S'
                    )}
                </div>

                <div className={styles.headInfo}>
                    <h2 className={styles.profileName}>{profile.displayName}</h2>
                    <div className={styles.chips}>
                        <span className={`${styles.chip} ${styles.chipNavy}`}>
                            {TYPE_LABELS[profile.sellerType] || profile.sellerType}
                        </span>
                        <span className={`${styles.chip} ${profile.verificationLevel > 0 ? '' : styles.chipAmber}`}>
                            {profile.verificationLevel > 0
                                ? `Verified · level ${profile.verificationLevel}`
                                : 'Not verified yet'}
                        </span>
                        <span className={styles.chip}>
                            Your role: {ROLE_LABELS[profile.memberRole] || profile.memberRole}
                        </span>
                    </div>
                </div>
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor={`name-${profile.id}`}>
                    Name shown to buyers
                </label>
                <input
                    id={`name-${profile.id}`}
                    className={styles.input}
                    value={displayName}
                    onChange={event => setDisplayName(event.target.value)}
                    maxLength={150}
                    disabled={!canEdit || saving}
                />
            </div>

            <div className={styles.field}>
                <span className={styles.label}>How you sell</span>

                <div className={styles.typeGrid} role="radiogroup" aria-label="Seller type">
                    {SELLER_TYPES.map(option => {
                        const needed = REQUIRED_LEVEL[option.value];
                        const locked = option.value !== profile.sellerType
                            && (profile.verificationLevel || 0) < needed;
                        return (
                        <label
                            key={option.value}
                            className={`${styles.typeOption} ${
                                sellerType === option.value ? styles.typeOptionActive : ''
                            }`}
                        >
                            <input
                                type="radio"
                                name={`type-${profile.id}`}
                                value={option.value}
                                checked={sellerType === option.value}
                                onChange={() => setSellerType(option.value)}
                                disabled={!canEdit || saving || locked}
                            />
                            <span>
                                <span className={styles.typeTitle}>{option.title}</span>
                                <span className={styles.typeText}>
                                    {option.text}
                                    {locked && ` ${REQUIRED_HINT[needed]}`}
                                </span>
                            </span>
                        </label>
                        );
                    })}
                </div>
            </div>

            <div className={styles.field}>
                <span className={styles.label}>Logo (optional)</span>
                <div className={styles.logoRow}>
                    <div className={styles.logoBox}>
                        {logoUrl ? (
                            <img src={logoUrl} alt="Your logo" className={styles.logoImg} />
                        ) : (
                            <span className={styles.logoEmpty}>No logo</span>
                        )}
                    </div>
                    {canEdit && (
                        <div className={styles.logoActions}>
                            <ImagePicker
                                onPick={handleLogoPicked}
                                onError={text => onNotice({ type: 'error', text })}
                                disabled={saving || uploadingLogo}
                                maxEdge={512}
                                keepTransparency
                                chooseLabel={logoUrl ? 'Change logo' : 'Add logo'}
                                takeLabel="Take photo"
                            />
                            {logoUrl && (
                                <button type="button" className={styles.logoRemove}
                                        onClick={() => setLogoUrl('')} disabled={saving || uploadingLogo}>
                                    Remove logo
                                </button>
                            )}
                            {uploadingLogo && <span className={styles.note}>Uploading logo...</span>}
                        </div>
                    )}
                </div>
                <span className={styles.note}>
                    A square picture works best. Your logo is saved when you press Save changes.
                </span>
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor={`tagline-${profile.id}`}>
                    Tagline
                </label>
                <input
                    id={`tagline-${profile.id}`}
                    className={styles.input}
                    value={tagline}
                    onChange={event => setTagline(event.target.value)}
                    maxLength={120}
                    placeholder="One line about what you sell"
                    disabled={!canEdit || saving}
                />
            </div>

            <div className={styles.field}>
                <label className={styles.label} htmlFor={`about-${profile.id}`}>
                    About your store
                </label>
                <textarea
                    id={`about-${profile.id}`}
                    className={`${styles.input} ${styles.textarea}`}
                    value={about}
                    onChange={event => setAbout(event.target.value)}
                    maxLength={1000}
                    rows={5}
                    placeholder="Tell buyers who you are, what you sell and how you work"
                    disabled={!canEdit || saving}
                />
                <span className={styles.counter}>{about.length} / 1000</span>
            </div>

            <div className={styles.field}>
                <span className={styles.label}>Preview</span>
                <div className={styles.preview}>
                    <div className={styles.previewAvatar} aria-hidden="true">
                        {logoUrl ? (
                            <img src={logoUrl} alt="" className={styles.logoImg} />
                        ) : (
                            (displayName.trim()[0] || 'S').toUpperCase()
                        )}
                    </div>
                    <div className={styles.previewBody}>
                        <p className={styles.previewName}>{displayName.trim() || 'Your store name'}</p>
                        <p className={styles.previewType}>{TYPE_LABELS[sellerType] || 'Seller'}</p>
                        {tagline.trim() && <p className={styles.previewTagline}>{tagline.trim()}</p>}
                        {about.trim() && <p className={styles.previewAbout}>{about.trim()}</p>}
                    </div>
                </div>
                <Link
                    className={styles.viewLink}
                    to={`/seller/store-preview/${profile.slug}`}
                    target="_blank"
                    rel="noreferrer"
                >
                    <Icon name="eye" size={14} /> Preview your public page
                </Link>
                <span className={styles.note}>
                    The box above shows unsaved changes. The preview page shows your store exactly as buyers
                    see it, with what you last saved. It opens in a new tab and cannot be used or changed.
                </span>
            </div>

            <div className={styles.field}>
                <span className={styles.label}>Profile handle</span>
                <span className={styles.readOnly}>{profile.slug}</span>
            </div>

            {canEdit ? (
                <div className={styles.actions}>
                    <button
                        type="submit"
                        className={styles.saveBtn}
                        disabled={!changed || !nameValid || saving || uploadingLogo}
                    >
                        {saving ? 'Saving...' : 'Save changes'}
                    </button>
                </div>
            ) : (
                <p className={styles.note}>
                    Only an owner or administrator can edit this profile.
                </p>
            )}
        </form>
    );
}

export default function SellerProfilePage() {
    const { user } = useAuth();
    const [profiles, setProfiles] = useState([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState(null);

    const load = useCallback(async () => {
        try {
            const response = await axiosInstance.get('/api/seller-profiles/mine');
            setProfiles(response.data);
        } catch (err) {
            setNotice({
                type: 'error',
                text: 'Could not load your seller profile. Please try again.',
            });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const handleSaved = (updated) => {
        setProfiles(current =>
            current.map(profile => (profile.id === updated.id ? updated : profile))
        );
    };

    return (
        <div className={styles.layout}>
            <Sidebar role={user?.role} />

            <div className={styles.main}>
                <TopBar />

                <div className={styles.content}>
                    <div className={styles.pageHeader}>
                        <h1 className={styles.pageTitle}>Seller profile</h1>
                        <p className={styles.pageSubtitle}>
                            How buyers see you on ConnSB
                        </p>
                    </div>

                    {notice && (
                        <div
                            className={`${styles.notice} ${
                                notice.type === 'error' ? styles.noticeError : styles.noticeSuccess
                            }`}
                            role="status"
                        >
                            <span>{notice.text}</span>
                            <button
                                type="button"
                                className={styles.noticeClose}
                                aria-label="Dismiss message"
                                onClick={() => setNotice(null)}
                            >
                                <Icon name="close" size={14} />
                            </button>
                        </div>
                    )}

                    {loading ? (
                        <div className={styles.loading}>Loading your profile...</div>
                    ) : profiles.length === 0 ? (
                        <div className={styles.empty}>
                            No seller profile found for this account.
                        </div>
                    ) : (
                        profiles.map(profile => (
                            <div key={profile.id}>
                                <ProfileCard
                                    profile={profile}
                                    onSaved={handleSaved}
                                    onNotice={setNotice}
                                />
                                {profile.memberRole === 'OWNER' && <VerificationCard profile={profile} />}
                                {profile.memberRole === 'OWNER' && <PayoutDetailsCard profile={profile} />}
                                {profile.sellerType === 'INDIVIDUAL' ? (
                                    <SellerLocations profile={profile} />
                                ) : (
                                    <div className={styles.card}>
                                        <h3 className={styles.soonTitle}>Branches and stock</h3>
                                        <p className={styles.note}>
                                            Your branches, your main branch and the stock in each one
                                            are managed on the Branches page.
                                        </p>
                                        <Link
                                            to="/seller/branches"
                                            style={{
                                                display: 'inline-block',
                                                marginTop: '10px',
                                                background: 'var(--navy)',
                                                color: 'white',
                                                padding: '9px 20px',
                                                borderRadius: '20px',
                                                fontSize: '13px',
                                                fontWeight: 600,
                                                textDecoration: 'none',
                                            }}
                                        >
                                            Manage branches
                                        </Link>
                                    </div>
                                )}
                            </div>
                        ))
                    )}

                    <div className={styles.card}>
                        <h3 className={styles.soonTitle}>Coming to your profile</h3>
                        <ul className={styles.soonList}>
                            <li>A map to pick each location's position, so buyers and drivers can find you</li>
                            <li>Team members, so staff can manage listings and orders</li>
                        </ul>
                    </div>

                    <div style={{ height: '72px' }} />
                </div>
            </div>

            <BottomNav role={user?.role} />
        </div>
    );
}