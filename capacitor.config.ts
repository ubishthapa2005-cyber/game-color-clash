import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ubishthapa.colorclash',
  appName: 'Color Clash',
  webDir: 'dist',
  server: {
    url: 'https://color-clash-fungamemultiplayer.ai.studio/',
    cleartext: false
  }
};

export default config;