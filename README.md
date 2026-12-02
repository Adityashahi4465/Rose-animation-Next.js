# Stage 1 – procedural rose

Use Node.js 20.19+ or 22.12+ for Vite 7.

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. Drag to orbit and scroll/pinch to zoom. `npm run build` performs a TypeScript check and generates a production bundle.

All geometry is original procedural code. No models, textures, or external paid assets. This is a mesh prototype; the particle renderer is deliberately deferred until the shape is approved. Adjust the `layers` array and the `petal` formula in `src/rose.ts` to tune the bloom.
