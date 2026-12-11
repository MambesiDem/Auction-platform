// Gets a photo ready to upload. Phone photos are often 5 to 12 MB and sideways or huge,
// so we shrink them in the browser first. Small photos pass through untouched.

const MAX_INPUT_BYTES = 30 * 1024 * 1024;
const PASS_THROUGH_BYTES = 1.5 * 1024 * 1024;

export class ImageError extends Error {}

function decode(file) {
    if (typeof createImageBitmap === 'function') {
        return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => decodeWithImageTag(file));
    }
    return decodeWithImageTag(file);
}

function decodeWithImageTag(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new ImageError('decode'));
        };
        img.src = url;
    });
}

function toBlob(canvas, type, quality) {
    return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

/**
 * @param {File} file the photo or picture the person chose or took
 * @param {{maxEdge?: number, quality?: number, keepTransparency?: boolean}} options
 *        maxEdge: longest side in pixels. keepTransparency: keep PNG transparency (logos).
 * @returns {Promise<File>} a file that is safe to upload
 */
export async function prepareImage(file, options = {}) {
    const { maxEdge = 1600, quality = 0.85, keepTransparency = false } = options;

    if (!file || !file.type || !file.type.startsWith('image/')) {
        throw new ImageError('Please choose a picture (JPG, PNG or WebP).');
    }
    if (file.size > MAX_INPUT_BYTES) {
        throw new ImageError('That picture is too large. Please choose one under 30 MB.');
    }

    let bitmap;
    try {
        bitmap = await decode(file);
    } catch {
        throw new ImageError(
            'This picture format could not be read. Please use a JPG, PNG or WebP picture.'
        );
    }

    const width = bitmap.width;
    const height = bitmap.height;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const browserSafe = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);

    if (scale === 1 && file.size <= PASS_THROUGH_BYTES && browserSafe) {
        if (bitmap.close) bitmap.close();
        return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');

    const wantsPng = keepTransparency && ['image/png', 'image/webp', 'image/gif'].includes(file.type);
    if (!wantsPng) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();

    const outType = wantsPng ? 'image/png' : 'image/jpeg';
    const blob = await toBlob(canvas, outType, quality);
    if (!blob) {
        throw new ImageError('This picture could not be processed. Please try another one.');
    }

    // Never make an already small picture bigger.
    if (scale === 1 && blob.size >= file.size && browserSafe) return file;

    const base = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${base}.${wantsPng ? 'png' : 'jpg'}`, { type: outType });
}
