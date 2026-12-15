import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

export const libraryRoot = resolve(process.env.PORTFOLIO_LIBRARY || 'library.local')
export const siteName = process.env.PORTFOLIO_NAME?.trim() || 'Your Name'
const parts = siteName.split(/\s+/)
export const brand = { first: parts.shift(), last: parts.join(' ') }
export const description = process.env.PORTFOLIO_DESCRIPTION || 'Selected work'
export const repository = process.env.PORTFOLIO_REPOSITORY?.trim() || ''
export const branch = 'portfolio'
const owner = repository.split('/')[0]
if (
  repository &&
  (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(owner) ||
    repository.toLowerCase() !== owner.toLowerCase() + '/' + owner.toLowerCase() + '.github.io')
) {
  throw new Error('PORTFOLIO_REPOSITORY 应为 owner/owner.github.io')
}
export const origin = repository ? 'https://' + owner.toLowerCase() + '.github.io' : 'https://example.org'
