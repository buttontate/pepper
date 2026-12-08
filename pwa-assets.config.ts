import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

const ROOM = '#0b1120';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    // 192 and 512 for the manifest, and a 48-pixel favicon.ico. The preset's 64-pixel file is not used.
    transparent: { sizes: [192, 512], favicons: [[48, 'favicon.ico']] },
    // These two are shown without transparency, so the space around the mark is the room colour, not white.
    // A launcher may cut a maskable icon down to a circle 80% as wide: at 0.1 the whole card stays inside it.
    maskable: { sizes: [512], padding: 0.1, resizeOptions: { background: ROOM } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: ROOM } },
  },
  images: ['public/favicon.svg'],
});
