const CLOUDINARY_CLOUD_NAME = process.env.REACT_APP_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = process.env.REACT_APP_CLOUDINARY_UPLOAD_PRESET;

const TIMEOUT_MS = 60000;

// An error whose message is safe and useful to show to the person.
export class UploadError extends Error {}

export async function uploadToCloudinary(file) {
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
        console.error(
            'Image upload is not configured: set REACT_APP_CLOUDINARY_CLOUD_NAME and ' +
            'REACT_APP_CLOUDINARY_UPLOAD_PRESET for this environment.'
        );
        throw new UploadError(
            'Picture uploads are not set up on this site yet. Please contact support.'
        );
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response;
    try {
        response = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
            { method: 'POST', body: formData, signal: controller.signal }
        );
    } catch (err) {
        throw new UploadError(
            err.name === 'AbortError'
                ? 'The upload took too long. Check your connection and try again.'
                : 'Could not reach the picture service. Check your connection and try again.'
        );
    } finally {
        clearTimeout(timer);
    }

    let data = null;
    try {
        data = await response.json();
    } catch {
        // The body was not JSON; fall through to the status handling below.
    }

    if (!response.ok || !data?.secure_url) {
        const reason = data?.error?.message || `status ${response.status}`;
        console.error('Cloudinary upload failed:', reason);

        if (/preset/i.test(reason)) {
            throw new UploadError(
                'Picture uploads are set up incorrectly (the upload preset was not found or is not unsigned).'
            );
        }
        if (/cloud_name|Invalid cloud/i.test(reason) || response.status === 404) {
            throw new UploadError('Picture uploads are set up incorrectly (unknown cloud name).');
        }
        if (/too large|file size/i.test(reason)) {
            throw new UploadError('That picture is too large. Please choose a smaller one.');
        }
        throw new UploadError(`The picture could not be uploaded (${reason}).`);
    }

    return data.secure_url;
}
