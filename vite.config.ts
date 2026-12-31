import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

interface MinimalAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  messagingSenderId?: string;
  firestoreDatabaseId?: string;
}

function loadMinimalFirebaseDefines(): Record<string, string> {
  let fileCfg: MinimalAppletConfig = {};
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as Record<string, unknown>;
      fileCfg = {
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : undefined,
        authDomain: typeof parsed.authDomain === 'string' ? parsed.authDomain : undefined,
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId : undefined,
        appId: typeof parsed.appId === 'string' ? parsed.appId : undefined,
        messagingSenderId:
          typeof parsed.messagingSenderId === 'string' ? parsed.messagingSenderId : undefined,
        firestoreDatabaseId:
          typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId : undefined,
      };
    } catch {
      fileCfg = {};
    }
  }

  const pick = (envKey: string, fallback?: string): string => {
    const fromEnv = process.env[envKey];
    if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) {
      return fromEnv.trim();
    }
    return typeof fallback === 'string' ? fallback.trim() : '';
  };

  const hasEnvOverrides = Boolean(
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
      process.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ||
      process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
      process.env.VITE_FIREBASE_APP_ID?.trim(),
  );

  return {
    'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(
      pick('VITE_FIREBASE_API_KEY', fileCfg.apiKey),
    ),
    'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(
      pick('VITE_FIREBASE_AUTH_DOMAIN', fileCfg.authDomain),
    ),
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(
      pick('VITE_FIREBASE_PROJECT_ID', fileCfg.projectId),
    ),
    'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(
      pick('VITE_FIREBASE_APP_ID', fileCfg.appId),
    ),
    'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(
      pick(
        'VITE_FIREBASE_MESSAGING_SENDER_ID',
        hasEnvOverrides ? undefined : fileCfg.messagingSenderId,
      ),
    ),
    'import.meta.env.VITE_FIREBASE_VAPID_KEY': JSON.stringify(
      pick('VITE_FIREBASE_VAPID_KEY'),
    ),
    'import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID': JSON.stringify(
      pick(
        'VITE_FIREBASE_FIRESTORE_DATABASE_ID',
        hasEnvOverrides ? undefined : fileCfg.firestoreDatabaseId,
      ),
    ),
  };
}

export default defineConfig(() => {
  return {
    define: loadMinimalFirebaseDefines(),
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
