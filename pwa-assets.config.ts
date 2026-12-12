import {
  defineConfig,
  minimal2023Preset as preset,
} from '@vite-pwa/assets-generator/config'

// Generates the PWA / iOS icons from public/icon.svg.
// Run with: npm run generate-pwa-assets
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...preset,
    // iOS fills transparent areas with black, so keep a solid background.
    apple: { ...preset.apple, resizeOptions: { background: '#0f766e' } },
    maskable: { ...preset.maskable, resizeOptions: { background: '#0f766e' } },
  },
  images: ['public/icon.svg'],
})
