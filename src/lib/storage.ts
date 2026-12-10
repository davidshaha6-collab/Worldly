import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export type UploadCategory = 'image' | 'video' | 'audio';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

export function validateMediaFile(file: File | Blob, category: UploadCategory, mimeOverride?: string): void {
  const mime = (mimeOverride || file.type || '').toLowerCase();
  const size = file.size;

  if (size <= 0) {
    throw new Error('Selected file is empty.');
  }

  if (category === 'image') {
    if (!ALLOWED_IMAGE_TYPES.includes(mime)) {
      throw new Error('Unsupported image format. Please upload JPEG, PNG, WebP, or GIF.');
    }
    if (size > 10 * 1024 * 1024) {
      throw new Error('Image must be 10 MB or smaller.');
    }
  } else if (category === 'video') {
    if (!ALLOWED_VIDEO_TYPES.includes(mime)) {
      throw new Error('Unsupported video format. Please upload MP4, WebM, or MOV.');
    }
    if (size > 50 * 1024 * 1024) {
      throw new Error('Video must be 50 MB or smaller.');
    }
  } else if (category === 'audio') {
    const baseMime = mime.split(';')[0];
    if (!ALLOWED_AUDIO_TYPES.includes(baseMime)) {
      throw new Error('Unsupported audio recording format.');
    }
    if (size > 10 * 1024 * 1024) {
      throw new Error('Voice message must be 10 MB or smaller.');
    }
  }
}

export async function uploadMediaToStorage(
  file: File | Blob,
  storagePath: string,
  category: UploadCategory,
  onProgress?: (percent: number) => void
): Promise<string> {
  validateMediaFile(file, category);

  // Server-side policy pre-check
  const verifyRes = await fetch('/api/media/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mimeType: file.type,
      sizeBytes: file.size,
      category,
    }),
  });
  if (!verifyRes.ok) {
    const data = await verifyRes.json().catch(() => ({}));
    throw new Error(data.error || 'Media validation failed.');
  }

  const storageRef = ref(storage, storagePath);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type,
  });

  return new Promise<string>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        if (error.code === 'storage/unauthorized' || error.code === 'storage/unknown') {
          reject(
            new Error(
              'Firebase Storage upload failed. Ensure Storage is initialized in Firebase Console and storage.rules are deployed.'
            )
          );
        } else {
          reject(new Error(error.message || 'Upload failed.'));
        }
      },
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export function sanitizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '#';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}
