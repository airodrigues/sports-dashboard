export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  GARMIN_PERSONAL_API_KEY: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  DEV_BYPASS_ACCESS?: string;
}
