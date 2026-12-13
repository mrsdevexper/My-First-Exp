import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { protectNonAsciiWithUtf8Helper } from './src/utils/utf8Guard.ts';

const BUILD_OBFUSCATOR_EXCLUDES: RegExp[] = [
  /worker/i,
  /obfuscator/i,
  /javascript-obfuscator/i,
  /node_modules[\\/]+javascript-obfuscator/i,
  /acorn/i,
  /vendor/i,
];

function isExcludedChunk(fileName: string, moduleIds: string[]): boolean {
  if (BUILD_OBFUSCATOR_EXCLUDES.some((re) => re.test(fileName))) {
    return true;
  }
  return moduleIds.some((id) =>
    /node_modules[\\/]+(?:javascript-obfuscator|acorn)|obfuscator-worker|restore-sandbox-worker/i.test(id)
  );
}

function codeGuardBuildObfuscator(): Plugin {
  return {
    name: 'codeguard-build-obfuscator',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'chunk') continue;
        if (!fileName.endsWith('.js')) continue;

        const moduleIds = chunk.moduleIds || Object.keys(chunk.modules || {});
        if (isExcludedChunk(fileName, moduleIds)) continue;

        const asciiSafeCode = protectNonAsciiWithUtf8Helper(chunk.code);

        const result = JavaScriptObfuscator.obfuscate(asciiSafeCode, {
          compact: true,
          simplify: true,
          target: 'browser',
          identifierNamesGenerator: 'hexadecimal',
          stringArray: true,
          stringArrayThreshold: 1,
          stringArrayRotate: true,
          stringArrayShuffle: true,
          stringArrayIndexShift: true,
          stringArrayIndexesType: ['hexadecimal-number'],
          stringArrayWrappersCount: 1,
          stringArrayWrappersType: 'variable',
          stringArrayWrappersChainedCalls: true,
          stringArrayEncoding: ['rc4'],
          splitStrings: true,
          splitStringsChunkLength: 10,
          numbersToExpressions: true,
          disableConsoleOutput: true,
          ignoreImports: true,
          controlFlowFlattening: false,
          selfDefending: false,
          renameGlobals: false,
          renameProperties: false,
          transformObjectKeys: false,
          deadCodeInjection: false,
          debugProtection: false,
        });

        chunk.code = result.getObfuscatedCode();
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: '/My-First-Exp/',
    plugins: [
      react(),
      tailwindcss(),
      codeGuardBuildObfuscator(),
      viteSingleFile(),
    ],
    build: {
      outDir: 'dist-single',
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'obfuscator-vendor',
                test: /node_modules[\\/](?:javascript-obfuscator|acorn)/,
              },
              {
                name: 'vendor',
                test: /node_modules/,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      exclude: ['javascript-obfuscator'],
    },
    worker: {
      format: 'iife',
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
