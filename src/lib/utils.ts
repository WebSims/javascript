export { cn } from "cn"

// Import package.json directly
import packageJson from '../../package.json'

export const getAppVersion = (): string => {
  return packageJson.version
}

// On Cloudflare preview builds: the branch and commit the build came from
export const getAppBuild = (): string => {
  const branch = import.meta.env.CF_PAGES_BRANCH
  const commit = import.meta.env.CF_PAGES_COMMIT_SHA
  if (!branch || !commit || branch === 'main') return ''
  return `${branch} · ${commit.slice(0, 7)}`
}
