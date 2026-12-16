import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  appName: 'love-alarm',
  permissions: [{ name: 'clipboard', access: 'write' }],
  webBundleDir: 'dist/web',
  webView: {},
});
