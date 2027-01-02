const isProxyHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'rmh100.com' ||
        window.location.hostname.endsWith('.rmh100.com') ||
        window.location.hostname.endsWith('.pages.dev') ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
const server = isProxyHost ? '/rmt-api' : 'https://railmapgen.org';

export const subscription_endpoint = `${server}/v1/subscription`;
export const random_station_names_endpoint = `${server}/v1/randomStationNames`;
export const station_name_translation_endpoint = `${server}/v1/stationNameTranslation`;
export const shared_work_endpoint = `${server}/v1/share`;
export const image_endpoint = `${server}/v1/image`;

// rmgRuntime.getInstance() === 'Tauri' requires an async rmgRuntime.ready().
export const isTauri = '__TAURI__' in window.parent;
