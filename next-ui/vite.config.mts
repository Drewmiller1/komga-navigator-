/// <reference types="vitest/config" />

// Plugins
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import ViteFonts from 'unplugin-fonts/vite'
import Layouts from 'vite-plugin-vue-layouts-next'
import Vue from '@vitejs/plugin-vue'
import VueRouter from 'vue-router/vite'
import { VueRouterAutoImports } from 'vue-router/unplugin'
import Vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'
import dir2json from 'vite-plugin-dir2json'
import UnoCSS from 'unocss/vite'
import { unheadVueComposablesImports } from '@unhead/vue'

// Utilities
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import * as path from 'path'
import { playwright } from '@vitest/browser-playwright'
import { PiniaColadaDevtools } from '@pinia/colada-devtools/vite'
import { DevTools } from '@vitejs/devtools'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    VueRouter({
      dts: 'src/route-map.d.ts',
    }),
    Layouts(),
    AutoImport({
      imports: ['vue', VueRouterAutoImports, unheadVueComposablesImports],
      dts: 'src/auto-imports.d.ts',
      eslintrc: {
        enabled: true,
      },
      vueTemplate: true,
    }),
    Components({
      dts: 'src/components.d.ts',
      dirs: ['src/components', 'src/directives'],
      extensions: ['vue', 'ts'],
      include: [/\.vue$/, /\.[tj]s$/],
      excludeNames: [/\.stories/],
      directoryAsNamespace: true,
      collapseSamePrefixes: true,
      resolvers: [
        {
          type: 'directive',
          resolve: (name) => {
            // Captures v-ktooltip in templates
            if (name === 'Ktooltip') {
              return {
                name: 'vKtooltip',
                from: '@/directives/ktooltip',
              }
            }
          },
        },
      ],
    }),
    Vue({
      template: { transformAssetUrls },
    }),
    // https://github.com/vuetifyjs/vuetify-loader/tree/master/packages/vite-plugin#readme
    Vuetify({
      autoImport: true,
      styles: {
        configFile: 'src/styles/settings.scss',
      },
    }),
    ViteFonts({
      fontsource: {
        families: [
          {
            name: 'Roboto',
            weights: [100, 300, 400, 500, 700, 900],
            styles: ['normal', 'italic'],
          },
        ],
      },
    }),
    dir2json({
      dts: true,
    }),
    // vite-plugin-dir2json does not build correctly on Windows:
    // - the "@/i18n" alias resolves to a mixed-separator path ("C:\...\src/i18n"), which the plugin
    //   then fails to strip from the file paths, so the locale map ends up nested under
    //   {"C:": {Users: ...}} instead of {en: ..., fr: ...}. Resolving the directory with native
    //   separators fixes that.
    // - it emits import paths with OS-native separators, which produces "\src\i18n\uk.json"
    //   and fails to parse (\u is an escape sequence).
    {
      name: 'dir2json-windows-paths',
      enforce: 'pre',
      async resolveId(source, importer, options) {
        if (!source.includes('?dir2json')) return null
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
        if (!resolved) return null
        const [dir, query] = resolved.id.split('?')
        return `${path.normalize(dir)}?${query}`
      },
      transform(code, id) {
        if (!id.includes('?dir2json')) return null
        return {
          code: code.replace(/import\("([^"]+)"\)/g, (_m, p: string) => `import("${p.replace(/\\/g, '/')}")`),
          map: null,
        }
      },
    },
    UnoCSS(),
    DevTools({
      // @ts-expect-error don't care about mcp
      mcp: false,
    }),
    PiniaColadaDevtools(),
  ],
  define: { 'process.env': {} },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    extensions: ['.js', '.json', '.jsx', '.mjs', '.ts', '.tsx', '.vue'],
  },
  server: {
    port: 3000,
  },
  base: '/',
  // use 'prod' when building the app because storybook always use 'production' and cannot be configured.
  // if renderBuiltUrl is used, Storybook doesn't work
  ...(mode === 'prod' && {
    // support for the runtime base url (depending on the server.servlet.context-path)
    // window.buildUrl is a function defined in index.html that dynamically provides the path
    // it only works within js files though
    experimental: {
      renderBuiltUrl(filename, { hostType }) {
        if (hostType === 'js') return { runtime: `window.buildUrl(${JSON.stringify(filename)})` }
        // else if (hostType === 'html') return `@{/${filename}}`
        else return { relative: true }
      },
    },
  }),
  optimizeDeps: {
    exclude: ['vuetify'],
    include: [
      '@pinia/colada-devtools',
      'pinia-plugin-persistedstate',
      'qs',
      '@testing-library/vue',
      '@unhead/vue/client',
      '@storybook/addon-vitest',
      '@storybook/vue3',
    ],
  },
  test: {
    coverage: {
      reporter: ['text', 'json-summary', 'json', 'html'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'happy-dom',
          restoreMocks: true,
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'storybook',
          testTimeout: 30_000,
          hookTimeout: 30_000,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
          globals: true,
          server: {
            deps: {
              inline: ['vuetify'],
            },
          },
          setupFiles: ['./vitest.setup.ts'],
        },
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: path.join(import.meta.dirname, '.storybook'),
          }),
        ],
      },
    ],
  },
}))
