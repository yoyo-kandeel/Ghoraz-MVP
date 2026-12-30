import { defineConfig } from 'vite';
import { readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

// Real source byte counts, regenerated at every build (including dev).
const assetSizes: Record<string, number> = {};
for (const directory of ['src/assets/models', 'public/realistic']) {
  for (const file of readdirSync(resolve(directory))) {
    if (/\.(glb|jpg|hdr)$/.test(file)) assetSizes[file] = statSync(resolve(directory, file)).size;
  }
}

export default defineConfig({
  base: './',
  define: { __ASSET_SIZES__: JSON.stringify(assetSizes) },
});
