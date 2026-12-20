/**
 * Gera public/data/cities.tsv (cidades com 5 mil habitantes ou mais) para a busca instantânea.
 * Dados: GeoNames (CC BY 4.0), via o pacote all-the-cities (MIT).
 * Uso: npm i --no-save all-the-cities@3.1.0 && node scripts/build-cities.mjs
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const cities = require('all-the-cities')
const lines = cities
  .filter((c) => c.population >= 5000)
  .sort((a, b) => b.population - a.population)
  .map((c) => [c.name, c.country, c.loc.coordinates[0].toFixed(3), c.loc.coordinates[1].toFixed(3), c.population].join('\t'))
writeFileSync(new URL('../public/data/cities.tsv', import.meta.url), lines.join('\n'))
console.log(lines.length, 'cidades')
