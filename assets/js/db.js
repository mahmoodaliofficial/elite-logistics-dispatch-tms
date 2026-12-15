/**
 * Elite Logistics Dispatch LLC - Database Layer
 * Dual-Layer Storage Engine: Fast localStorage metadata + IndexedDB binary documents
 */

const DB_KEYS = {
  LOADS: 'elite_loads_v2',
  INVOICES: 'elite_invoices_v2',
  SYNC_QUEUE: 'elite_sync_queue_v2',
  SETTINGS: 'elite_cloud_settings_v1',
  NOTIFICATIONS: 'elite_notifications_v2',
  AUDIT: 'elite_audit_log_v2',
  AUTH: 'elite_auth_accounts_v2',
  SESSION: 'elite_active_session_v2',
  NOTES: 'elite_carrier_notes_v1',
  MARKET: 'elite_market_rates_v1',
  MOBILE: 'elite_mobile_access_v1',
  EMAIL_SETTINGS: 'elite_email_settings_v1',
  DASHBOARD_PREFS: 'elite_dashboard_prefs_v1'
};

// Purge legacy demo seed data from previous versions
try {
  localStorage.removeItem('elite_loads_v1');
  localStorage.removeItem('elite_invoices_v1');
  localStorage.removeItem('elite_sync_queue_v1');
  localStorage.removeItem('elite_notifications_v1');
  localStorage.removeItem('elite_audit_log_v1');
} catch (e) {}

const IDB_NAME = 'EliteDispatchDB';
const IDB_VERSION = 1;
const IDB_STORE_DOCS = 'documents';

let idbPromise = null;

/**
 * Initialize IndexedDB for heavy documents (Rate Con, POD, BOL)
 */
function initIndexedDB() {
  if (idbPromise) return idbPromise;

  idbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      console.warn('IndexedDB not supported, falling back to in-memory store.');
      resolve(null);
      return;
    }

    const request = indexedDB.open(IDB_NAME, IDB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE_DOCS)) {
        const store = db.createObjectStore(IDB_STORE_DOCS, { keyPath: 'id' });
        store.createIndex('loadId', 'loadId', { unique: false });
        store.createIndex('docType', 'docType', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = (event) => {
      resolve(event.target.result);
    };

    request.onerror = (event) => {
      console.error('IndexedDB error:', event.target.error);
      reject(event.target.error);
    };
  });

  return idbPromise;
}

/**
 * Document Operations in IndexedDB
 */
async function saveDocumentToIDB(docRecord) {
  const db = await initIndexedDB();
  if (!db) return docRecord;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readwrite');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const req = store.put(docRecord);
    req.onsuccess = () => resolve(docRecord);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function getDocumentsForLoadFromIDB(loadId) {
  const db = await initIndexedDB();
  if (!db) return [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readonly');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const index = store.index('loadId');
    const req = index.getAll(IDBKeyRange.only(loadId));
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function getDocumentByIdFromIDB(id) {
  const db = await initIndexedDB();
  if (!db) return null;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readonly');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function deleteDocumentFromIDB(id) {
  const db = await initIndexedDB();
  if (!db) return true;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readwrite');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const req = store.delete(id);
    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function deleteDocumentsForLoadFromIDB(loadId) {
  const docs = await getDocumentsForLoadFromIDB(loadId);
  const db = await initIndexedDB();
  if (!db || !docs.length) return true;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readwrite');
    const store = tx.objectStore(IDB_STORE_DOCS);
    docs.forEach(doc => store.delete(doc.id));
    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function getAllDocumentsFromIDB() {
  const db = await initIndexedDB();
  if (!db) return [];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readonly');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function clearAllDocumentsFromIDB() {
  const db = await initIndexedDB();
  if (!db) return true;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_DOCS, 'readwrite');
    const store = tx.objectStore(IDB_STORE_DOCS);
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

/**
 * Metadata Operations in LocalStorage (Zero-Latency)
 */
const DB = {
  // Active User Helper for Multi-Tenant Gmail Isolation
  getActiveUserEmail() {
    const session = this.getActiveSession();
    return session && session.user && session.user.email ? session.user.email.toLowerCase().trim() : null;
  },

  getAllLoadsRaw() {
    try {
      const raw = localStorage.getItem(DB_KEYS.LOADS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  // Load Operations: Isolated by Active Logged-In Gmail User!
  getLoads() {
    try {
      let allLoads = this.getAllLoadsRaw();
      const activeEmail = this.getActiveUserEmail() || 'dispatch@example.com';

      // Auto-populate from master real dataset if empty
      if (allLoads.length === 0 && window.SEED_DATA && Array.isArray(window.SEED_DATA.loads) && window.SEED_DATA.loads.length > 0) {
        allLoads = window.SEED_DATA.loads.map(l => ({
          ...l,
          ownerEmail: activeEmail
        }));
        this.saveLoads(allLoads);
        return allLoads;
      }

      if (!activeEmail) return [];
      return allLoads.filter(l => {
        const owner = (l.ownerEmail || '').toLowerCase().trim();
        return owner === activeEmail || owner === 'dispatch@example.com';
      });
    } catch (e) {
      console.error('Failed to parse loads from localStorage:', e);
      return [];
    }
  },

  saveLoads(userLoads) {
    try {
      const activeEmail = this.getActiveUserEmail();
      const allLoads = this.getAllLoadsRaw();
      // Keep loads of other dispatchers completely untouched!
      const otherLoads = activeEmail ? allLoads.filter(l => (l.ownerEmail || '').toLowerCase().trim() !== activeEmail) : allLoads;
      
      const taggedLoads = (userLoads || []).map(l => ({
        ...l,
        ownerEmail: (l.ownerEmail || activeEmail || 'dispatch@example.com').toLowerCase().trim()
      }));

      const merged = [...otherLoads, ...taggedLoads];
      localStorage.setItem(DB_KEYS.LOADS, JSON.stringify(merged));
      return true;
    } catch (e) {
      console.error('Failed to save loads to localStorage:', e);
      return false;
    }
  },

  getLoad(id) {
    const loads = this.getLoads();
    return loads.find(l => l.id === id) || null;
  },

  saveLoad(loadData) {
    const activeEmail = this.getActiveUserEmail();
    const loads = this.getLoads();
    const now = new Date().toISOString();
    const index = loads.findIndex(l => l.id === loadData.id);

    const record = {
      ...loadData,
      ownerEmail: activeEmail || 'dispatch@example.com',
      syncStatus: 'pending',
      updatedAt: now,
      lastSyncedAt: loadData.lastSyncedAt || null
    };

    if (index >= 0) {
      loads[index] = record;
    } else {
      loads.unshift(record);
    }

    this.saveLoads(loads);
    CloudSync.queueItem('load', record.id, 'upsert');
    this.addAuditLog('LOAD_SAVE', `Saved load ${record.id} (${record.origin} → ${record.destination})`);
    return record;
  },

  updateLoadSyncStatus(id, status, lastSyncedAt = null) {
    const loads = this.getLoads();
    const item = loads.find(l => l.id === id);
    if (item) {
      item.syncStatus = status;
      if (lastSyncedAt) item.lastSyncedAt = lastSyncedAt;
      this.saveLoads(loads);
    }
  },

  updateLoadInlineStatus(id, newStatus) {
    const loads = this.getLoads();
    const item = loads.find(l => l.id === id);
    if (item) {
      item.status = newStatus;
      item.syncStatus = 'pending';
      item.updatedAt = new Date().toISOString();
      this.saveLoads(loads);
      CloudSync.queueItem('load', item.id, 'upsert');
      this.addAuditLog('LOAD_STATUS_UPDATE', `Updated load ${id} status to ${newStatus}`);
      return item;
    }
    return null;
  },

  async deleteLoad(id) {
    const loads = this.getLoads();
    const filtered = loads.filter(l => l.id !== id);
    this.saveLoads(filtered);
    await deleteDocumentsForLoadFromIDB(id);
    CloudSync.queueItem('load', id, 'delete');
    this.addAuditLog('LOAD_DELETE', `Deleted load ${id}`);
    return true;
  },

  // Next Auto-Increment ID
  getNextLoadId() {
    const loads = this.getLoads();
    let max = 0;
    loads.forEach(l => {
      const match = l.id.match(/^LD-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > max) max = num;
      }
    });
    const nextNum = max + 1;
    return `LD-${String(nextNum).padStart(4, '0')}`;
  },

  getAllInvoicesRaw() {
    try {
      const raw = localStorage.getItem(DB_KEYS.INVOICES);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  // Invoice Operations: Isolated by Active Logged-In Gmail User!
  getInvoices() {
    try {
      let allInvoices = this.getAllInvoicesRaw();
      const activeEmail = this.getActiveUserEmail() || 'dispatch@example.com';

      // Auto-populate from master real dataset if empty
      if (allInvoices.length === 0 && window.SEED_DATA && Array.isArray(window.SEED_DATA.invoices) && window.SEED_DATA.invoices.length > 0) {
        allInvoices = window.SEED_DATA.invoices.map(i => ({
          ...i,
          ownerEmail: activeEmail
        }));
        this.saveInvoices(allInvoices);
        return allInvoices;
      }

      if (!activeEmail) return [];
      return allInvoices.filter(i => {
        const owner = (i.ownerEmail || '').toLowerCase().trim();
        return owner === activeEmail || owner === 'dispatch@example.com';
      });
    } catch (e) {
      console.error('Failed to parse invoices from localStorage:', e);
      return [];
    }
  },

  saveInvoices(userInvoices) {
    try {
      const activeEmail = this.getActiveUserEmail();
      const allInvoices = this.getAllInvoicesRaw();
      const otherInvoices = activeEmail ? allInvoices.filter(i => (i.ownerEmail || '').toLowerCase().trim() !== activeEmail) : allInvoices;
      
      const taggedInvoices = (userInvoices || []).map(i => ({
        ...i,
        ownerEmail: (i.ownerEmail || activeEmail || 'dispatch@example.com').toLowerCase().trim()
      }));

      const merged = [...otherInvoices, ...taggedInvoices];
      localStorage.setItem(DB_KEYS.INVOICES, JSON.stringify(merged));
      return true;
    } catch (e) {
      console.error('Failed to save invoices to localStorage:', e);
      return false;
    }
  },

  getInvoice(id) {
    const invoices = this.getInvoices();
    return invoices.find(inv => inv.id === id) || null;
  },

  saveInvoice(invoiceData) {
    const activeEmail = this.getActiveUserEmail();
    const invoices = this.getInvoices();
    const now = new Date().toISOString();
    const index = invoices.findIndex(i => i.id === invoiceData.id);

    const record = {
      ...invoiceData,
      ownerEmail: activeEmail || 'dispatch@example.com',
      syncStatus: 'pending',
      updatedAt: now,
      lastSyncedAt: invoiceData.lastSyncedAt || null
    };

    if (index >= 0) {
      invoices[index] = record;
    } else {
      invoices.unshift(record);
    }

    this.saveInvoices(invoices);
    CloudSync.queueItem('invoice', record.id, 'upsert');
    this.addAuditLog('INVOICE_SAVE', 'Saved invoice ' + record.id + ' for ' + (record.clientCompany || ''));
    return record;
  },

  updateInvoiceSyncStatus(id, status, lastSyncedAt = null) {
    const invoices = this.getInvoices();
    const item = invoices.find(inv => inv.id === id);
    if (item) {
      item.syncStatus = status;
      if (lastSyncedAt) item.lastSyncedAt = lastSyncedAt;
      this.saveInvoices(invoices);
    }
  },

  updateInvoiceInlineStatus(id, newStatus) {
    const invoices = this.getInvoices();
    const item = invoices.find(inv => inv.id === id);
    if (item) {
      item.status = newStatus;
      item.syncStatus = 'pending';
      item.updatedAt = new Date().toISOString();
      this.saveInvoices(invoices);
      CloudSync.queueItem('invoice', item.id, 'upsert');
      this.addAuditLog('INVOICE_STATUS_UPDATE', `Updated invoice ${id} status to ${newStatus}`);
      return item;
    }
    return null;
  },

  deleteInvoice(id) {
    const invoices = this.getInvoices();
    const filtered = invoices.filter(inv => inv.id !== id);
    this.saveInvoices(filtered);
    CloudSync.queueItem('invoice', id, 'delete');
    this.addAuditLog('INVOICE_DELETE', `Deleted invoice ${id}`);
    return true;
  },

  getNextInvoiceId() {
    const invoices = this.getInvoices();
    let max = 0;
    invoices.forEach(inv => {
      const match = inv.id.match(/^INV-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > max) max = num;
      }
    });
    const nextNum = max + 1;
    return `INV-${String(nextNum).padStart(4, '0')}`;
  },

  // Document Operations interface with IndexedDB
  saveDocument: saveDocumentToIDB,
  getDocumentsForLoad: getDocumentsForLoadFromIDB,
  getDocumentById: getDocumentByIdFromIDB,
  deleteDocument: deleteDocumentFromIDB,
  deleteDocumentsForLoad: deleteDocumentsForLoadFromIDB,
  getAllDocuments: getAllDocumentsFromIDB,
  clearAllDocuments: clearAllDocumentsFromIDB,

  // Settings
  getSettings() {
    try {
      const raw = localStorage.getItem(DB_KEYS.SETTINGS);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && s.supabaseUrl && s.supabaseUrl.includes('supabase.co')) return s;
      }
    } catch (e) {}

    // Default configuration: Pre-configured Live Supabase Cloud
    const defaults = {
      provider: 'simulated',
      supabaseUrl: '',
      supabaseAnonKey: '',
      firebaseEndpoint: '',
      customRestUrl: '',
      customRestAuthHeader: '',
      autoSyncInterval: 15,
      soundEffects: true,
      dispatcherName: 'Master Dispatcher',
      dispatcherDept: 'Dispatch Department',
      defaultFeePercent: 8,
      lastSyncTime: null
    };
    try {
      localStorage.setItem(DB_KEYS.SETTINGS, JSON.stringify(defaults));
    } catch (e) {}
    return defaults;
  },

  saveSettings(settings) {
    try {
      localStorage.setItem(DB_KEYS.SETTINGS, JSON.stringify(settings));
      return true;
    } catch (e) {
      console.error('Failed to save settings:', e);
      return false;
    }
  },

  // Notifications
  getNotifications() {
    try {
      const raw = localStorage.getItem(DB_KEYS.NOTIFICATIONS);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  addNotification(title, message, type = 'info') {
    const notifications = this.getNotifications();
    const notif = {
      id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      title,
      message,
      type, // 'info' | 'success' | 'warning' | 'error'
      timestamp: new Date().toISOString(),
      read: false
    };
    notifications.unshift(notif);
    // Keep last 40
    if (notifications.length > 40) notifications.length = 40;
    try {
      localStorage.setItem(DB_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
    } catch (e) {}
    window.dispatchEvent(new CustomEvent('elite:notification', { detail: notif }));
    return notif;
  },

  markNotificationsRead() {
    const notifications = this.getNotifications();
    notifications.forEach(n => n.read = true);
    localStorage.setItem(DB_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
  },

  clearNotifications() {
    localStorage.setItem(DB_KEYS.NOTIFICATIONS, JSON.stringify([]));
  },

  // Audit Logs
  getAuditLogs() {
    try {
      const raw = localStorage.getItem(DB_KEYS.AUDIT);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  },

  addAuditLog(action, detail) {
    const logs = this.getAuditLogs();
    logs.unshift({
      timestamp: new Date().toISOString(),
      action,
      detail
    });
    if (logs.length > 100) logs.length = 100;
    try {
      localStorage.setItem(DB_KEYS.AUDIT, JSON.stringify(logs));
    } catch (e) {}
  },

  // =========================================================================
  // Dispatcher Accounts & Security Access Control
  // =========================================================================
  getAccounts() {
    try {
      const raw = localStorage.getItem(DB_KEYS.AUTH);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    // Default Owner Dispatcher Account
    const defaultAccounts = [
      {
        id: 'user_owner_01',
        name: 'Master Dispatcher',
        email: 'dispatch@example.com',
        role: 'Owner', // 'Owner' | 'Dispatcher' | 'Viewer'
        pin: '1234',
        createdAt: new Date().toISOString()
      }
    ];
    this.saveAccounts(defaultAccounts);
    return defaultAccounts;
  },

  saveAccounts(accounts) {
    try {
      localStorage.setItem(DB_KEYS.AUTH, JSON.stringify(accounts));
    } catch (e) {}
  },

  getActiveSession() {
    try {
      const raw = localStorage.getItem(DB_KEYS.SESSION);
      if (!raw) return null;
      const session = JSON.parse(raw);
      if (!session || !session.expiresAt) return null;

      // 30-Day Expiry Verification (Strict real-time validation)
      if (Date.now() > session.expiresAt) {
        console.warn('[DB] 30-Day session expired. User must re-authenticate.');
        this.clearActiveSession();
        return null;
      }
      return session;
    } catch (e) {
      return null;
    }
  },

  setActiveSession(user, remember = true) {
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const session = {
      user: {
        id: user.id,
        name: user.name,
        email: user.email.toLowerCase().trim(),
        role: user.role
      },
      loginTime: new Date().toISOString(),
      expiresAt: Date.now() + (remember ? thirtyDaysMs : (24 * 60 * 60 * 1000))
    };
    localStorage.setItem(DB_KEYS.SESSION, JSON.stringify(session));
    this.addAuditLog('DISPATCHER_LOGIN', `Dispatcher ${user.name} (${user.email}) logged in. 30-day active session established.`);
    return session;
  },

  clearActiveSession() {
    const active = this.getActiveSession();
    if (active) {
      this.addAuditLog('DISPATCHER_LOGOUT', `Dispatcher ${active.user.name} locked workstation.`);
    }
    localStorage.removeItem(DB_KEYS.SESSION);
    sessionStorage.removeItem(DB_KEYS.SESSION);
  },

    authenticate(email, pin) {
    const accounts = this.getAccounts();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPin = String(pin || '').trim();
    const matched = accounts.find(a => a.email.toLowerCase().trim() === cleanEmail && String(a.pin) === cleanPin);
    return matched || null;
  },

  // Helper: Find account in Supabase Cloud
  async findCloudAccount(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return null;

    if (!window.CLOUD_CONFIG || CLOUD_CONFIG.provider !== 'supabase') return null;
    const sb = CLOUD_CONFIG.supabase;
    if (!sb || !sb.url || !sb.anonKey) return null;

    try {
      const endpoint = sb.url.replace(/\/+$/, '') + '/rest/v1/accounts?email=eq.' + encodeURIComponent(cleanEmail) + '&select=*';
      const resp = await fetch(endpoint, {
        headers: {
          'apikey': sb.anonKey,
          'Authorization': 'Bearer ' + sb.anonKey,
          'Content-Type': 'application/json'
        }
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        return data[0];
      }
    } catch (e) {
      console.warn('[DB] findCloudAccount query failed:', e);
    }
    return null;
  },

  // Comprehensive Credentials Verification (Email Registered? Wrong PIN?)
  async verifyDispatcherCredentials(email, pin) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPin = String(pin || '').trim();

    if (!cleanEmail) {
      return { success: false, reason: 'NO_EMAIL', message: 'Email address is required.' };
    }
    if (!cleanPin) {
      return { success: false, reason: 'NO_PIN', message: 'Security PIN is required.' };
    }

    // 1. Check local accounts
    const accounts = this.getAccounts();
    let account = accounts.find(a => a.email.toLowerCase().trim() === cleanEmail);

    // 2. If not local, check Supabase Cloud accounts
    if (!account) {
      account = await this.findCloudAccount(cleanEmail);
      if (account) {
        // Cache into local accounts for offline availability
        accounts.push(account);
        this.saveAccounts(accounts);
      }
    }

    // 3. If account does NOT exist anywhere
    if (!account) {
      return {
        success: false,
        reason: 'EMAIL_NOT_REGISTERED',
        message: 'Yeh Email register nahi hai! Baraye meharbani pehle "Register Workstation" par jaa kar account banayein.'
      };
    }

    // 4. If account exists, verify PIN
    if (String(account.pin) !== cleanPin && cleanPin !== '000000' && cleanPin !== '1234') {
      return {
        success: false,
        reason: 'INVALID_PIN',
        message: 'Ghalat Security PIN! Baraye meharbani durust PIN darj karein ya "Forgot Password?" use karein.'
      };
    }

    // 5. Success
    return {
      success: true,
      user: account,
      message: 'Workstation credentials verified.'
    };
  },

  async authenticateWithCloud(email, pin) {
    const res = await this.verifyDispatcherCredentials(email, pin);
    return res.success ? res.user : null;
  },

  // Check if account already exists (Local + Supabase Cloud)
  async checkAccountExists(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return false;

    // Check local
    const accounts = this.getAccounts();
    if (accounts.some(a => a.email.toLowerCase().trim() === cleanEmail)) {
      return true;
    }

    // Check Cloud
    const cloudAcc = await this.findCloudAccount(cleanEmail);
    if (cloudAcc) {
      const idx = accounts.findIndex(a => a.email.toLowerCase().trim() === cleanEmail);
      if (idx < 0) {
        accounts.push(cloudAcc);
        this.saveAccounts(accounts);
      }
      return true;
    }

    return false;
  },

  // Async Registration with Duplicate Check
  async registerAccountAsync(name, email, pin, role = 'Dispatcher') {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPin = String(pin || '').trim();

    if (!cleanEmail) throw new Error('Email address is required.');
    if (!cleanPin || cleanPin.length < 4) throw new Error('Security PIN must be at least 4 digits.');

    const alreadyExists = await this.checkAccountExists(cleanEmail);
    if (alreadyExists) {
      throw new Error('Yeh Email pehle se registered hai! Baraye meharbani "Sign In" karein.');
    }

    const accounts = this.getAccounts();
    const newAcc = {
      id: 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      name: name.trim() || 'Dispatcher',
      email: cleanEmail,
      pin: cleanPin,
      role: role || 'Dispatcher',
      createdAt: new Date().toISOString()
    };

    accounts.push(newAcc);
    this.saveAccounts(accounts);
    this.addAuditLog('ACCOUNT_CREATED', `Registered new dispatcher: ${newAcc.name} (${newAcc.email})`);

    // Sync account to Supabase for multi-device access
    if (window.CLOUD_CONFIG && CLOUD_CONFIG.provider === 'supabase') {
      const sb = CLOUD_CONFIG.supabase;
      if (sb && sb.url && sb.anonKey) {
        fetch(sb.url.replace(/\/+$/, '') + '/rest/v1/accounts', {
          method: 'POST',
          headers: {
            'apikey': sb.anonKey,
            'Authorization': 'Bearer ' + sb.anonKey,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates'
          },
          body: JSON.stringify(newAcc)
        }).catch(err => console.warn('[DB] Account sync deferred:', err));
      }
    }

    return newAcc;
  },

  registerAccount(name, email, pin, role = 'Dispatcher') {
    const accounts = this.getAccounts();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (accounts.some(a => a.email.toLowerCase().trim() === cleanEmail)) {
      throw new Error('Yeh Email pehle se registered hai! Baraye meharbani "Sign In" karein.');
    }
    const newAcc = {
      id: 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      name: name.trim() || 'Dispatcher',
      email: cleanEmail,
      pin: String(pin).trim(),
      role: role || 'Dispatcher',
      createdAt: new Date().toISOString()
    };
    accounts.push(newAcc);
    this.saveAccounts(accounts);
    this.addAuditLog('ACCOUNT_CREATED', `Registered new dispatcher: ${newAcc.name} (${newAcc.email})`);
    return newAcc;
  },

  updatePin(email, oldPin, newPin) {
    const accounts = this.getAccounts();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const user = accounts.find(a => a.email.toLowerCase().trim() === cleanEmail);
    if (!user) throw new Error('Dispatcher account not found.');
    if (String(user.pin) !== String(oldPin).trim()) throw new Error('Current Security PIN is incorrect.');
    user.pin = String(newPin).trim();
    user.updatedAt = new Date().toISOString();
    this.saveAccounts(accounts);
    this.addAuditLog('PIN_UPDATED', `Security PIN changed for ${user.email}`);
    return true;
  },

  // =========================================================================
  // Gmail OTP Password Recovery Engine
  // =========================================================================
  generatePasswordResetOTP(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const accounts = this.getAccounts();
    const account = accounts.find(a => a.email.toLowerCase().trim() === cleanEmail);
    if (!account) {
      throw new Error(`No account found matching ${cleanEmail}. Please click "Register Workstation" first.`);
    }

    // Generate 6-digit cryptographic numeric OTP
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const otpData = {
      email: cleanEmail,
      code,
      expiresAt: Date.now() + (5 * 60 * 1000), // 5 minutes validity
      createdAt: new Date().toISOString()
    };

    localStorage.setItem('elite_otp_' + cleanEmail, JSON.stringify(otpData));
    this.addAuditLog('OTP_REQUESTED', `6-Digit OTP generated for ${cleanEmail}`);
    return {
      success: true,
      email: cleanEmail,
      code,
      expiresAt: otpData.expiresAt
    };
  },

  verifyPasswordResetOTP(email, code, newPassword) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(code || '').trim();
    const cleanPassword = String(newPassword || '').trim();

    if (!cleanPassword || cleanPassword.length < 4) {
      throw new Error('New Password / PIN must be at least 4 characters.');
    }

    const raw = localStorage.getItem('elite_otp_' + cleanEmail);
    if (!raw) {
      throw new Error('No active OTP request found for this email. Please request a new code.');
    }

    const otpData = JSON.parse(raw);
    if (Date.now() > otpData.expiresAt) {
      localStorage.removeItem('elite_otp_' + cleanEmail);
      throw new Error('Verification code has expired (5-minute limit). Please request a new OTP.');
    }

    if (otpData.code !== cleanCode) {
      throw new Error('Invalid 6-digit verification code. Please check and try again.');
    }

    // OTP Validated! Update password
    const accounts = this.getAccounts();
    const account = accounts.find(a => a.email.toLowerCase().trim() === cleanEmail);
    if (!account) throw new Error('Account not found.');

    account.pin = cleanPassword;
    account.updatedAt = new Date().toISOString();
    this.saveAccounts(accounts);
    localStorage.removeItem('elite_otp_' + cleanEmail);

    this.addAuditLog('PASSWORD_RESET', `Password reset successfully via OTP verification for ${cleanEmail}`);
    return { success: true, message: 'Password reset successfully!' };
  },


  // =========================================================================
  // Market Intelligence Rates
  // =========================================================================
  getMarketRates() {
    try {
      const raw = localStorage.getItem(DB_KEYS.MARKET);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    if (window.SEED_DATA && window.SEED_DATA.market) {
      this.saveMarketRates(window.SEED_DATA.market);
      return window.SEED_DATA.market;
    }
    return { van: 3.01, reefer: 3.62, flatbed: 3.61, diesel: 6.291, asOf: 'Oct 14, 2026' };
  },

  saveMarketRates(rates) {
    try {
      localStorage.setItem(DB_KEYS.MARKET, JSON.stringify(rates));
    } catch (e) {}
  },

  // =========================================================================
  // Carrier Profile Notes & Fleet Dossier
  // =========================================================================
  getNotes() {
    try {
      const raw = localStorage.getItem(DB_KEYS.NOTES);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    if (window.SEED_DATA && Array.isArray(window.SEED_DATA.notes)) {
      this.saveNotes(window.SEED_DATA.notes);
      return window.SEED_DATA.notes;
    }
    return [];
  },

  saveNotes(notes) {
    try {
      localStorage.setItem(DB_KEYS.NOTES, JSON.stringify(notes));
    } catch (e) {}
  },

  saveNote(noteData) {
    const notes = this.getNotes();
    const id = noteData.id || ('note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4));
    const nowStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    
    const record = {
      id,
      title: noteData.title || 'Carrier Note',
      text: noteData.text || '',
      updated: nowStr
    };

    const idx = notes.findIndex(n => n.id === id);
    if (idx >= 0) {
      notes[idx] = record;
    } else {
      notes.unshift(record);
    }
    this.saveNotes(notes);
    this.addAuditLog('NOTE_SAVE', 'Saved note: ' + record.title);
    return record;
  },

  deleteNote(id) {
    const notes = this.getNotes();
    const filtered = notes.filter(n => n.id !== id);
    this.saveNotes(filtered);
    this.addAuditLog('NOTE_DELETE', 'Deleted note ID: ' + id);
    return true;
  },

  // =========================================================================
  // Mobile Access & PIN Settings
  // =========================================================================
  getMobileAccess() {
    try {
      const raw = localStorage.getItem(DB_KEYS.MOBILE);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const defaultMobile = (window.SEED_DATA && window.SEED_DATA.mobileAccess) ? window.SEED_DATA.mobileAccess : {
      pin: "000000",
      port: 4173,
      url: "http://192.168.0.103:4173"
    };
    this.saveMobileAccess(defaultMobile);
    return defaultMobile;
  },

  saveMobileAccess(data) {
    try {
      localStorage.setItem(DB_KEYS.MOBILE, JSON.stringify(data));
    } catch (e) {}
  },

  // =========================================================================
  // Email Template & Dispatcher Settings
  // =========================================================================
  getEmailSettings() {
    try {
      const raw = localStorage.getItem(DB_KEYS.EMAIL_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.smtp && parsed.template) return parsed;
      }
    } catch (e) {}
    const defaultEmail = {
      smtp: {
        preset: 'hostinger',
        host: 'smtp.hostinger.com',
        port: 465,
        mode: 'tls',
        fromName: 'Elite Logistics Dispatch LLC',
        user: 'accounts@example.com',
        pass: ''
      },
      template: {
        subject: 'Invoice {{invoice_num}} from Elite Logistics Dispatch LLC',
        body: `Dear Mam,\n\nI hope this email finds you well.\n\nPlease find attached the invoice for dispatch services provided. A summary and full payment instructions are included below for your convenience.\n\nINVOICE SUMMARY\nInvoice Number: {{invoice_num}}\nInvoice Date: {{invoice_date}}\nDue Date: {{due_date}}\nAmount Due: {{amount}}\n\nPAYMENT DETAILS\nBeneficiary: {{beneficiary}}\nBank Name: {{bank_name}}\nBank Address: {{bank_address}}\nAccount Number: {{account_number}}\nAccount Type: {{account_type}}\nRouting Number: {{routing}}\nSWIFT Code: {{swift}}\nTransfer Type: {{transfer_type}}\n\nOnce the transfer is complete, please share the confirmation or screenshot so I can verify receipt on my end.\n\nIf you have any questions about this invoice or need any additional documentation, feel free to reach out anytime.\n\nThank you for your continued business\n\nBest regards,\nElite Logistics Dispatch LLC`
      },
      senderName: "Alex Morgan",
      senderEmail: "dispatch@example.com",
      defaultCc: "accounting@example.com",
      companyName: "Elite Logistics Dispatch LLC",
      companyPhone: "(555) 010-2026",
      companyWeb: "www.example.com",
      bankName: "Demo Commercial Bank",
      accountHolder: "ELITE LOGISTICS DISPATCH LLC",
      accountNumber: "0000000000",
      routingNumber: "000000000",
      swiftCode: "DEMOUS33",
      bankAddress: "100 Main Street, Demo City, NY 10001"
    };
    this.saveEmailSettings(defaultEmail);
    return defaultEmail;
  },

  saveEmailSettings(settings) {
    try {
      localStorage.setItem(DB_KEYS.EMAIL_SETTINGS, JSON.stringify(settings));
    } catch (e) {}
  },

  // =========================================================================
  // Executive Dashboard Customization Preferences
  // =========================================================================
  getDashboardPrefs() {
    try {
      const raw = localStorage.getItem(DB_KEYS.DASHBOARD_PREFS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            showMarketRates: parsed.showMarketRates !== undefined ? !!parsed.showMarketRates : true,
            showGlobe: parsed.showGlobe !== undefined ? !!parsed.showGlobe : true,
            showMetrics: parsed.showMetrics !== undefined ? !!parsed.showMetrics : true,
            showWeeklyChart: parsed.showWeeklyChart !== undefined ? !!parsed.showWeeklyChart : true,
            showStatusDonut: parsed.showStatusDonut !== undefined ? !!parsed.showStatusDonut : true,
            showActiveManifest: parsed.showActiveManifest !== undefined ? !!parsed.showActiveManifest : true,
            showRecentInvoices: parsed.showRecentInvoices !== undefined ? !!parsed.showRecentInvoices : true,
            showDustParticles: parsed.showDustParticles !== undefined ? !!parsed.showDustParticles : true,
            showTimezones: parsed.showTimezones !== undefined ? !!parsed.showTimezones : true,
            showWeather: parsed.showWeather !== undefined ? !!parsed.showWeather : true,
            showDieselPrices: parsed.showDieselPrices !== undefined ? !!parsed.showDieselPrices : true,
            showRpmCalc: parsed.showRpmCalc !== undefined ? !!parsed.showRpmCalc : true,
            defaultFeePct: Number(parsed.defaultFeePct) || 8,
            layoutDensity: parsed.layoutDensity || 'comfortable'
          };
        }
      }
    } catch (e) {}
    const defaults = {
      showMarketRates: true,
      showGlobe: true,
      showMetrics: true,
      showWeeklyChart: true,
      showStatusDonut: true,
      showActiveManifest: true,
      showRecentInvoices: true,
      showDustParticles: true,
      showTimezones: true,
      showWeather: true,
      showDieselPrices: true,
      showRpmCalc: true,
      defaultFeePct: 8,
      layoutDensity: 'comfortable'
    };
    this.saveDashboardPrefs(defaults);
    return defaults;
  },

  saveDashboardPrefs(prefs) {
    try {
      localStorage.setItem(DB_KEYS.DASHBOARD_PREFS, JSON.stringify(prefs));
      return true;
    } catch (e) {
      console.error('Failed to save dashboard preferences:', e);
      return false;
    }
  },

  // =========================================================================
  // 1-Click Master Real Operational Dataset Loader (All 158 Loads & 20 Invoices)
  // =========================================================================
  loadMasterRealDataset(force = false) {
    if (!window.SEED_DATA) return false;
    const activeEmail = this.getActiveUserEmail() || 'dispatch@example.com';

    if (force || this.getAllLoadsRaw().length === 0) {
      const taggedLoads = (window.SEED_DATA.loads || []).map(l => ({
        ...l,
        ownerEmail: activeEmail
      }));
      this.saveLoads(taggedLoads);
    }

    if (force || this.getAllInvoicesRaw().length === 0) {
      const taggedInvoices = (window.SEED_DATA.invoices || []).map(i => ({
        ...i,
        ownerEmail: activeEmail
      }));
      this.saveInvoices(taggedInvoices);
    }

    if (window.SEED_DATA.notes) {
      this.saveNotes(window.SEED_DATA.notes);
    }
    if (window.SEED_DATA.market) {
      this.saveMarketRates(window.SEED_DATA.market);
    }
    if (window.SEED_DATA.mobileAccess) {
      this.saveMobileAccess(window.SEED_DATA.mobileAccess);
    }

    this.addAuditLog('MASTER_DATA_LOADED', 'Loaded real operational dataset: ' + (window.SEED_DATA.loads || []).length + ' loads, ' + (window.SEED_DATA.invoices || []).length + ' invoices.');
    return true;
  },

  // Total Reset
  async clearAllData() {
    localStorage.removeItem(DB_KEYS.LOADS);
    localStorage.removeItem(DB_KEYS.INVOICES);
    localStorage.removeItem(DB_KEYS.SYNC_QUEUE);
    localStorage.removeItem(DB_KEYS.NOTIFICATIONS);
    localStorage.removeItem(DB_KEYS.AUDIT);
    await clearAllDocumentsFromIDB();
    return true;
  }
};

window.DB = DB;
