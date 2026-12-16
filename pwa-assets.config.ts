import {
  defineConfig,
  minimal2023Preset as preset,
} from '@vite-pwa/assets-generator/config'

// Generates the PWA / iOS icons from public/icon.svg.
// Run with: npm run generate-pwa-assets
//
// icon.svg is already full-bleed (square, solid background, no rounded
// corners: iOS and Android apply their own mask), so no image gets extra
// padding. The symbol sits inside the maskable safe zone (circle of radius
// 40% around the center) by itself.
const BACKGROUND = '#0E0E10'

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    transparent: { ...preset.transparent, padding: 0 },
    apple: { ...preset.apple, padding: 0, resizeOptions: { background: BACKGROUND } },
    maskable: { ...preset.maskable, padding: 0, resizeOptions: { background: BACKGROUND } },
  },
  images: ['public/icon.svg'],
})
