import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const firebaseAuth = (file: string) =>
	fileURLToPath(new URL(`node_modules/@firebase/auth/dist/esm/${file}.js`, import.meta.url));

// Vite answers /whist with an error, and only /whist/ with the app.
const addFinalSlash: Plugin = {
	name: 'add-final-slash',
	configureServer: server => {
		server.middlewares.use((request, response, next) => {
			if (request.url !== '/whist') return next();
			response.writeHead(302, { Location: '/whist/' }).end();
		});
	}
};

export default defineConfig({
	base: '/whist/',
	// The settings in .env and on GitHub start with this. Vite's own default is VITE_.
	envPrefix: 'REACT_APP_',
	plugins: [react(), addFinalSlash],
	build: {
		outDir: 'build',
		// Vite's default leaves out phones that are more than about 2.5 years old.
		target: ['es2020', 'safari14'],
		// Shrinking the CSS loses some of our !important colors that replace antd's.
		cssMinify: false,
		// Keeps every card a file of its own. The browser test reads the card's name from its address.
		assetsInlineLimit: file => (file.endsWith('.svg') ? false : undefined)
	},
	css: { preprocessorOptions: { scss: { silenceDeprecations: ['import'] } } },
	server: { port: 3000, strictPort: true, open: process.env.BROWSER !== 'none' },
	test: {
		include: ['src/**/*.test.{ts,tsx}'],
		environment: 'jsdom',
		globals: true,
		setupFiles: 'src/setupTests.ts',
		// The tests run in Node, where Firebase would load the server version of sign-in.
		alias: [
			{ find: /^@firebase\/auth$/, replacement: firebaseAuth('index') },
			{ find: /^@firebase\/auth\/internal$/, replacement: firebaseAuth('internal') }
		],
		server: { deps: { inline: [/firebase/] } }
	}
});
