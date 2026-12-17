import { useEffect, useRef, useState } from 'react';

// True when this browser can open a camera at all. It needs a secure (https) page.
// The barcode reading itself is done by a small library, so it works on iPhone,
// Android and ordinary laptop webcams alike.
export const cameraScanSupported = () =>
    typeof navigator !== 'undefined'
    && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

// Shows the camera and calls onScan(code) for every code it reads. The same code is
// reported again only after a short pause, so holding a product still does not add it twice.
export default function BarcodeCamera({ onScan, onClose }) {
    const videoRef = useRef(null);
    const [error, setError] = useState('');
    const onScanRef = useRef(onScan);
    onScanRef.current = onScan;

    useEffect(() => {
        let reader = null;
        let stopped = false;
        let lastCode = '';
        let lastAt = 0;

        const start = async () => {
            try {
                // Loaded only when the camera is opened, so the rest of the app stays light.
                const { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } =
                    await import('@zxing/library');
                if (stopped) return;

                const hints = new Map();
                hints.set(DecodeHintType.POSSIBLE_FORMATS, [
                    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
                    BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
                    BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
                ]);
                reader = new BrowserMultiFormatReader(hints, 300);

                await reader.decodeFromConstraints(
                    { video: { facingMode: { ideal: 'environment' } }, audio: false },
                    videoRef.current,
                    (result) => {
                        if (!result) return;
                        const code = result.getText();
                        const now = Date.now();
                        if (code === lastCode && now - lastAt < 2000) return;
                        lastCode = code;
                        lastAt = now;
                        onScanRef.current(code);
                    });
            } catch (e) {
                if (!stopped) {
                    setError('The camera could not be opened. Allow camera access in the browser and try again.');
                }
            }
        };
        start();

        return () => {
            stopped = true;
            if (reader) reader.reset();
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
