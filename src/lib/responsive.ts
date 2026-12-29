// Tailwind's lg breakpoint is 64rem. Media-query rem uses the browser's
// initial font preference, not an assumed 16px or an author root font size.
// Share this exact query between responsive rendering and price blur handling.
export const LIBRARY_DESKTOP_MEDIA_QUERY = '(min-width: 64rem)';
