import * as esbuild from 'esbuild';
import { copyFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes('--watch');

const extensionConfig = {
  entryPoints: [join(__dirname, 'src/extension/extension.ts')],
  bundle: true,
  outfile: join(__dirname, 'out/extension.js'),
  external: ['vscode'],
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  sourcemap: true,
};

const webviewConfig = {
  entryPoints: [join(__dirname, 'src/webview/main.js')],
  bundle: true,
  outfile: join(__dirname, 'media/webview.js'),
  platform: 'browser',
  target: 'es2020',
  format: 'iife',
  sourcemap: true,
};

function copyStyles() {
  mkdirSync(join(__dirname, 'media'), { recursive: true });
  copyFileSync(
    join(__dirname, 'src/webview/styles.css'),
    join(__dirname, 'media/styles.css')
  );
}

async function build() {
  mkdirSync(join(__dirname, 'out'), { recursive: true });
  mkdirSync(join(__dirname, 'media'), { recursive: true });

  await esbuild.build(extensionConfig);
  await esbuild.build(webviewConfig);
  copyStyles();

  console.log('Build complete.');
}

if (watch) {
  const extCtx = await esbuild.context(extensionConfig);
  const webCtx = await esbuild.context(webviewConfig);
  copyStyles();
  await extCtx.watch();
  await webCtx.watch();
  console.log('Watching for changes…');
} else {
  await build();
}
