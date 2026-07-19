/**
 * sync.js — Background online sync
 *
 * Listens for 'online' events and pushes all pending records to the server.
 * Also exposes SyncManager.syncAll() for manual sync from dashboard.
 */

const SyncManager = {
  isSyncing: false,
  listeners: [],

  onProgress(fn) { this.listeners.push(fn); },

  _emit(event, data) {
    this.listeners.forEach(fn => { try { fn(event, data); } catch { /* ignore */ } });
  },

  async syncAll() {
    if (this.isSyncing) return { skipped: true };
    if (!navigator.onLine)  return { offline: true };
    if (!Auth.isLoggedIn()) return { unauthenticated: true };

    this.isSyncing = true;
    this._emit('start', {});

    const results = { match: { ok: 0, fail: 0 }, pit: { ok: 0, fail: 0 } };

    /* ---- Match records ---- */
    const pendingMatch = await MatchRecords.getPending().catch(() => []);
    for (const rec of pendingMatch) {
      try {
        await API._pushMatchRecord(rec.localId);
        results.match.ok++;
        this._emit('matchSynced', rec);
      } catch (e) {
        await MatchRecords.markFailed(rec.localId, e.message).catch(() => {});
        results.match.fail++;
        this._emit('matchFailed', { rec, error: e.message });
      }
    }

    /* ---- Pit records ---- */
    const pendingPit = await PitRecords.getPending().catch(() => []);
    for (const rec of pendingPit) {
      try {
        await API._pushPitRecord(rec.localId);
        results.pit.ok++;
        this._emit('pitSynced', rec);
      } catch (e) {
        await PitRecords.markFailed(rec.localId, e.message).catch(() => {});
        results.pit.fail++;
        this._emit('pitFailed', { rec, error: e.message });
      }
    }

    this.isSyncing = false;
    this._emit('done', results);
    return results;
  },

  start() {
    window.addEventListener('online', () => {
      console.log('[Sync] Came online — starting background sync');
      this.syncAll().catch(console.error);
    });
  },
};

/* ---- Toast helper (shared across pages) ---- */
function showToast(message, type = 'default', duration = 3500) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast' + (type !== 'default' ? ' ' + type : '');
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

/* ---- Online indicator helper ---- */
function updateOnlineStatus(badgeEl) {
  if (!badgeEl) return;
  const online = navigator.onLine;
  badgeEl.textContent = online ? 'Online' : 'Offline';
  badgeEl.className = 'status-badge ' + (online ? 'status-online' : 'status-offline');
}

function initOnlineIndicator(badgeEl) {
  updateOnlineStatus(badgeEl);
  window.addEventListener('online',  () => updateOnlineStatus(badgeEl));
  window.addEventListener('offline', () => updateOnlineStatus(badgeEl));
}
