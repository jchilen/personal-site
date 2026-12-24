import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import path from 'path'
import mdx from '@mdx-js/rollup'
import rehypeSlug from 'rehype-slug'
import withToc from '@stefanprobst/rehype-extract-toc'
import withTocExport from '@stefanprobst/rehype-extract-toc/mdx'

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        {
            enforce: 'pre',
            ...mdx({ rehypePlugins: [rehypeSlug, withToc, withTocExport] }),
        },
        react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
        tailwindcss(),
        !process.env.VITEST && cloudflare(), // Vitest runs plain functions, not the Worker, and the plugin's own server clashes with Vitest's
    ],
    // The browser tests in e2e/ belong to Playwright
    test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, './src'),
        },
    },
})
