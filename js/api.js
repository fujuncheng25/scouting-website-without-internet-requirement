/**
 * api.js — API client with offline-fallback
 *
 * All write methods save to IndexedDB first, then attempt to push to server.
 * Read methods try server first, fall back to IndexedDB cache.
 */

const API = {
  /* ---- Match Scouting ---- */

  /**
   * Save a match record locally and try to push to server.
   * Returns { localId, synced: bool }
   */
  async saveMatchRecord(record) {
    const localId = await MatchRecords.save({ ...record, status: 'pending' });
    if (navigator.onLine && Auth.isLoggedIn()) {
      try {
        await this._pushMatchRecord(localId);
        return { localId, synced: true };
      } catch (e) {
        console.warn('Online push failed, saved offline:', e.message);
      }
    }
    return { localId, synced: false };
  },

  async _pushMatchRecord(localId) {
    const rec = await MatchRecords.get(localId);
    if (!rec) throw new Error('Record not found: ' + localId);

    const payload = this._buildMatchPayload(rec);
    const res = await fetch(`${getServerUrl()}/scouting/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...Auth.authHeader() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.message || 'Server error ' + res.status);
    }
    const data = await res.json().catch(() => ({}));
    await MatchRecords.markSynced(localId, data.id || data.localId);
  },

  _buildMatchPayload(rec) {
    const payload = {
      scoutEventId: rec.scoutEventId,
      eventMatchId: rec.eventMatchId || undefined,
      matchType:    rec.matchType,
      matchNumber:  rec.matchNumber,
      alliance:     rec.alliance,
      teamNumber:   rec.teamNumber,
      autonomous:   rec.autonomous,
      teleop:       rec.teleop,
      endAndAfterGame: rec.endAndAfterGame,
    };
    // Sanitize nulls → -1 as original app does
    return sanitizeNullToMinusOne(payload);
  },

  /* ---- Pit Scouting ---- */

  async savePitRecord(record) {
    const localId = await PitRecords.save({ ...record, status: 'pending' });
    if (navigator.onLine && Auth.isLoggedIn()) {
      try {
        await this._pushPitRecord(localId);
        return { localId, synced: true };
      } catch (e) {
        console.warn('Online push failed, saved offline:', e.message);
      }
    }
    return { localId, synced: false };
  },

  async _pushPitRecord(localId) {
    const rec = await PitRecords.get(localId);
    if (!rec) throw new Error('Record not found: ' + localId);

    const res = await fetch(`${getServerUrl()}/pit-scouting/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...Auth.authHeader() },
      body: JSON.stringify({
        teamNumber:   rec.teamNumber,
        eventId:      rec.eventId,
        autoType:     rec.autoType,
        chassisType:  rec.chassisType,
        capabilities: rec.capabilities,
        comments:     rec.comments || '',
        photos:       rec.photos || [],
      }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.message || 'Server error ' + res.status);
    }
    const data = await res.json().catch(() => ({}));
    await PitRecords.markSynced(localId, data.id);
  },

  /* ---- Events (read with cache) ---- */

  async getEvents() {
    if (navigator.onLine) {
      try {
        const res = await fetch(`${getServerUrl()}/scout-event/findAll`, {
          headers: Auth.authHeader(),
        });
        if (res.ok) {
          const data = await res.json();
          await Cache.set('events', data, 1800);
          return data;
        }
      } catch { /* fall through to cache */ }
    }
    const cached = await Cache.get('events');
    return cached || [];
  },

  async getEventTeams(eventId) {
    const cKey = `event_teams_${eventId}`;
    if (navigator.onLine) {
      try {
        const res = await fetch(`${getServerUrl()}/scout-event/${eventId}/teams`, {
          headers: Auth.authHeader(),
        });
        if (res.ok) {
          const data = await res.json();
          await Cache.set(cKey, data, 3600);
          return data;
        }
      } catch { /* fall through */ }
    }
    return (await Cache.get(cKey)) || [];
  },

  async getEventMatches(eventId) {
    const cKey = `event_matches_${eventId}`;
    if (navigator.onLine) {
      try {
        const res = await fetch(`${getServerUrl()}/scout-event/${eventId}/matches`, {
          headers: Auth.authHeader(),
        });
        if (res.ok) {
          const data = await res.json();
          await Cache.set(cKey, data, 3600);
          return data;
        }
      } catch { /* fall through */ }
    }
    return (await Cache.get(cKey)) || [];
  },

  /* ---- Delete match record ---- */
  async deleteMatchRecord(localId) {
    const rec = await MatchRecords.get(localId);
    if (!rec) return;
    // Try server delete if synced
    if (rec.serverId && navigator.onLine && Auth.isLoggedIn()) {
      try {
        await fetch(`${getServerUrl()}/scouting/delete/${rec.serverId}`, {
          method: 'DELETE',
          headers: Auth.authHeader(),
        });
      } catch { /* ignore */ }
    }
    await MatchRecords.delete(localId);
  },

  async deletePitRecord(localId) {
    const rec = await PitRecords.get(localId);
    if (!rec) return;
    if (rec.teamNumber && rec.status === 'synced' && navigator.onLine && Auth.isLoggedIn()) {
      try {
        await fetch(`${getServerUrl()}/pit-scouting/${rec.teamNumber}`, {
          method: 'DELETE',
          headers: Auth.authHeader(),
        });
      } catch { /* ignore */ }
    }
    await PitRecords.delete(localId);
  },
};

/* ---- Null sanitizer (matches original app) ---- */
function sanitizeNullToMinusOne(value) {
  if (value === null) return -1;
  if (Array.isArray(value)) return value.map(sanitizeNullToMinusOne);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sanitizeNullToMinusOne(v)])
    );
  }
  return value;
}
