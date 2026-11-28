import json from '@rollup/plugin-json'
import resolve from '@rollup/plugin-node-resolve'
import terser from '@rollup/plugin-terser'
import typescript from '@rollup/plugin-typescript'

// Turns `import css from '*.css'` into a string export (no extra dependency).
const cssString = {
  name: 'css-string',
  transform(code, id) {
    if (id.endsWith('.css')) return { code: `export default ${JSON.stringify(code)};`, map: null }
  },
}

export default {
  input: 'src/maptracker-card.ts',
  output: {
    file: 'dist/maptracker-card.js',
    format: 'es',
    inlineDynamicImports: true,
    sourcemap: false,
  },
  plugins: [
    resolve(),
    json(),
    cssString,
    typescript({ tsconfig: './tsconfig.json', include: ['src/**/*.ts'] }),
    terser({ format: { comments: false } }),
  ],
}
