// Bundles the piece into one dependency-free file, the shape Activepieces installs.
import { build } from 'esbuild';

const common = { bundle: true, platform: 'node', target: 'node18', format: 'cjs', logLevel: 'warning' };

await build({ ...common, minify: true, keepNames: true, entryPoints: ['src/index.ts'], outfile: 'src/index.js' });
await build({ ...common, entryPoints: ['test/entry.ts'], outfile: 'dist-test/entry.js' });
