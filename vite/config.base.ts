import { defineConfig, ViteDevServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueI18n from '@intlify/unplugin-vue-i18n/vite'
import { fileURLToPath, URL } from 'node:url'
import { IncomingMessage, ServerResponse } from 'http'
import { createHash } from 'crypto'
import { existsSync, readFileSync, readdirSync } from 'fs'
import { resolve } from 'path'

// Cache card images in the browser
const cache_plugin = {
    name: 'manual-cache',
    configureServer(server: ViteDevServer) {
        server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
            if (req.url?.startsWith('/assets/cards/')) {
                // Cache card images for 365 days
                res.setHeader('Cache-Control', `max-age=${60 * 60 * 24 * 365}`)
            }
            next()
        })
    },
}

function hashFile(filePath: string): string {
    const atlasPath = resolve(filePath)
    const content = readFileSync(atlasPath)
    return createHash('md5').update(content).digest('hex').substring(0, 8)
}

// Discover atlases from disk so a dynamic number of recent_N files is picked up
// automatically (see generate_atlas_files in script/generate_resource_files.py).
const ATLAS_DIR = 'public/assets/atlas'
const ATLAS_NAMES = readdirSync(resolve(ATLAS_DIR))
    .filter(file => file.endsWith('.avif'))
    .map(file => file.replace(/\.avif$/, ''))
    .sort()

// Generate texture hashes for all atlases
const atlasHashes = Object.fromEntries(
    ATLAS_NAMES.map(name => [
        name,
        {
            texture: hashFile(`${ATLAS_DIR}/${name}.avif`),
            json: hashFile(`${ATLAS_DIR}/${name}.json`),
        },
    ]),
)

// The languages with their own card resources (see generate_language_files in
// script/generate_resource_files.py) : the texts of their cards, and their atlases, which sit in
// a folder named after the language. Only complete languages are picked up.
const ASSETS_DIR = 'public/assets'
const LOCALIZED_RESOURCES = Object.fromEntries(
    readdirSync(resolve(ATLAS_DIR), { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .filter(language => existsSync(resolve(`${ASSETS_DIR}/cardbase.${language}.json`)))
        .map(language => [
            language,
            {
                texts: hashFile(`${ASSETS_DIR}/cardbase.${language}.json`),
                atlases: Object.fromEntries(
                    ATLAS_NAMES.map(name => [
                        name,
                        hashFile(`${ATLAS_DIR}/${language}/${name}.avif`),
                    ]),
                ),
            },
        ]),
)

// https://vitejs.dev/config/
export default defineConfig({
    base: '/',
    plugins: [
        vue(),
        // The catalogs are compiled at build time : no message compiler ships to the browser, and
        // HTML in a message is an error ( markup stays out of the translations )
        vueI18n({
            include: [fileURLToPath(new URL('../src/shared/i18n/locales/*.json', import.meta.url))],
        }),
        cache_plugin,
    ],
    define: {
        ATLAS_HASHES: JSON.stringify(atlasHashes),
        LOCALIZED_RESOURCES: JSON.stringify(LOCALIZED_RESOURCES),
    },

    resolve: {
        alias: {
            '@': fileURLToPath(new URL('../src', import.meta.url)),
        },
    },
    css: {
        preprocessorOptions: {
            scss: {
                // Import variables and mixins globally
                additionalData: `
                    @use "@/client/styles/variables" as *;
                    @use "@/client/styles/mixins" as *;
                `,
            },
        },
    },

    optimizeDeps: {
        exclude: ['xxhash-wasm'],
    },
})
