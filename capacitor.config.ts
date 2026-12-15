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
    // CRITICAL: scoped to gupshup's own subdomain ONLY. A wider list here
    // (an earlier version had 'dhabpari.com'/'*.dhabpari.com', copied from
    // dhab-pari's own config without thinking it through) lets the WebView
    // navigate there directly -- and the logged-out screen's one real
    // outbound link, "Go to portal login" (www.dhabpari.com/portal/login),
    // would then load the ENTIRE dhab-pari portal, already-logged-in
    // session and all, inside what's supposed to be the GupShup app shell.
    // Scoped this tight, Capacitor's own default behavior for a navigation
    // attempt outside allowNavigation is to hand it to the system's
    // external browser instead -- which is exactly what that one link
    // should do anyway.
    allowNavigation: ['gupshup.dhabpari.com'],
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#0b141a',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
    },
    // Config-level values apply from first launch, before StatusBarSetup's
    // JS runs -- avoids a flash of the OS default color.
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#111b21',
      overlaysWebView: false,
    },
  },
};

export default config;
