import { build } from 'esbuild';
const result = await build({ entryPoints: ['tests/vehicle-physics.test.ts'], bundle: true, platform: 'node', format: 'esm', write: false });
Error.stackTraceLimit = 2;
await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
