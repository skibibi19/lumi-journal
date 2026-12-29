import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * Copy an ephemeral ImagePicker cache file into permanent Documents/lumi-photos/
 * storage on native iOS/Android devices so photos never disappear overnight.
 */
export function persistPhotoToDocuments(tempUri: string, itemId: string): string {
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
    const dst = new File(dir, `${safeName}.jpg`);
    if (dst.exists) dst.delete();
    src.copy(dst);
    return dst.uri;
  } catch {
    return tempUri;
  }
}
