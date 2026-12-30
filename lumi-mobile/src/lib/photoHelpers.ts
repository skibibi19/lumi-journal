import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * Copy an ephemeral ImagePicker cache file into permanent Documents/lumi-photos/
 * storage on native iOS/Android devices so photos never disappear overnight.
 */
export function persistPhotoToDocuments(
  tempUri: string,
  itemId: string,
  ext: 'jpg' | 'png' | 'webp' = 'jpg'
): string {
  if (
    Platform.OS === 'web' ||
    !tempUri ||
    /^https?:\/\//i.test(tempUri) ||
    /^data:/i.test(tempUri)
  ) {
    return tempUri;
  }
  try {
    const dir = new Directory(Paths.document, 'lumi-photos');
    if (!dir.exists) {
      dir.create({ intermediates: true });
    }
    const src = new File(tempUri);
    const safeName = itemId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const dst = new File(dir, `${safeName}.${ext}`);
    if (dst.exists) dst.delete();
    src.copy(dst);
    return dst.uri;
  } catch {
    return tempUri;
  }
}

export function detectImageExtension(
  uri: string,
  mimeType?: string | null
): 'jpg' | 'png' | 'webp' {
  const mime = (mimeType ?? '').toLowerCase();
  if (mime.includes('png') || /\.png($|\?)/i.test(uri)) return 'png';
  if (mime.includes('webp') || /\.webp($|\?)/i.test(uri)) return 'webp';
  return 'jpg';
}

export function deletePersistedPhoto(uri?: string): void {
  if (Platform.OS === 'web' || !uri || !uri.includes('lumi-photos')) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // non-fatal cleanup
  }
}
