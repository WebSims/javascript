export { cn } from "cn"

// Import package.json directly
import packageJson from '../../package.json'

export const getAppVersion = (): string => {
  return packageJson.version
}
