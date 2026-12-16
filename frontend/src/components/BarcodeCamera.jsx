import { useEffect, useRef, useState } from 'react';

// True when this browser can read barcodes from the camera. Chrome and Edge on Android and
// desktop can. iPhone Safari cannot yet, so a plugged-in or Bluetooth scanner is used there.
export const cameraScanSupported = () =>
    typeof window !== 'undefined'
    && 'BarcodeDetector' in window
    && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];

// Shows the camera and calls onScan(code) for every code it reads. The same code is
// reported again only after a short pause, so holding a product still does not add it twice.
export default function BarcodeCamera({ onScan, onClose }) {
    const videoRef = useRef(null);
    const [error, setError] = useState('');
    const onScanRef = useRef(onScan);
    onScanRef.current = onScan;

    useEffect(() => {
        let stream = null;
        let timer = null;
        let stopped = false;
        let lastCode = '';
        let lastAt = 0;

        const start = async () => {
            try {
                const detector = new window.BarcodeDetector({ formats: FORMATS });
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' } },
                    audio: false,
                });
                if (stopped) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                const video = videoRef.current;
                video.srcObject = stream;
                await video.play();

                timer = setInterval(async () => {
                    try {
                        const found = await detector.detect(video);
                        if (found.length === 0) return;
                        const code = found[0].rawValue;
                        const now = Date.now();
                        if (code === lastCode && now - lastAt < 2000) return;
                        lastCode = code;
                        lastAt = now;
                        onScanRef.current(code);
                    } catch (e) {
                        // A frame that cannot be read is skipped.
                    }
                }, 250);
            } catch (e) {
                setError('The camera could not be opened. Allow camera access and try again.');
            }
        };
        start();

        return () => {
            stopped = true;
            if (timer) clearInterval(timer);
            if (stream) stream.getTracks().forEach(track => track.stop());
        };
    }, []);

    return (
        <div style={{ margin: '8px 0' }}>
            {error ? (
                <p role="alert">{error}</p>
            ) : (
                <video ref={videoRef} playsInline muted
                       style={{ width: '100%', maxHeight: 260, background: '#000', borderRadius: 8 }} />
            )}
            <button type="button" onClick={onClose} style={{ marginTop: 6 }}>Close camera</button>
        </div>
    );
}
