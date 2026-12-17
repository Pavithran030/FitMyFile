import { cpSync } from 'node:fs';

for (const directory of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
  cpSync(
    new URL(`../node_modules/pdfjs-dist/${directory}/`, import.meta.url),
    new URL(`../public/pdf-assets/${directory}/`, import.meta.url),
    { recursive: true },
  );
}

cpSync(new URL('../node_modules/pdfjs-dist/LICENSE', import.meta.url), new URL('../public/pdf-assets/PDF.js-LICENSE', import.meta.url));
cpSync(new URL('../node_modules/pdf-lib/LICENSE.md', import.meta.url), new URL('../public/pdf-assets/pdf-lib-LICENSE.md', import.meta.url));
