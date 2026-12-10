import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareImage } from '../utils/prepareImage';
import styles from './ImagePicker.module.css';

const isPhone = () =>
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.platform || '')));

const hasCameraApi = () =>
    typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function cameraMessage(err) {
    if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
        return 'Camera access was blocked. Allow the camera for this site, or choose a picture instead.';
    }
    if (err && (err.name === 'NotFoundError' || err.name === 'OverconstrainedError')) {
        return 'No camera was found on this device. Choose a picture instead.';
    }
    return 'The camera could not be started. Choose a picture instead.';
}

/** A live camera view for computers. Phones use their own camera app instead. */
function CameraDialog({ onCapture, onClose, onError }) {
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function start() {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' } },
                    audio: false,
                });
                if (cancelled) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play().catch(() => {});
                }
                setReady(true);
            } catch (err) {
                if (!cancelled) {
                    onError(cameraMessage(err));
                    onClose();
                }
            }
        }

        start();
        const onKey = (event) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);

        return () => {
            cancelled = true;
            window.removeEventListener('keydown', onKey);
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }
        };
        // The dialog is mounted once per opening; the callbacks do not need to restart the camera.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const capture = () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth) return;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        canvas.toBlob(blob => {
            if (!blob) {
                onError('The photo could not be taken. Please try again.');
                return;
            }
            onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.92);
    };

    return (
        <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Take a photo">
            <div className={styles.dialog}>
                <video ref={videoRef} className={styles.video} playsInline muted />
                <div className={styles.dialogActions}>
                    <button type="button" className={styles.btn} onClick={onClose}>Cancel</button>
                    <button type="button" className={`${styles.btn} ${styles.btnPrimary}`}
                            onClick={capture} disabled={!ready}>
                        {ready ? 'Take photo' : 'Starting camera...'}
                    </button>
                </div>
            </div>
        </div>
    );
}

/**
 * Two buttons: choose a picture, or take one with the camera.
 * The picture is shrunk first, then handed to onPick as a File.
 */
export default function ImagePicker({
    onPick,
    onError,
    disabled = false,
    maxEdge = 1600,
    keepTransparency = false,
    chooseLabel = 'Choose picture',
    takeLabel = 'Take photo',
}) {
    const fileRef = useRef(null);
    const cameraRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const phone = isPhone();
    const canTakePhoto = phone || hasCameraApi();

    const handle = useCallback(async (file) => {
        if (!file) return;
        setBusy(true);
        try {
            const ready = await prepareImage(file, { maxEdge, keepTransparency });
            onPick(ready);
        } catch (err) {
            onError(err.message || 'That picture could not be used.');
        } finally {
            setBusy(false);
        }
    }, [maxEdge, keepTransparency, onPick, onError]);

    const onInput = (event) => {
        const chosen = event.target.files?.[0];
        event.target.value = '';
        handle(chosen);
    };

    const takePhoto = () => {
        if (phone) cameraRef.current?.click();
        else setCameraOpen(true);
    };

    return (
        <div className={styles.row}>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onInput} />
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onInput} />

            <button type="button" className={styles.btn} disabled={disabled || busy}
                    onClick={() => fileRef.current?.click()}>
                {busy ? 'Preparing...' : chooseLabel}
            </button>

            {canTakePhoto && (
                <button type="button" className={styles.btn} disabled={disabled || busy} onClick={takePhoto}>
                    {takeLabel}
                </button>
            )}

            {cameraOpen && (
                <CameraDialog
                    onClose={() => setCameraOpen(false)}
                    onError={onError}
                    onCapture={(file) => { setCameraOpen(false); handle(file); }}
                />
            )}
        </div>
    );
}
