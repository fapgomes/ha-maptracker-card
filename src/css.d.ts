declare module '*.css' {
  const css: string
  export default css
}

// Leaflet's ES module build ships without types; reuse @types/leaflet.
declare module 'leaflet/dist/leaflet-src.esm.js' {
  export * from 'leaflet'
}
