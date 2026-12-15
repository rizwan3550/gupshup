import type { CapacitorConfig } from '@capacitor/cli';

// Same pattern as dhab-pari's own native shell (see that repo's
// capacitor.config.ts for the full rationale) -- a full server-rendered
// Next.js app isn't something that can be exported to a static bundle, so
// this shell doesn't carry a copy of the site; it points its WebView at the
// real, live production server instead. webDir still has to point at
// *something* on disk for `cap add android` to accept the config -- it's
// never actually used since server.url takes over at runtime.
const config: CapacitorConfig = {
  appId: 'com.dhabpari.gupshup',
  appName: 'GupShup',
  webDir: 'public-shell',
  server: {
    url: 'https://gupshup.dhabpari.com',
    androidScheme: 'https',
    // A logged-out user is sent to the portal's own login page
    // (www.dhabpari.com/portal/login) -- that has to stay navigable from
    // inside this WebView too, not just gupshup's own subdomain.
    allowNavigation: ['dhabpari.com', '*.dhabpari.com'],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#0f9d8f',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
    },
  },
};

export default config;
