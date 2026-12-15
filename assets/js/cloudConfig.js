/**
 * Elite Logistics Dispatch TMS - Cloud Sync Configuration
 * Defaults to local-first simulated mode; supply your own Supabase, MongoDB, or Firebase credentials in Settings.
 */

const CLOUD_CONFIG = {
  provider: 'simulated',
  supabase: {
    url: '',
    anonKey: ''
  },
  mongodb: {
    endpoint: '',
    apiKey: '',
    dataSource: 'Cluster0',
    database: 'elite_dispatch_tms'
  },
  firebase: {
    databaseUrl: ''
  },
  autoSyncIntervalSec: 15,
  enableEmailIsolation: true
};

window.CLOUD_CONFIG = CLOUD_CONFIG;
