import en from './translations/en.json'
import fr from './translations/fr.json'
import pt from './translations/pt.json'

const CATALOGUES: Record<string, Record<string, string>> = { en, fr, pt }
const FALLBACK = 'en'

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string

export function pickLanguage(configLanguage?: string, hassLanguage?: string): string {
  for (const candidate of [configLanguage, hassLanguage]) {
    if (!candidate) continue
    const base = candidate.toLowerCase().split('-')[0]
    if (base && CATALOGUES[base]) return base
  }
  return FALLBACK
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole)
}

export function createTranslator(language: string): TranslateFn {
  const primary = CATALOGUES[language] ?? CATALOGUES[FALLBACK]
  const fallback = CATALOGUES[FALLBACK]
  return (key, vars) => {
    const template = primary[key] ?? fallback[key]
    return template === undefined ? key : interpolate(template, vars)
  }
}
