import { copyFileSync, createReadStream, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const { resolve: find } = createRequire(import.meta.url);
const core = dirname(find('tesseract.js-core/package.json'));

/**
 * Files of the text reader (Tesseract), by the name the app asks for. They come from the app's own
 * site, so a screenshot is read on the phone and no other server is involved. The phone downloads
 * only one of the three core files, the fastest it can run.
 */
export const OCR_FILES = {
  'worker.min.js': join(dirname(find('tesseract.js/package.json')), 'dist/worker.min.js'),
  ...Object.fromEntries(
    ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map(
      (name) => [name, join(core, name)]
    )
  ),
  'eng.traineddata.gz': join(dirname(find('@tesseract.js-data/eng/package.json')), '4.0.0_best_int/eng.traineddata.gz'),
};

/** Vite plugin: serves the files of the text reader in development and copies them to dist/ocr. */
export function ocrFilesPlugin() {
  let config;
  return {
    name: 'pogosearch-ocr-files',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      server.middlewares.use('/ocr', (request, response, next) => {
        const file = OCR_FILES[request.url.slice(1).split('?')[0]];
        if (!file) return next();
        response.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        createReadStream(file).pipe(response);
      });
    },
    writeBundle(options) {
      const dir = join(options.dir || resolve(config.root, config.build.outDir), 'ocr');
      mkdirSync(dir, { recursive: true });
      for (const [name, file] of Object.entries(OCR_FILES)) copyFileSync(file, join(dir, name));
    },
  };
}
