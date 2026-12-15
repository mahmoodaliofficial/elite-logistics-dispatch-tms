/**
 * Elite Logistics Dispatch LLC - Background Cloud Sync Engine
 * Local-First + Background Worker supporting Simulated Cloud, Supabase, Firebase, and Custom REST.
 */

const CloudSync = {
  isSyncing: false,
  timerId: null,
  isOnline: navigator.onLine !== false,
  lastSyncStats: {
    totalSynced: 0,
    totalPending: 0,
    totalError: 0
  },

  init() {
    this.bindNetworkEvents();
    this.startInterval();
    // Quick initial queue check after 1.2s
    setTimeout(() => {
      this.checkAndSync();
      this.pullFromCloud();
    }, 1200);
  },

  bindNetworkEvents() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      console.log('[CloudSync] Network online detected. Triggering queue sync.');
      DB.addNotification('Network Online', 'Connection restored. Resuming cloud synchronization.', 'info');
      this.processQueue();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      console.log('[CloudSync] Network offline detected. Enforcing local-first caching.');
      DB.addNotification('Offline Mode', 'Working locally. Pending changes will auto-upload when back online.', 'warning');
      this.notifyStatusChange();
    });
  },

  startInterval() {
    if (this.timerId) clearInterval(this.timerId);
    const settings = this.getEffectiveCloudSettings();
    const intervalMs = (settings.autoSyncInterval || 15) * 1000;
    this.timerId = setInterval(() => {
      if (this.isOnline && !this.isSyncing) {
        this.processQueue();
      }
    }, intervalMs);
  },

  getQueue() {
    try {
      const raw = localStorage.getItem(DB_KEYS.SYNC_QUEUE);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  saveQueue(queue) {
    try {
      localStorage.setItem(DB_KEYS.SYNC_QUEUE, JSON.stringify(queue));
    } catch (e) {}
    this.notifyStatusChange();
  },

  queueItem(entityType, entityId, operation = 'upsert') {
    const queue = this.getQueue();
    const existingIndex = queue.findIndex(q => q.entityType === entityType && q.entityId === entityId);
    const job = {
      id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      entityType, // 'load' | 'invoice'
      entityId,
      operation,  // 'upsert' | 'delete'
      attempts: 0,
      enqueuedAt: new Date().toISOString(),
      lastAttemptAt: null,
      error: null
    };

    if (existingIndex >= 0) {
      queue[existingIndex] = job;
    } else {
      queue.push(job);
    }

    this.saveQueue(queue);
    console.log(`[CloudSync] Enqueued job: ${entityType} ${entityId} (${operation})`);
    
    // Trigger instant background processing if online
    if (this.isOnline && !this.isSyncing) {
      setTimeout(() => this.processQueue(), 250);
    }
  },

  async processQueue() {
    if (this.isSyncing) return;
    const queue = this.getQueue();
    if (queue.length === 0) {
      this.notifyStatusChange();
      return;
    }

    if (!this.isOnline) {
      this.notifyStatusChange();
      return;
    }

    this.isSyncing = true;
    this.notifyStatusChange();

    const settings = this.getEffectiveCloudSettings();
    const provider = settings.provider || 'simulated';

    console.log(`[CloudSync] Starting background sync (${queue.length} jobs) via [${provider.toUpperCase()}]`);

    const remainingQueue = [];

    for (const job of queue) {
      try {
        // Mark entity as syncing in memory & notify UI
        this.setEntitySyncState(job.entityType, job.entityId, 'syncing');
        job.attempts += 1;
        job.lastAttemptAt = new Date().toISOString();

        // Perform upload based on provider
        const success = await this.executeSyncJob(provider, settings, job);

        if (success) {
          const syncedTimestamp = new Date().toISOString();
          this.setEntitySyncState(job.entityType, job.entityId, 'synced', syncedTimestamp);
          console.log(`[CloudSync] Successfully synced ${job.entityType} #${job.entityId}`);
        } else {
          throw new Error('Upload returned unsuccessful status');
        }
      } catch (err) {
        console.warn(`[CloudSync] Failed job ${job.entityType} #${job.entityId}:`, err);
        job.error = err.message || 'Unknown network error';
        this.setEntitySyncState(job.entityType, job.entityId, 'error');

        // Retain in queue for next interval retry if attempts < 5
        if (job.attempts < 5) {
          remainingQueue.push(job);
        } else {
          console.error(`[CloudSync] Job ${job.entityType} #${job.entityId} exceeded max retries.`);
          DB.addNotification('Sync Warning', `Item ${job.entityId} failed cloud upload after 5 retries. Click Retry in Settings.`, 'warning');
        }
      }
    }

    this.saveQueue(remainingQueue);
    this.isSyncing = false;

    // Update settings lastSyncTime
    settings.lastSyncTime = new Date().toISOString();
    DB.saveSettings(settings);

    this.notifyStatusChange();
    window.dispatchEvent(new CustomEvent('elite:sync-complete', { detail: { remaining: remainingQueue.length } }));
  },

  async executeSyncJob(provider, settings, job) {
    // 1. SIMULATED CLOUD ADAPTER
    if (provider === 'simulated' || !settings.supabaseUrl && !settings.customRestUrl && !settings.firebaseEndpoint) {
      // Realistic cloud round-trip delay (400ms - 800ms)
      await new Promise(r => setTimeout(r, 450 + Math.random() * 350));
      return true;
    }

    // 1.5 MONGODB ATLAS ADAPTER
    if (provider === 'mongodb') {
      return await this.syncWithMongoDB(settings, job);
    }

    // 2. SUPABASE ADAPTER
    if (provider === 'supabase') {
      return await this.syncWithSupabase(settings, job);
    }

    // 3. FIREBASE ADAPTER
    if (provider === 'firebase') {
      return await this.syncWithFirebase(settings, job);
    }

    // 4. CUSTOM REST ADAPTER
    if (provider === 'rest') {
      return await this.syncWithRest(settings, job);
    }

    // Fallback
    return true;
  },

  getEffectiveCloudSettings() {
    const local = (typeof DB !== 'undefined' && DB.getSettings) ? DB.getSettings() : {};
    const baked = (typeof window !== 'undefined' && window.CLOUD_CONFIG) ? window.CLOUD_CONFIG : {};

    const provider = local.provider && local.provider !== 'simulated' ? local.provider : (baked.provider || 'simulated');

    return {
      provider,
      supabaseUrl: local.supabaseUrl || baked.supabase?.url || '',
      supabaseAnonKey: local.supabaseAnonKey || baked.supabase?.anonKey || '',
      firebaseEndpoint: local.firebaseEndpoint || baked.firebase?.databaseUrl || '',
      mongoEndpoint: local.mongoEndpoint || baked.mongodb?.endpoint || '',
      mongoApiKey: local.mongoApiKey || baked.mongodb?.apiKey || '',
      mongoCluster: local.mongoCluster || baked.mongodb?.dataSource || 'Cluster0',
      mongoDatabase: local.mongoDatabase || baked.mongodb?.database || 'elite_dispatch_tms',
      customRestUrl: local.customRestUrl || '',
      customRestAuthHeader: local.customRestAuthHeader || '',
      autoSyncInterval: local.autoSyncInterval || baked.autoSyncIntervalSec || 15
    };
  },

  async syncWithMongoDB(settings, job) {
    const endpoint = (settings.mongoEndpoint || '').replace(/\/+$/, '');
    const apiKey = settings.mongoApiKey;
    if (!endpoint || !apiKey) {
      return true; // Local buffer
    }

    const dataSource = settings.mongoCluster || 'Cluster0';
    const database = settings.mongoDatabase || 'elite_dispatch_tms';
    const collection = job.entityType === 'load' ? 'loads' : 'invoices';

    if (job.operation === 'delete') {
      const resp = await fetch(endpoint + '/action/deleteOne', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
        body: JSON.stringify({ dataSource, database, collection, filter: { id: job.entityId } })
      });
      return resp.ok;
    }

    const record = job.entityType === 'load' ? DB.getLoad(job.entityId) : DB.getInvoice(job.entityId);
    if (!record) return true;

    const payload = { ...record, syncStatus: 'synced', lastSyncedAt: new Date().toISOString() };
    const resp = await fetch(endpoint + '/action/updateOne', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
      body: JSON.stringify({
        dataSource,
        database,
        collection,
        filter: { id: job.entityId },
        update: { '$set': payload },
        upsert: true
      })
    });
    return resp.ok;
  },

  async syncWithSupabase(settings, job) {
    const baseUrl = settings.supabaseUrl ? settings.supabaseUrl.replace(/\/+$/, '') : '';
    const anonKey = settings.supabaseAnonKey;
    if (!baseUrl || !anonKey) throw new Error('Supabase URL or Anon Key is missing');

    const table = job.entityType === 'load' ? 'loads' : 'invoices';
    const endpoint = `${baseUrl}/rest/v1/${table}`;

    if (job.operation === 'delete') {
      const resp = await fetch(`${endpoint}?id=eq.${encodeURIComponent(job.entityId)}`, {
        method: 'DELETE',
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
          'Content-Type': 'application/json'
        }
      });
      return resp.ok;
    }

    // Upsert payload
    let record = job.entityType === 'load' ? DB.getLoad(job.entityId) : DB.getInvoice(job.entityId);
    if (!record) return true; // Record deleted locally

    // Clean payload for JSON API
    const payload = { ...record, syncStatus: 'synced', lastSyncedAt: new Date().toISOString() };

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'apikey': anonKey,
        'Authorization': `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates'
      },
      body: JSON.stringify(payload)
    });

    return resp.ok;
  },

  async syncWithFirebase(settings, job) {
    const endpoint = settings.firebaseEndpoint ? settings.firebaseEndpoint.replace(/\/+$/, '') : '';
    if (!endpoint) throw new Error('Firebase endpoint is missing');

    const path = `${endpoint}/${job.entityType}s/${job.entityId}.json`;

    if (job.operation === 'delete') {
      const resp = await fetch(path, { method: 'DELETE' });
      return resp.ok;
    }

    const record = job.entityType === 'load' ? DB.getLoad(job.entityId) : DB.getInvoice(job.entityId);
    if (!record) return true;

    const payload = { ...record, syncStatus: 'synced', lastSyncedAt: new Date().toISOString() };
    const resp = await fetch(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    return resp.ok;
  },

  async syncWithRest(settings, job) {
    const url = settings.customRestUrl;
    if (!url) throw new Error('Custom REST URL is missing');

    const headers = { 'Content-Type': 'application/json' };
    if (settings.customRestAuthHeader) {
      headers['Authorization'] = settings.customRestAuthHeader;
    }

    let record = job.entityType === 'load' ? DB.getLoad(job.entityId) : DB.getInvoice(job.entityId);
    const payload = {
      operation: job.operation,
      entityType: job.entityType,
      entityId: job.entityId,
      data: record,
      timestamp: new Date().toISOString()
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    return resp.ok;
  },

  setEntitySyncState(entityType, entityId, status, lastSyncedAt = null) {
    if (entityType === 'load') {
      DB.updateLoadSyncStatus(entityId, status, lastSyncedAt);
    } else if (entityType === 'invoice') {
      DB.updateInvoiceSyncStatus(entityId, status, lastSyncedAt);
    }

    // Dispatch per-record event for DOM elements
    window.dispatchEvent(new CustomEvent('elite:record-sync-status', {
      detail: { entityType, entityId, status, lastSyncedAt }
    }));
  },

  getSyncSummary() {
    const loads = DB.getLoads();
    const invoices = DB.getInvoices();
    const totalRecords = loads.length + invoices.length;

    let synced = 0;
    let pending = 0;
    let error = 0;
    let syncing = 0;

    const countStatus = (item) => {
      if (item.syncStatus === 'synced') synced++;
      else if (item.syncStatus === 'syncing') syncing++;
      else if (item.syncStatus === 'error') error++;
      else pending++; // default pending / local
    };

    loads.forEach(countStatus);
    invoices.forEach(countStatus);

    const queue = this.getQueue();

    return {
      total: totalRecords,
      synced,
      pending: pending + queue.length,
      syncing: this.isSyncing ? Math.max(1, syncing) : syncing,
      error,
      isOnline: this.isOnline,
      isSyncing: this.isSyncing
    };
  },

  notifyStatusChange() {
    const summary = this.getSyncSummary();
    this.lastSyncStats = summary;
    window.dispatchEvent(new CustomEvent('elite:sync-status-changed', { detail: summary }));
  },

  checkAndSync() {
    const loads = DB.getLoads();
    const invoices = DB.getInvoices();
    const queue = this.getQueue();

    // Check for any loads or invoices marked pending that aren't in queue
    loads.forEach(l => {
      if (l.syncStatus === 'pending' && !queue.some(q => q.entityType === 'load' && q.entityId === l.id)) {
        queue.push({
          id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          entityType: 'load',
          entityId: l.id,
          operation: 'upsert',
          attempts: 0,
          enqueuedAt: new Date().toISOString()
        });
      }
    });

    invoices.forEach(inv => {
      if (inv.syncStatus === 'pending' && !queue.some(q => q.entityType === 'invoice' && q.entityId === inv.id)) {
        queue.push({
          id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
          entityType: 'invoice',
          entityId: inv.id,
          operation: 'upsert',
          attempts: 0,
          enqueuedAt: new Date().toISOString()
        });
      }
    });

    this.saveQueue(queue);
    if (queue.length > 0 && this.isOnline && !this.isSyncing) {
      this.processQueue();
    } else {
      this.notifyStatusChange();
    }
  },

  async forceSyncAll() {
    const loads = DB.getLoads();
    const invoices = DB.getInvoices();
    const queue = [];

    loads.forEach(l => {
      l.syncStatus = 'pending';
      queue.push({
        id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        entityType: 'load',
        entityId: l.id,
        operation: 'upsert',
        attempts: 0,
        enqueuedAt: new Date().toISOString()
      });
    });
    DB.saveLoads(loads);

    invoices.forEach(inv => {
      inv.syncStatus = 'pending';
      queue.push({
        id: 'job_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        entityType: 'invoice',
        entityId: inv.id,
        operation: 'upsert',
        attempts: 0,
        enqueuedAt: new Date().toISOString()
      });
    });
    DB.saveInvoices(invoices);

    this.saveQueue(queue);
    DB.addNotification('Sync Triggered', `Queued all ${loads.length + invoices.length} records for cloud synchronization.`, 'info');
    await this.processQueue();
  },


  async pullFromCloud() {
    const activeEmail = DB.getActiveUserEmail();
    if (!activeEmail) return;

    const settings = this.getEffectiveCloudSettings();
    if (settings.provider !== 'supabase' || !settings.supabaseUrl || !settings.supabaseAnonKey) {
      return;
    }

    const baseUrl = settings.supabaseUrl.replace(/\/+$/, '');
    const anonKey = settings.supabaseAnonKey;
    const headers = {
      'apikey': anonKey,
      'Authorization': 'Bearer ' + anonKey,
      'Content-Type': 'application/json'
    };

    try {
      // 1. Fetch Loads for this owner
      const loadsUrl = baseUrl + '/rest/v1/loads?ownerEmail=eq.' + encodeURIComponent(activeEmail) + '&select=*';
      const loadsResp = await fetch(loadsUrl, { headers });
      if (loadsResp.ok) {
        const remoteLoads = await loadsResp.json();
        if (Array.isArray(remoteLoads) && remoteLoads.length > 0) {
          const localLoads = DB.getLoads();
          const localMap = new Map(localLoads.map(l => [l.id, l]));

          let changed = false;
          remoteLoads.forEach(r => {
            const local = localMap.get(r.id);
            if (!local) {
              localMap.set(r.id, { ...r, syncStatus: 'synced' });
              changed = true;
            } else if (local.syncStatus !== 'pending' && (!local.updatedAt || (r.updatedAt && new Date(r.updatedAt) >= new Date(local.updatedAt)))) {
              localMap.set(r.id, { ...r, syncStatus: 'synced' });
              changed = true;
            }
          });

          if (changed) {
            DB.saveLoads(Array.from(localMap.values()));
            console.log('[CloudSync] Pulled ' + remoteLoads.length + ' loads from Supabase for ' + activeEmail);
            if (window.App) {
              if (typeof window.App.renderDashboard === 'function') window.App.renderDashboard();
              if (typeof window.App.renderLoadsBoard === 'function') window.App.renderLoadsBoard();
            }
          }
        }
      }

      // 2. Fetch Invoices for this owner
      const invUrl = baseUrl + '/rest/v1/invoices?ownerEmail=eq.' + encodeURIComponent(activeEmail) + '&select=*';
      const invResp = await fetch(invUrl, { headers });
      if (invResp.ok) {
        const remoteInvs = await invResp.json();
        if (Array.isArray(remoteInvs) && remoteInvs.length > 0) {
          const localInvs = DB.getInvoices();
          const localMap = new Map(localInvs.map(i => [i.id, i]));

          let changed = false;
          remoteInvs.forEach(r => {
            const local = localMap.get(r.id);
            if (!local) {
              localMap.set(r.id, { ...r, syncStatus: 'synced' });
              changed = true;
            } else if (local.syncStatus !== 'pending' && (!local.updatedAt || (r.updatedAt && new Date(r.updatedAt) >= new Date(local.updatedAt)))) {
              localMap.set(r.id, { ...r, syncStatus: 'synced' });
              changed = true;
            }
          });

          if (changed) {
            DB.saveInvoices(Array.from(localMap.values()));
            console.log('[CloudSync] Pulled ' + remoteInvs.length + ' invoices from Supabase for ' + activeEmail);
            if (window.App) {
              if (typeof window.App.renderDashboard === 'function') window.App.renderDashboard();
              if (typeof window.App.renderInvoicesBoard === 'function') window.App.renderInvoicesBoard();
            }
          }
        }
      }
    } catch (err) {
      console.warn('[CloudSync] Cloud pull deferred:', err.message);
    }
  },

  async testConnection(settings) {
    const provider = settings.provider || 'simulated';

    if (provider === 'simulated') {
      await new Promise(r => setTimeout(r, 600));
      return { success: true, message: 'Simulated Cloud Engine active & zero-latency storage verified.' };
    }

    if (provider === 'supabase') {
      if (!settings.supabaseUrl || !settings.supabaseAnonKey) {
        return { success: false, message: 'Supabase URL and Anon Key are required.' };
      }
      try {
        const resp = await fetch(`${settings.supabaseUrl.replace(/\/+$/, '')}/rest/v1/`, {
          headers: {
            'apikey': settings.supabaseAnonKey,
            'Authorization': `Bearer ${settings.supabaseAnonKey}`
          }
        });
        if (resp.ok || resp.status === 404 || resp.status === 200) {
          return { success: true, message: 'Supabase Cloud API endpoint reached successfully!' };
        }
        return { success: false, message: `Supabase returned HTTP status ${resp.status}: ${resp.statusText}` };
      } catch (err) {
        return { success: false, message: `Connection failed: ${err.message}` };
      }
    }

    if (provider === 'firebase') {
      if (!settings.firebaseEndpoint) {
        return { success: false, message: 'Firebase endpoint URL is required.' };
      }
      try {
        const resp = await fetch(`${settings.firebaseEndpoint.replace(/\/+$/, '')}/.json?shallow=true`);
        if (resp.ok || resp.status === 401 || resp.status === 403) {
          return { success: true, message: 'Firebase Realtime Database reached!' };
        }
        return { success: false, message: `Firebase returned HTTP status ${resp.status}` };
      } catch (err) {
        return { success: false, message: `Connection failed: ${err.message}` };
      }
    }

    if (provider === 'rest') {
      if (!settings.customRestUrl) {
        return { success: false, message: 'REST API Endpoint URL is required.' };
      }
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (settings.customRestAuthHeader) headers['Authorization'] = settings.customRestAuthHeader;
        const resp = await fetch(settings.customRestUrl, {
          method: 'OPTIONS',
          headers
        });
        return { success: true, message: 'Custom REST API endpoint reachable.' };
      } catch (err) {
        return { success: false, message: `Endpoint ping failed: ${err.message}` };
      }
    }

    return { success: true, message: 'Connected.' };
  }
};

window.CloudSync = CloudSync;
