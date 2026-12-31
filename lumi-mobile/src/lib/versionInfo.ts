import appConfig from '../../app.json';

export const APP_VERSION: string =
  (appConfig as { expo?: { version?: string } })?.expo?.version || '3.2.0';

export const APP_BUILD_NUMBER: string =
  (appConfig as { expo?: { ios?: { buildNumber?: string } } })?.expo?.ios?.buildNumber || '18';

export const APP_BUNDLE_ID: string =
  (appConfig as { expo?: { ios?: { bundleIdentifier?: string } } })?.expo?.ios?.bundleIdentifier ||
  'com.lumi.journal';

export function formatVersionStamp(
  mode: 'short' | 'full' | 'firmware' = 'full'
): string {
  if (mode === 'short') {
    return `v${APP_VERSION} · B${APP_BUILD_NUMBER}`;
  }
  if (mode === 'firmware') {
    return `FIRMWARE v${APP_VERSION} // BUILD ${APP_BUILD_NUMBER}`;
  }
  return `VAULT OS · v${APP_VERSION} // BUILD ${APP_BUILD_NUMBER}`;
}
