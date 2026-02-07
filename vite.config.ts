import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      // Mark Capacitor plugins as external if not installed
      // They'll be available at runtime in native apps
      external: (id) => {
        // Only externalize in production if not installed
        if (mode === 'production' && id.startsWith('@capacitor/') && id !== '@capacitor/core') {
          try {
            require.resolve(id);
            return false;
          } catch {
            return true;
          }
        }
        return false;
      },
    },
  },
}));
