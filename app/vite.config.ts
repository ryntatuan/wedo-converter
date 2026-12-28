import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Remove dev-only qa-report.html from production Web/APK bundle */
function excludeQaReport(): Plugin {
  return {
    name: 'exclude-qa-report',
    apply: 'build',
    closeBundle() {
      const qaPath = path.resolve(__dirname, 'dist', 'content', 'qa-report.html');
      if (fs.existsSync(qaPath)) {
        fs.unlinkSync(qaPath);
      }
    },
  };
}

export default defineConfig({
  base: './',
  envDir: path.resolve(__dirname, '..'),
  plugins: [react(), tailwindcss(), excludeQaReport()],
  server: {
    port: 5173,
    host: true,
  },
});
