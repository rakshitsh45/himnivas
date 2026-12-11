/**
 * HimNivas — Himachal Pradesh Student PG & Room Rent Discovery
 * 100% free for students · Owner-supported Featured Subscriptions
 * Backed by Supabase (PostgreSQL + Storage + Secure RPCs) with local fallback.
 */

(() => {
  'use strict';

  /* =========================================================================
   * 1. STORAGE KEYS & DATA SERVICE (Supabase Cloud + Local Fallback)
   * ========================================================================= */
  const STORAGE_KEYS = {
    USER_LISTINGS: 'himnivas_user_listings_v1',
    AUTH_USER: 'himnivas_auth_user_v1',
    FAVORITES: 'himnivas_favorites_v1'
  };

  const HIMACHAL_CENTER = { lat: 31.85, lng: 77.15, zoom: 8 };
  const HIMACHAL_BOUNDS = { minLat: 30.25, maxLat: 33.45, minLng: 75.45, maxLng: 79.15 };

  // Built-in Himachal Pradesh town & campus coordinates for instant, unambiguous matching
  const HP_HUBS = [
    { keys: ['shimla', 'summer hill', 'hpu', 'sanjauli', 'chotta shimla'], name: 'Shimla, Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
    { keys: ['hamirpur', 'nit hamirpur', 'anu'], name: 'Hamirpur, Himachal Pradesh', lat: 31.6862, lng: 76.5213 },
    { keys: ['solan', 'shoolini', 'nauni'], name: 'Solan, Himachal Pradesh', lat: 30.9084, lng: 77.0999 },
    { keys: ['waknaghat', 'juit'], name: 'Waknaghat, Solan, HP', lat: 31.0167, lng: 77.0706 },
    { keys: ['baddi', 'barotiwala', 'nalagarh'], name: 'Baddi, Solan, HP', lat: 30.9578, lng: 76.7914 },
    { keys: ['dharamshala', 'mcleodganj', 'dari', 'sidhpur'], name: 'Dharamshala, Kangra, HP', lat: 32.2190, lng: 76.3234 },
    { keys: ['kangra', 'tanda', 'rpgmc', 'nagrota'], name: 'Kangra, Himachal Pradesh', lat: 32.0998, lng: 76.2691 },
    { keys: ['palampur', 'cskhpkv', 'holta', 'maranda'], name: 'Palampur, Kangra, HP', lat: 32.1109, lng: 76.5363 },
    { keys: ['paprola', 'rggpgac', 'ayurvedic'], name: 'Paprola, Kangra, HP', lat: 32.0505, lng: 76.6270 },
    { keys: ['baijnath', 'sant ram'], name: 'Baijnath, Kangra, HP', lat: 32.0525, lng: 76.6455 },
    { keys: ['mandi', 'iit mandi', 'kamand', 'vallabh'], name: 'Mandi, Himachal Pradesh', lat: 31.7088, lng: 76.9320 },
    { keys: ['sundernagar', 'ner chowk', 'nerchowk'], name: 'Sundernagar, Mandi, HP', lat: 31.5318, lng: 76.8906 },
    { keys: ['una', 'iiit una', 'haroli'], name: 'Una, Himachal Pradesh', lat: 31.4685, lng: 76.2708 },
    { keys: ['bilaspur', 'aiims bilaspur', 'kothipura'], name: 'Bilaspur, Himachal Pradesh', lat: 31.3414, lng: 76.7623 },
    { keys: ['chamba', 'dalhousie'], name: 'Chamba, Himachal Pradesh', lat: 32.5534, lng: 76.1258 },
    { keys: ['nahan', 'sirmaur', 'paonta'], name: 'Nahan, Sirmaur, HP', lat: 30.5596, lng: 77.2950 },
    { keys: ['kullu', 'bhuntar'], name: 'Kullu, Himachal Pradesh', lat: 31.9579, lng: 77.1095 },
    { keys: ['manali'], name: 'Manali, Kullu, HP', lat: 32.2432, lng: 77.1892 }
  ];

  function pointInRing(lat, lng, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];
      const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isInsideHimachal(lat, lng) {
    if (lat < HIMACHAL_BOUNDS.minLat || lat > HIMACHAL_BOUNDS.maxLat || lng < HIMACHAL_BOUNDS.minLng || lng > HIMACHAL_BOUNDS.maxLng) {
      return false;
    }
    const geo = appState.hpBorderGeoJson;
    if (geo && geo.coordinates) {
      if (geo.type === 'Polygon') {
        return pointInRing(lat, lng, geo.coordinates[0]);
      }
      if (geo.type === 'MultiPolygon') {
        return geo.coordinates.some((poly) => pointInRing(lat, lng, poly[0]));
      }
    }
    return true;
  }

  const DataService = {
    serverAvailable: false,

    getCloudConfig() {
      const cfg = window.HIMNIVAS_CONFIG || window.ROOMSAATHI_CONFIG || {};
      const url = (cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
      const key = (cfg.supabaseAnonKey || '').trim();
      const bucket = (cfg.storageBucket || 'room-photos').trim();
      const configured = Boolean(url && key && url.startsWith('https://'));
      return { configured, url, key, bucket };
    },

    supabaseHeaders(extra = {}) {
      const { key } = this.getCloudConfig();
      return {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        ...extra
      };
    },

    mapRowFromSupabase(row) {
      return {
        id: row.id,
        title: row.title,
        isOffMaps: Boolean(row.is_off_maps),
        isFeatured: Boolean(row.is_featured),
        isVerified: Boolean(row.is_verified),
        status: row.status || 'approved',
        listingPlan: row.listing_plan || 'free',
        planExpiresAt: row.plan_expires_at || null,
        paymentStatus: row.payment_status || 'paid',
        verifiedVacantToday: Boolean(row.verified_vacant_today),
        lastVerifiedText: row.last_verified_text || 'Verified Live',
        area: row.area,
        lat: Number(row.lat),
        lng: Number(row.lng),
        gender: row.gender,
        roomType: row.room_type,
        rent: Number(row.rent),
        deposit: Number(row.deposit),
        vacantBeds: Number(row.vacant_beds),
        electricity: row.electricity,
        gateRule: row.gate_rule,
        amenities: row.amenities || { geyser: true, mess: false, wifi: true, heaterAllowed: true },
        ownerName: row.owner_name || 'Property Owner',
        ownerPhone: row.owner_phone || '',
        createdByPhone: row.created_by_phone || row.owner_phone || '',
        photos: Array.isArray(row.photos) ? row.photos : [],
        note: row.note || '',
        contactClicks: Number(row.contact_clicks || 0)
      };
    },

    async uploadPhotoToSupabase(dataUrl, listingId, index) {
      const { url, key, bucket } = this.getCloudConfig();
      const match = String(dataUrl).match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) return dataUrl;
      const mime = match[1];
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const bin = atob(match[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const path = `${listingId}-${index}.${ext}`;
      const res = await fetch(`${url}/storage/v1/object/${bucket}/${path}`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': mime,
          'x-upsert': 'true'
        },
        body: bytes
      });
      if (!res.ok) throw new Error('Photo upload failed');
      return `${url}/storage/v1/object/public/${bucket}/${path}`;
    },

    isLocalServerHost() {
      return (
        (location.hostname === 'localhost' || location.hostname === '127.0.0.1') &&
        (location.protocol === 'http:' || location.protocol === 'https:')
      );
    },

    async probeServer() {
      if (!this.isLocalServerHost()) {
        this.serverAvailable = false;
        return false;
      }
      try {
        const res = await fetch('/api/health');
        this.serverAvailable = res.ok;
      } catch {
        this.serverAvailable = false;
      }
      return this.serverAvailable;
    },

    async syncFromServer() {
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        try {
          const listRes = await fetch(`${cloud.url}/rest/v1/listings?select=*&order=created_at.desc`, {
            headers: this.supabaseHeaders()
          });
          if (listRes.ok) {
            const rows = await listRes.json();
            const mapped = Array.isArray(rows) ? rows.map((r) => this.mapRowFromSupabase(r)) : [];
            localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(mapped));
          }
          return true;
        } catch {
          return false;
        }
      }

      if (!(await this.probeServer())) return false;
      try {
        const res = await fetch('/api/state');
        if (!res.ok) return false;
        const data = await res.json();
        if (Array.isArray(data.userListings)) {
          localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(data.userListings));
        }
        return true;
      } catch {
        return false;
      }
    },

    getAllListings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.USER_LISTINGS);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },

    async loadPricingConfig() {
      const cloud = this.getCloudConfig();
      if (!cloud.configured) return null;
      const user = this.getAuthUser();
      const p_phone = user && user.phone !== 'guest' ? user.phone : '';
      const p_session_token = user && user.sessionToken ? user.sessionToken : '';
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/get_listing_pricing_config`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone, p_session_token })
        });
        if (!res.ok) return null;
        return await res.json();
      } catch {
        return null;
      }
    },

    async validateCoupon(code, phone = '') {
      const cloud = this.getCloudConfig();
      if (!cloud.configured) return { valid: false, error: 'Cloud backend unavailable.' };
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/validate_listing_coupon`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_code: code, p_phone: phone })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { valid: false, error: out.message || 'Coupon validation failed.' };
        return out;
      } catch {
        return { valid: false, error: 'Network error validating coupon.' };
      }
    },

    async renewListingPayment(listingId, { paymentMethod = 'upi', paymentRef = '' } = {}) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Please sign in with your verified mobile number.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/renew_listing_with_payment`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_listing_id: listingId,
            p_phone: user.phone,
            p_session_token: user.sessionToken,
            p_payment_method: paymentMethod,
            p_payment_ref: paymentRef
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Renewal failed.' };
        return out;
      } catch {
        return { ok: false, error: 'Network error submitting renewal.' };
      }
    },

    async addListing(listing, paymentMeta = {}) {
      let saved = listing;
      const user = this.getAuthUser();
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        const uploadedUrls = [];
        for (let i = 0; i < (listing.photos || []).length; i++) {
          uploadedUrls.push(await this.uploadPhotoToSupabase(listing.photos[i], listing.id, i));
        }
        const payload = {
          p_id: listing.id,
          p_title: listing.title,
          p_area: listing.area,
          p_nearest_landmark_id: 'custom',
          p_lat: listing.lat,
          p_lng: listing.lng,
          p_gender: listing.gender,
          p_room_type: listing.roomType,
          p_rent: listing.rent,
          p_deposit: listing.deposit,
          p_vacant_beds: listing.vacantBeds,
          p_electricity: listing.electricity,
          p_gate_rule: listing.gateRule,
          p_amenities: listing.amenities,
          p_owner_name: listing.ownerName,
          p_owner_phone: listing.ownerPhone,
          p_photos: uploadedUrls,
          p_is_off_maps: listing.isOffMaps,
          p_is_featured: false,
          p_verified_vacant_today: listing.verifiedVacantToday,
          p_last_verified_text: listing.lastVerifiedText,
          p_note: listing.note,
          p_created_by_phone: listing.createdByPhone || listing.ownerPhone,
          p_session_token: user ? (user.sessionToken || '') : '',
          p_plan_type: paymentMeta.planType || 'initial_99',
          p_coupon_code: paymentMeta.couponCode || '',
          p_payment_method: paymentMeta.paymentMethod || 'upi',
          p_payment_ref: paymentMeta.paymentRef || ''
        };
        const res = await fetch(`${cloud.url}/rest/v1/rpc/create_listing_with_contact`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const errObj = await res.json().catch(() => ({}));
          throw new Error(errObj.message || 'Cloud listing save failed');
        }
        const rpcOut = await res.json().catch(() => ({}));
        saved = {
          ...listing,
          photos: uploadedUrls,
          contactClicks: 0,
          status: rpcOut.status || 'approved',
          isVerified: false,
          listingPlan: rpcOut.plan || paymentMeta.planType || 'one_time_99',
          paymentStatus: rpcOut.paymentStatus || 'paid'
        };
      } else if (this.serverAvailable) {
        try {
          const res = await fetch('/api/listings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(listing)
          });
          if (res.ok) saved = await res.json();
        } catch {
          // Local fallback
        }
      }

      if (saved.status !== 'pending' && saved.status !== 'hidden') {
        const current = this.getAllListings();
        const updated = [saved, ...current];
        localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      }
      return saved;
    },

    async removeUserListing(id) {
      const user = this.getAuthUser();
      const callerPhone = user ? user.phone : '';
      const sessionToken = user ? (user.sessionToken || '') : '';
      const cloud = this.getCloudConfig();

      if (cloud.configured) {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/delete_listing_by_owner`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_id: id, p_phone: callerPhone, p_session_token: sessionToken })
        });
        if (res.ok) {
          const out = await res.json();
          if (!out.deleted) {
            return { deleted: false, error: out.error || 'Only the verified owner can remove this listing.' };
          }
        }
      } else if (this.serverAvailable) {
        fetch(`/api/listings?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      }

      const current = this.getAllListings();
      const updated = current.filter((item) => item.id !== id);
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      return { deleted: true };
    },

    async updateListing(id, { rent, vacantBeds, electricity, gateRule }) {
      const user = this.getAuthUser();
      const callerPhone = user ? user.phone : '';
      const sessionToken = user ? (user.sessionToken || '') : '';
      const cloud = this.getCloudConfig();

      if (cloud.configured) {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/update_listing_by_owner`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_id: id,
            p_phone: callerPhone,
            p_session_token: sessionToken,
            p_rent: rent,
            p_vacant_beds: vacantBeds,
            p_electricity: electricity,
            p_gate_rule: gateRule
          })
        });
        if (!res.ok) {
          return { updated: false, error: 'Failed to update listing on server.' };
        }
        const out = await res.json();
        if (!out.updated) {
          return { updated: false, error: out.error || 'Only the verified owner can edit this listing.' };
        }
      }

      const current = this.getAllListings();
      const updated = current.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          rent,
          vacantBeds,
          electricity,
          gateRule,
          verifiedVacantToday: vacantBeds > 0,
          lastVerifiedText: vacantBeds > 0 ? 'Verified Vacant · Updated Today' : 'Waitlist / Full · Updated Today'
        };
      });
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      return { updated: true };
    },

    async recordContactClick(id, channel = 'whatsapp') {
      const current = this.getAllListings();
      let newLocalCount = 0;
      const updated = current.map((item) => {
        if (item.id !== id) return item;
        newLocalCount = (item.contactClicks || 0) + 1;
        return { ...item, contactClicks: newLocalCount };
      });
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));

      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        try {
          const res = await fetch(`${cloud.url}/rest/v1/rpc/record_listing_contact_click`, {
            method: 'POST',
            headers: this.supabaseHeaders(),
            keepalive: true,
            body: JSON.stringify({ p_listing_id: id, p_channel: channel })
          });
          if (res.ok) {
            const out = await res.json();
            if (typeof out.contactClicks === 'number') {
              const synced = this.getAllListings().map((it) =>
                it.id === id ? { ...it, contactClicks: out.contactClicks } : it
              );
              localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(synced));
              return out.contactClicks;
            }
          }
        } catch {
          // Keep optimistic count
        }
      }
      return newLocalCount;
    },

    async addCommunityPoi({ name, cat, place, lat, lng }) {
      const user = this.getAuthUser();
      const cloud = this.getCloudConfig();
      if (!cloud.configured) {
        return { ok: false, error: 'Cloud backend unavailable.' };
      }
      const res = await fetch(`${cloud.url}/rest/v1/rpc/add_hp_community_poi`, {
        method: 'POST',
        headers: this.supabaseHeaders(),
        body: JSON.stringify({
          p_name: name,
          p_cat: cat,
          p_place: place,
          p_lat: lat,
          p_lng: lng,
          p_phone: user ? user.phone : '',
          p_session_token: user ? (user.sessionToken || '') : ''
        })
      });
      if (!res.ok) return { ok: false, error: 'Failed to submit location.' };
      return await res.json();
    },

    getFavorites() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },

    saveFavorites(favs) {
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favs));
    },

    getAuthUser() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.AUTH_USER);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && parsed.name && parsed.phone ? parsed : null;
      } catch {
        return null;
      }
    },

    loginUser({ name, phone, sessionToken = '' }) {
      const user = {
        name: name.trim(),
        phone: phone.trim(),
        sessionToken: sessionToken || '',
        verifiedAt: Date.now()
      };
      localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
      return user;
    },

    logoutUser() {
      localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    }
  };

  /* =========================================================================
   * 2. GEO HELPERS & HIMACHAL HINGLISH QUERY PARSER
   * ========================================================================= */
  function haversineKm(lat1, lng1, lat2, lng2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatWalkingMinutes(km) {
    if (km > 5) return `${Math.max(5, Math.round(km * 2.5))} min drive`;
    const mins = Math.max(1, Math.round(km * 13));
    return `${mins} min walk`;
  }

  function formatINR(amount) {
    return '₹' + Number(amount || 0).toLocaleString('en-IN');
  }

  function validateIndianMobile(raw) {
    const clean = String(raw || '').replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(clean)) {
      return {
        valid: false,
        clean,
        reason: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
      };
    }
    if (/(.)\1{4,}/.test(clean)) {
      return { valid: false, clean, reason: 'Invalid mobile number (repeated dummy digits detected).' };
    }
    if (/00000$/.test(clean)) {
      return { valid: false, clean, reason: 'Invalid dummy mobile number pattern detected.' };
    }
    if (new Set(clean.split('')).size < 3) {
      return { valid: false, clean, reason: 'Please enter a real active Indian mobile number.' };
    }
    const asc = '0123456789';
    const desc = '9876543210';
    for (let i = 0; i <= 3; i++) {
      const sub = clean.slice(i, i + 7);
      if (asc.includes(sub) || desc.includes(sub)) {
        return { valid: false, clean, reason: 'Invalid mobile number (sequential dummy pattern detected).' };
      }
    }
    return { valid: true, clean };
  }

  function parseHinglishQuery(raw) {
    const text = (raw || '').trim().toLowerCase();
    if (!text) return null;

    const intent = {
      raw: raw.trim(),
      maxBudget: null,
      gender: null,
      roomType: null,
      pgHint: false,
      amenities: [],
      textTerms: []
    };

    const kMatch = text.match(/(\d+(?:\.\d+)?)\s*k\b/);
    if (kMatch) {
      const val = Math.round(parseFloat(kMatch[1]) * 1000);
      if (val >= 1500 && val <= 50000) intent.maxBudget = val;
    }
    if (!intent.maxBudget) {
      const numMatches = text.match(/\b\d{4,5}\b/g);
      if (numMatches) {
        const candidate = parseInt(numMatches[0], 10);
        if (candidate >= 1500 && candidate <= 50000) intent.maxBudget = candidate;
      }
    }

    if (/\b(girls|girl|ladki|ladkiyon|female|women|ladies)\b/.test(text)) {
      intent.gender = 'Girls';
    } else if (/\b(boys|boy|ladko|ladka|male|men|gents)\b/.test(text)) {
      intent.gender = 'Boys';
    } else if (/\b(co-?ed|family|unisex|couple|any)\b/.test(text)) {
      intent.gender = 'Co-ed / Any';
    }

    if (/\b1\s*bhk\b|\bbhk\b|\bflat\b/.test(text)) {
      intent.roomType = '1BHK';
    } else if (/\b1\s*rk\b|\brk\b|\bstudio\b/.test(text)) {
      intent.roomType = '1RK';
    } else if (/\bsingle\s*room\b|\bsingle\b|\bprivate\b|\bakela\b/.test(text)) {
      intent.roomType = 'Single Room';
    } else if (/\bshared\s*pg\b|\bsharing\b|\bshared\b|\bhostel\b/.test(text)) {
      intent.roomType = 'Shared PG';
    } else if (/\bpg\b/.test(text)) {
      intent.pgHint = true;
    }

    if (/\b(geyser|garam\s*pani|hot\s*water|warm\s*water)\b/.test(text)) {
      intent.amenities.push('geyser');
    }
    if (/\b(mess|khana|food|tiffin|roti|meal|meals|breakfast|dinner)\b/.test(text)) {
      intent.amenities.push('mess');
    }
    if (/\b(wifi|wi-fi|internet|net|broadband)\b/.test(text)) {
      intent.amenities.push('wifi');
    }
    if (/\b(heater|sardi|winter|ac|cooler)\b/.test(text)) {
      intent.amenities.push('heaterAllowed');
    }

    // Extract leftover location/property words not consumed by structured stop-words
    const stopWords = new Set([
      'ke', 'andar', 'tak', 'mein', 'me', 'under', 'below', 'max', 'near', 'paas',
      'aur', 'and', 'with', 'wala', 'wali', 'chahiye', 'room', 'rooms', 'pg', 'hostel',
      'boys', 'boy', 'girls', 'girl', 'ladko', 'ladkiyon', 'coed', 'single', 'shared',
      'sharing', '1rk', 'rk', '1bhk', 'bhk', 'flat', 'geyser', 'garam', 'pani', 'hot',
      'water', 'mess', 'khana', 'food', 'tiffin', 'wifi', 'internet', 'heater', 'ac'
    ]);
    const words = text.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    intent.textTerms = words.filter((w) => !/^\d+k?$/.test(w) && !stopWords.has(w) && w.length >= 3);

    return intent;
  }

  /* =========================================================================
   * 3. APPLICATION STATE & DOM REFERENCES
   * ========================================================================= */
  const appState = {
    activeTab: 'discover',
    referencePoint: {
      type: 'none', // 'none' | 'gps' | 'search' | 'pin'
      name: 'Himachal Pradesh',
      lat: HIMACHAL_CENTER.lat,
      lng: HIMACHAL_CENTER.lng
    },
    autoLocateAttempted: false,
    filters: {
      radiusKm: 25,
      gender: 'all',
      roomType: 'all',
      maxRent: 18000,
      geyser: false,
      mess: false,
      wifi: false,
      availableOnly: false,
      verifiedOnly: false,
      offMapsOnly: false,
      savedOnly: false,
      myListingsOnly: false
    },
    smartQueryRaw: '',
    parsedIntent: null,
    showMap: true,
    highlightedId: null,
    pendingOtp: null,
    pendingLoginDraft: null,
    ownerDraftPhotos: [],
    favorites: DataService.getFavorites(),
    lightbox: { photos: [], title: '', index: 0 },
    mapInstance: null,
    markersLayer: null,
    poisLayer: null,
    hpBorderLayer: null,
    poiCanvasRenderer: null,
    hpPois: [],
    hpBorderGeoJson: null,
    poiCategoryFilter: 'all',
    streetLayer: null,
    satelliteLayer: null,
    activeMapLayer: 'street',
    ownerPickerMap: null,
    ownerPickerMarker: null,
    ownerCustomCoords: null,
    editingListingId: null,
    poiPickerMap: null,
    poiPickerMarker: null,
    poiCustomCoords: null,
    tileErrorShown: false,
    pricing: {
      listingFeeEnabled: true,
      oneTimePriceInr: 99,
      monthlyPriceInr: 69,
      upiId: '',
      upiPayeeName: 'HimNivas',
      razorpayKeyId: '',
      defaultCouponCode: 'HIMFREE25',
      couponSlotsLeft: 25,
      couponMaxUses: 25,
      couponFreeMonths: 2
    },
    selectedPlan: 'initial_99',
    paymentMode: 'create',
    renewListingTarget: null,
    appliedCoupon: null,
    pendingListingDraft: null
  };

  const dom = {};

  function cacheDom() {
    dom.loginScreen = document.getElementById('login-screen');
    dom.appShell = document.getElementById('app-shell');
    dom.loginForm = document.getElementById('login-form');
    dom.loginName = document.getElementById('login-name');
    dom.loginPhone = document.getElementById('login-phone');
    dom.phoneValidationHint = document.getElementById('phone-validation-hint');
    dom.otpStep = document.getElementById('otp-step');
    dom.otpStatusBanner = document.getElementById('otp-status-banner');
    dom.loginOtp = document.getElementById('login-otp');
    dom.loginError = document.getElementById('login-error');
    dom.btnSendOtp = document.getElementById('btn-send-otp');
    dom.btnVerifyOtp = document.getElementById('btn-verify-otp');
    dom.btnChangePhone = document.getElementById('btn-change-phone');
    dom.btnGuestBrowse = document.getElementById('btn-guest-browse');
    dom.btnCloseLogin = document.getElementById('btn-close-login');
    dom.btnResendOtp = document.getElementById('btn-resend-otp');
    dom.headerUserName = document.getElementById('header-user-name');
    dom.btnGoAdmin = document.getElementById('btn-go-admin');
    dom.btnLogout = document.getElementById('btn-logout');

    dom.navTabs = document.querySelectorAll('.nav-tab');
    dom.tabPanels = {
      discover: document.getElementById('tab-discover'),
      onboard: document.getElementById('tab-onboard')
    };

    dom.citySearchInput = document.getElementById('city-search-input');
    dom.poiAutocomplete = document.getElementById('poi-autocomplete');
    dom.btnCityGo = document.getElementById('btn-city-go');
    dom.btnLiveGps = document.getElementById('btn-live-gps');
    dom.gpsBtnLabel = document.getElementById('gps-btn-label');
    dom.locationStatus = document.getElementById('location-status');

    dom.smartSearchInput = document.getElementById('smart-search-input');
    dom.btnSmartSearch = document.getElementById('btn-smart-search');
    dom.btnClearSearch = document.getElementById('btn-clear-search');
    dom.quickQueryChips = document.querySelectorAll('.chip-query');
    dom.parsedIntentBar = document.getElementById('parsed-intent-bar');

    dom.radiusFilterGroup = document.getElementById('filter-radius');
    dom.genderFilterGroup = document.getElementById('filter-gender');
    dom.roomTypeFilterGroup = document.getElementById('filter-room-type');
    dom.maxRentSlider = document.getElementById('filter-max-rent');
    dom.maxRentDisplay = document.getElementById('max-rent-display');
    dom.toggleGeyser = document.getElementById('toggle-geyser');
    dom.toggleMess = document.getElementById('toggle-mess');
    dom.toggleWifi = document.getElementById('toggle-wifi');
    dom.toggleAvailable = document.getElementById('toggle-available');
    dom.toggleVerified = document.getElementById('toggle-verified');
    dom.toggleOffMaps = document.getElementById('toggle-offmaps');
    dom.toggleSaved = document.getElementById('toggle-saved');
    dom.labelSavedChip = document.getElementById('label-saved-chip');
    dom.chipMyListings = document.getElementById('chip-my-listings');
    dom.toggleMyListings = document.getElementById('toggle-my-listings');
    dom.btnResetFilters = document.getElementById('btn-reset-filters');
    dom.btnEmptyReset = document.getElementById('btn-empty-reset');
    dom.btnEmptyAllIndia = document.getElementById('btn-empty-all-india');

    dom.btnToggleMap = document.getElementById('btn-toggle-map');
    dom.mapToggleLabel = document.getElementById('map-toggle-label');
    dom.mapSection = document.getElementById('map-section');
    dom.worldSearchInput = document.getElementById('world-search-input');
    dom.mapPoiAutocomplete = document.getElementById('map-poi-autocomplete');
    dom.btnWorldSearch = document.getElementById('btn-world-search');
    dom.poiCategoryBar = document.getElementById('poi-category-bar');
    dom.poiCountAll = document.getElementById('poi-count-all');
    dom.btnLayerStreet = document.getElementById('btn-layer-street');
    dom.btnLayerSatellite = document.getElementById('btn-layer-satellite');
    dom.btnMapMyLocation = document.getElementById('btn-map-my-location');
    dom.btnRecenterMap = document.getElementById('btn-recenter-map');
    dom.mapBox = document.getElementById('map');
    dom.mapFallbackBanner = document.getElementById('map-fallback-banner');
    dom.resultsCount = document.getElementById('results-count');
    dom.resultsSubtitle = document.getElementById('results-subtitle');
    dom.listingsGrid = document.getElementById('listings-grid');
    dom.emptyState = document.getElementById('empty-state');
    dom.btnBannerList = document.getElementById('btn-banner-list');
    dom.footerNavBtns = document.querySelectorAll('[data-nav]');
    dom.footerQuickFilterBtns = document.querySelectorAll('[data-quick-filter]');

    dom.ownerForm = document.getElementById('owner-form');
    dom.ownerCity = document.getElementById('owner-city');
    dom.btnOwnerGeocode = document.getElementById('btn-owner-geocode');
    dom.btnOwnerGps = document.getElementById('btn-owner-gps');
    dom.ownerPinStatus = document.getElementById('owner-pin-status');
    dom.ownerPickerMap = document.getElementById('owner-picker-map');
    dom.ownerPhotosInput = document.getElementById('owner-photos');
    dom.ownerPhotoPreviews = document.getElementById('owner-photo-previews');
    dom.ownerFormError = document.getElementById('owner-form-error');
    dom.onboardGuestNotice = document.getElementById('onboard-guest-notice');
    dom.btnOnboardSignin = document.getElementById('btn-onboard-signin');
    dom.ownerPlanSection = document.getElementById('owner-plan-section');
    dom.labelPlanOnetime = document.getElementById('label-plan-onetime');
    dom.labelPlanMonthly = document.getElementById('label-plan-monthly');
    dom.ownerCouponInput = document.getElementById('owner-coupon-input');
    dom.btnApplyCoupon = document.getElementById('btn-apply-coupon');
    dom.btnClearCoupon = document.getElementById('btn-clear-coupon');
    dom.couponLiveHint = document.getElementById('coupon-live-hint');
    dom.btnOwnerSubmit = document.getElementById('btn-owner-submit');

    dom.ownerPaymentModal = document.getElementById('owner-payment-modal');
    dom.paymentModalSubtitle = document.getElementById('payment-modal-subtitle');
    dom.paymentPlanLabel = document.getElementById('payment-plan-label');
    dom.paymentPlanTitle = document.getElementById('payment-plan-title');
    dom.paymentAmountTag = document.getElementById('payment-amount-tag');
    dom.modalCouponBox = document.getElementById('modal-coupon-box');
    dom.modalCouponInput = document.getElementById('modal-coupon-input');
    dom.btnModalApplyCoupon = document.getElementById('btn-modal-apply-coupon');
    dom.modalCouponStatus = document.getElementById('modal-coupon-status');
    dom.paymentUpiInstructions = document.getElementById('payment-upi-instructions');
    dom.btnUpiDeepLink = document.getElementById('btn-upi-deep-link');
    dom.btnCopyUpiId = document.getElementById('btn-copy-upi-id');
    dom.btnRazorpayPay = document.getElementById('btn-razorpay-pay');
    dom.ownerPaymentForm = document.getElementById('owner-payment-form');
    dom.paymentUtrInput = document.getElementById('payment-utr-input');
    dom.paymentFormError = document.getElementById('payment-form-error');
    dom.btnSubmitPaymentUtr = document.getElementById('btn-submit-payment-utr');
    dom.btnClosePaymentModal = document.getElementById('btn-close-payment-modal');
    dom.btnCancelPaymentModal = document.getElementById('btn-cancel-payment-modal');

    dom.ownerEditModal = document.getElementById('owner-edit-modal');
    dom.editModalSubtitle = document.getElementById('edit-modal-subtitle');
    dom.ownerEditForm = document.getElementById('owner-edit-form');
    dom.editRent = document.getElementById('edit-rent');
    dom.editBeds = document.getElementById('edit-beds');
    dom.btnEditMarkFull = document.getElementById('btn-edit-mark-full');
    dom.editElectricity = document.getElementById('edit-electricity');
    dom.editGateRule = document.getElementById('edit-gate-rule');
    dom.editFormError = document.getElementById('edit-form-error');
    dom.btnCloseEditModal = document.getElementById('btn-close-edit-modal');
    dom.btnCancelEditModal = document.getElementById('btn-cancel-edit-modal');
    dom.btnSaveEditModal = document.getElementById('btn-save-edit-modal');

    dom.btnSuggestPoi = document.getElementById('btn-suggest-poi');
    dom.suggestPoiModal = document.getElementById('suggest-poi-modal');
    dom.suggestPoiForm = document.getElementById('suggest-poi-form');
    dom.poiName = document.getElementById('poi-name');
    dom.poiCat = document.getElementById('poi-cat');
    dom.poiPlace = document.getElementById('poi-place');
    dom.btnPoiGeocode = document.getElementById('btn-poi-geocode');
    dom.poiPinStatus = document.getElementById('poi-pin-status');
    dom.poiPickerMap = document.getElementById('poi-picker-map');
    dom.poiFormError = document.getElementById('poi-form-error');
    dom.btnClosePoiModal = document.getElementById('btn-close-poi-modal');
    dom.btnCancelPoiModal = document.getElementById('btn-cancel-poi-modal');
    dom.btnSubmitPoi = document.getElementById('btn-submit-poi');

    dom.photoLightbox = document.getElementById('photo-lightbox');
    dom.lightboxImg = document.getElementById('lightbox-img');
    dom.lightboxCaption = document.getElementById('lightbox-caption');
    dom.btnCloseLightbox = document.getElementById('btn-close-lightbox');
    dom.btnLightboxPrev = document.getElementById('btn-lightbox-prev');
    dom.btnLightboxNext = document.getElementById('btn-lightbox-next');
    dom.toastContainer = document.getElementById('toast-container');
  }

  /* =========================================================================
   * 4. UI HELPERS
   * ========================================================================= */
  function showToast(message, variant = 'default') {
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'success' ? 'toast-success' : variant === 'error' ? 'toast-error' : ''}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function switchTab(tabName) {
    appState.activeTab = tabName;
    dom.navTabs.forEach((btn) => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    Object.entries(dom.tabPanels).forEach(([key, panel]) => {
      const isMatch = key === tabName;
      panel.classList.toggle('active', isMatch);
      panel.hidden = !isMatch;
    });
    if (tabName === 'discover' && appState.mapInstance && appState.showMap) {
      setTimeout(() => appState.mapInstance.invalidateSize(), 120);
    }
    if (tabName === 'onboard') {
      initOwnerPickerMap();
    }
  }

  /* =========================================================================
   * 5. FILTERING, RANKING & RENDERING
   * ========================================================================= */
  function getComputedListings() {
    const all = DataService.getAllListings();
    const hasLocation = appState.referencePoint.type !== 'none';
    const { lat: refLat, lng: refLng } = appState.referencePoint;
    const f = appState.filters;
    const intent = appState.parsedIntent;

    const enriched = all.map((item) => {
      const distKm = hasLocation ? haversineKm(refLat, refLng, item.lat, item.lng) : null;
      const walkLabel = distKm !== null ? formatWalkingMinutes(distKm) : item.area;
      const matchReasons = [];
      let score = 0;

      if (intent) {
        if (intent.maxBudget !== null && item.rent <= intent.maxBudget) {
          score += 30;
          matchReasons.push(`Within ${formatINR(intent.maxBudget)}`);
        }
        if (intent.gender && (item.gender === intent.gender || item.gender === 'Co-ed / Any')) {
          score += 25;
          matchReasons.push(item.gender);
        }
        if (intent.roomType && item.roomType === intent.roomType) {
          score += 25;
          matchReasons.push(item.roomType);
        } else if (intent.pgHint && (item.roomType === 'Shared PG' || item.roomType === 'Single Room')) {
          score += 12;
          matchReasons.push('PG Stay');
        }
        intent.amenities.forEach((am) => {
          if (item.amenities[am]) {
            score += 15;
            const labels = { geyser: 'Geyser', mess: 'Mess/Food', wifi: 'Wi-Fi', heaterAllowed: 'Heater OK' };
            matchReasons.push(labels[am]);
          }
        });
        if (intent.textTerms.length > 0) {
          const hay = `${item.title} ${item.area} ${item.note}`.toLowerCase();
          intent.textTerms.forEach((term) => {
            if (hay.includes(term)) {
              score += 20;
              matchReasons.push(term);
            }
          });
        }
      }

      if (distKm !== null) {
        score += Math.max(0, 15 - distKm * 1.5);
      }
      if (item.isFeatured) score += 20;
      if (item.vacantBeds > 0) score += 5;

      return { ...item, distKm, walkLabel, score, matchReasons };
    });

    const filtered = enriched.filter((item) => {
      // Only show stays within chosen radius of the user's own location when a location is active
      if (hasLocation && f.radiusKm !== 'all' && item.distKm > Number(f.radiusKm)) {
        return false;
      }

      if (f.gender !== 'all' && item.gender !== f.gender) return false;
      if (f.roomType !== 'all' && item.roomType !== f.roomType) return false;
      if (item.rent > f.maxRent) return false;
      if (f.geyser && !item.amenities.geyser) return false;
      if (f.mess && !item.amenities.mess) return false;
      if (f.wifi && !item.amenities.wifi) return false;
      if (f.availableOnly && item.vacantBeds <= 0) return false;
      if (f.verifiedOnly && !item.verifiedVacantToday) return false;
      if (f.offMapsOnly && !item.isOffMaps) return false;
      if (f.savedOnly && !appState.favorites.includes(item.id)) return false;
      if (f.myListingsOnly) {
        const viewer = DataService.getAuthUser();
        const viewerPhone = viewer && viewer.phone !== 'guest' && viewer.sessionToken ? viewer.phone : '';
        const cleanOwner = (item.ownerPhone || '').replace(/\D/g, '');
        if (!viewerPhone || (item.createdByPhone !== viewerPhone && cleanOwner !== viewerPhone)) {
          return false;
        }
      }

      if (intent) {
        if (intent.maxBudget !== null && item.rent > intent.maxBudget) return false;
        if (intent.gender && item.gender !== intent.gender && item.gender !== 'Co-ed / Any') return false;
        if (intent.roomType && item.roomType !== intent.roomType) return false;
        if (intent.pgHint && item.roomType !== 'Shared PG' && item.roomType !== 'Single Room') return false;
        for (const am of intent.amenities) {
          if (!item.amenities[am]) return false;
        }
        if (intent.textTerms.length > 0) {
          const hay = `${item.title} ${item.area} ${item.roomType} ${item.note}`.toLowerCase();
          const anyMatched = intent.textTerms.some((t) => hay.includes(t));
          if (!anyMatched) return false;
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
        return b.isFeatured ? 1 : -1;
      }
      if (intent && Math.abs(b.score - a.score) > 0.5) {
        return b.score - a.score;
      }
      if (a.distKm !== null && b.distKm !== null) {
        return a.distKm - b.distKm;
      }
      return 0;
    });

    return filtered;
  }

  function renderParsedIntentBanner(resultCount) {
    const intent = appState.parsedIntent;
    if (!intent) {
      dom.parsedIntentBar.classList.add('hidden');
      dom.parsedIntentBar.innerHTML = '';
      return;
    }

    const chips = [];
    if (intent.maxBudget !== null) chips.push(`Budget ≤ ${formatINR(intent.maxBudget)}`);
    if (intent.gender) chips.push(`For: ${intent.gender}`);
    if (intent.roomType) chips.push(`Type: ${intent.roomType}`);
    else if (intent.pgHint) chips.push('Type: PG Stay');
    const amenityLabels = { geyser: 'Geyser', mess: 'Mess / Food', wifi: 'Wi-Fi', heaterAllowed: 'Heater OK' };
    intent.amenities.forEach((a) => chips.push(amenityLabels[a]));
    intent.textTerms.forEach((t) => chips.push(t));

    if (chips.length === 0) chips.push(`Keyword: "${intent.raw}"`);

    dom.parsedIntentBar.innerHTML = `
      <strong>Smart Match (${resultCount}):</strong>
      ${chips.map((c) => `<span class="intent-chip">${escapeHtml(c)}</span>`).join('')}
      <button type="button" class="btn-link" id="btn-inline-clear-query">Clear</button>
    `;
    dom.parsedIntentBar.classList.remove('hidden');

    const inlineClear = document.getElementById('btn-inline-clear-query');
    if (inlineClear) inlineClear.addEventListener('click', clearSmartSearch);
  }

  function createPlaceholderRoomVisual(item) {
    const palettes = {
      'Shared PG': { bg1: '#C7D2FE', bg2: '#BAE6FD', icon: '#4338CA' },
      'Single Room': { bg1: '#FECDD3', bg2: '#FDE68A', icon: '#BE123C' },
      '1RK': { bg1: '#A7F3D0', bg2: '#99F6E4', icon: '#047857' },
      '1BHK': { bg1: '#DDD6FE', bg2: '#C7D2FE', icon: '#5B21B6' }
    };
    const p = palettes[item.roomType] || palettes['Shared PG'];
    const uid = escapeHtml(item.id);
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
        <defs>
          <linearGradient id="g-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${p.bg1}"/>
            <stop offset="100%" stop-color="${p.bg2}"/>
          </linearGradient>
        </defs>
        <rect width="640" height="480" fill="url(#g-${uid})"/>
        <path d="M320 140 L215 215 L240 215 L240 315 L298 315 L298 255 L342 255 L342 315 L400 315 L400 215 L425 215 Z" fill="#FFFFFF" opacity="0.78"/>
        <rect x="298" y="255" width="44" height="60" rx="4" fill="${p.icon}" opacity="0.28"/>
      </svg>
    `.trim();
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function getListingPhotos(item) {
    if (Array.isArray(item.photos) && item.photos.length > 0) return item.photos;
    return [createPlaceholderRoomVisual(item)];
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image'));
        img.onload = () => {
          const maxW = 720;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderOwnerPhotoPreviews() {
    if (!dom.ownerPhotoPreviews) return;
    if (appState.ownerDraftPhotos.length === 0) {
      dom.ownerPhotoPreviews.classList.add('hidden');
      dom.ownerPhotoPreviews.innerHTML = '';
      return;
    }
    dom.ownerPhotoPreviews.classList.remove('hidden');
    dom.ownerPhotoPreviews.innerHTML = appState.ownerDraftPhotos
      .map(
        (src, idx) => `
          <div class="photo-preview-item">
            <img src="${src}" alt="Uploaded room photo ${idx + 1}" />
            <button type="button" class="btn-remove-photo" data-idx="${idx}" aria-label="Remove photo">&times;</button>
          </div>
        `
      )
      .join('');
  }

  function openLightbox(photos, title, index = 0) {
    appState.lightbox = { photos, title, index };
    updateLightboxUI();
    dom.photoLightbox.classList.remove('hidden');
  }

  function updateLightboxUI() {
    const { photos, title, index } = appState.lightbox;
    if (!photos.length) return;
    dom.lightboxImg.src = photos[index];
    dom.lightboxCaption.textContent = `${title} · Photo ${index + 1} of ${photos.length}`;
    const multi = photos.length > 1;
    dom.btnLightboxPrev.classList.toggle('hidden', !multi);
    dom.btnLightboxNext.classList.toggle('hidden', !multi);
  }

  function closeLightbox() {
    dom.photoLightbox.classList.add('hidden');
  }

  function renderListings(items) {
    const hasLocation = appState.referencePoint.type !== 'none';
    dom.resultsCount.textContent = `${items.length} Stay${items.length === 1 ? '' : 's'} ${hasLocation ? 'near you' : 'across Himachal'}`;
    dom.resultsSubtitle.textContent = hasLocation
      ? `Sorted from ${appState.referencePoint.name} · 100% free direct owner contact`
      : '100% free for Himachal students · Direct landlord calls & winter rules';

    if (items.length === 0) {
      dom.listingsGrid.innerHTML = '';
      const totalCount = DataService.getAllListings().length;
      const titleEl = dom.emptyState.querySelector('h3');
      const descEl = dom.emptyState.querySelector('p');
      if (totalCount === 0) {
        if (titleEl) titleEl.textContent = 'No PGs or rooms listed in Himachal yet';
        if (descEl) descEl.textContent = 'Be the first landlord in your Himachal town to list a room for free.';
        dom.btnEmptyReset.textContent = 'List Your Property (Free)';
        dom.btnEmptyReset.dataset.mode = 'onboard';
        dom.btnEmptyAllIndia.classList.add('hidden');
      } else {
        if (titleEl) titleEl.textContent = 'No rooms found within this area or filter';
        if (descEl) descEl.textContent = 'Try expanding your radius to All Himachal, raising your budget, or listing a room here.';
        dom.btnEmptyReset.textContent = 'Reset Filters';
        dom.btnEmptyReset.dataset.mode = 'reset';
        dom.btnEmptyAllIndia.classList.toggle('hidden', appState.filters.radiusKm === 'all');
      }
      dom.emptyState.classList.remove('hidden');
      return;
    }

    dom.emptyState.classList.add('hidden');
    const authUser = DataService.getAuthUser();
    const viewerPhone = authUser ? authUser.phone : '';

    dom.listingsGrid.innerHTML = items
      .map((item) => {
        const isFav = appState.favorites.includes(item.id);
        const photos = getListingPhotos(item);
        const hasRealPhotos = Array.isArray(item.photos) && item.photos.length > 0;
        const bedsBadge =
          item.vacantBeds > 0
            ? `<span class="pg-beds-badge beds-open">${item.vacantBeds} bed${item.vacantBeds > 1 ? 's' : ''} left</span>`
            : `<span class="pg-beds-badge beds-full">Waitlist</span>`;

        const verifiedBadgeHtml = item.isVerified
          ? `<span class="photo-verified-pill"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zm-1.2 14-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4z"/></svg>HimNivas Verified</span>`
          : item.verifiedVacantToday
            ? `<span class="photo-verified-pill"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zm-1.2 14-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4z"/></svg>Verified</span>`
            : '';

        const sourceTag = item.isFeatured
          ? `<span class="photo-tag photo-tag-featured">Featured</span>`
          : '';

        const photoCountLabel = hasRealPhotos
          ? `${photos.length} photo${photos.length > 1 ? 's' : ''} · View`
          : 'Room preview';

        const miniThumbsHtml =
          photos.length > 1
            ? `<div class="pg-photo-thumbs">${photos
                .slice(1, 4)
                .map((src, i) => `<img src="${src}" alt="Room thumbnail ${i + 2}" class="pg-thumb-mini" />`)
                .join('')}</div>`
            : '';

        const distText =
          item.distKm !== null ? `${item.distKm.toFixed(1)} km · ${item.walkLabel}` : item.area;

        const verifiedStampHtml = item.verifiedVacantToday
          ? `<div class="verified-stamp-row"><span>Verified Vacant Today</span><span>${escapeHtml(item.lastVerifiedText || 'Verified Live')}</span></div>`
          : `<div class="verified-stamp-row is-stale"><span>${escapeHtml(item.lastVerifiedText || 'Waitlist Only')}</span><span>Call to check</span></div>`;

        const matchChipsHtml = item.matchReasons.length
          ? `<div class="match-reasons">${item.matchReasons
              .map((r) => `<span class="match-tag">${escapeHtml(r)}</span>`)
              .join('')}</div>`
          : '';

        const cleanPhone = (item.ownerPhone || '').replace(/\D/g, '');
        const formattedPhone = cleanPhone.length === 10 ? `+91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}` : cleanPhone;
        const waText = encodeURIComponent(
          `Namaste ${item.ownerName.split(' ')[0]}, I found "${item.title}" in ${item.area} on HimNivas (${formatINR(item.rent)}/mo). Is a bed/room available?`
        );

        const canManage =
          Boolean(viewerPhone) &&
          viewerPhone !== 'guest' &&
          Boolean(authUser && authUser.sessionToken) &&
          (viewerPhone === item.createdByPhone || viewerPhone === cleanPhone);

        const clicks = Number(item.contactClicks || 0);
        const leadBadgeHtml =
          canManage || clicks > 0
            ? `<span class="lead-pill">${clicks} student inquir${clicks === 1 ? 'y' : 'ies'}</span>`
            : '';

        const showRenew =
          canManage &&
          appState.pricing?.listingFeeEnabled !== false &&
          !appState.pricing?.isFounderBypass;

        const ownerActionsHtml = canManage
          ? `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
               <button type="button" class="btn-link btn-edit-listing" data-id="${escapeHtml(item.id)}">Edit / Beds</button>
               ${showRenew ? `<button type="button" class="btn-link btn-renew-listing" data-id="${escapeHtml(item.id)}">Renew ₹${Number(appState.pricing?.monthlyPriceInr ?? 69)}/mo</button>` : ''}
               <button type="button" class="btn-link btn-remove-listing" data-id="${escapeHtml(item.id)}" style="color:#dc2626;">Remove</button>
             </div>`
          : `<span>${escapeHtml(item.area)}</span>`;

        return `
          <article class="pg-card ${item.isFeatured ? 'is-featured' : ''} ${appState.highlightedId === item.id ? 'is-highlighted' : ''}" id="card-${escapeHtml(item.id)}">
            <div class="pg-photo-wrap" data-id="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="View photos of ${escapeHtml(item.title)}">
              <img src="${photos[0]}" alt="${escapeHtml(item.title)}" class="pg-photo-img" loading="lazy" />
              <div class="pg-photo-overlay-top">
                ${verifiedBadgeHtml}
                ${sourceTag}
              </div>
              <button type="button" class="heart-btn ${isFav ? 'on' : ''}" data-fav-id="${escapeHtml(item.id)}" aria-label="Save ${escapeHtml(item.title)}">
                <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>
              </button>
              <span class="pg-photo-count">${photoCountLabel}</span>
              ${miniThumbsHtml}
            </div>

            <div class="pg-card-body">
              <div class="pg-card-top">
                <div>
                  <h3 class="pg-title">${escapeHtml(item.title)}</h3>
                  <p class="pg-location-sub">${escapeHtml(distText)}</p>
                </div>
                ${bedsBadge}
              </div>

              <div class="pg-pill-row">
                <span class="pg-chip-indigo">${escapeHtml(item.roomType)}</span>
                <span class="pg-chip-outline">${escapeHtml(item.gender)}</span>
                ${item.isOffMaps ? `<span class="pg-chip-outline">Off-Maps</span>` : ''}
              </div>

              ${verifiedStampHtml}
              ${matchChipsHtml}

              <div class="cost-breakdown">
                <div class="cost-item">
                  <span class="cost-label">Deposit</span>
                  <span class="cost-val">${formatINR(item.deposit)}</span>
                </div>
                <div class="cost-item">
                  <span class="cost-label">Electricity</span>
                  <span class="cost-val">${escapeHtml(item.electricity)}</span>
                </div>
                <div class="cost-item cost-item-full">
                  <span class="cost-label">Gate &amp; Heater Rule</span>
                  <span class="cost-val">${escapeHtml(item.gateRule)}</span>
                </div>
              </div>

              <div class="pg-amenities">
                <span class="amenity-tag ${item.amenities.geyser ? 'is-included' : ''}">
                  ${item.amenities.geyser ? 'Geyser' : 'No Geyser'}
                </span>
                <span class="amenity-tag ${item.amenities.mess ? 'is-included' : ''}">
                  ${item.amenities.mess ? 'Mess' : 'Self/Tiffin'}
                </span>
                <span class="amenity-tag ${item.amenities.wifi ? 'is-included' : ''}">
                  ${item.amenities.wifi ? 'Wi-Fi' : 'No Wi-Fi'}
                </span>
                <span class="amenity-tag ${item.amenities.heaterAllowed ? 'is-included' : ''}">
                  ${item.amenities.heaterAllowed ? 'Heater OK' : 'No Heater'}
                </span>
              </div>

              <div class="pg-price-row">
                <p class="pg-rent">${formatINR(item.rent)} <span class="pg-rent-unit">/month</span></p>
                ${leadBadgeHtml}
              </div>

              <div class="pg-card-footer">
                <div class="contact-revealed-box">
                  <div class="contact-owner-info">
                    <strong>${escapeHtml(item.ownerName)}</strong>
                    <span class="contact-phone-text">${escapeHtml(formattedPhone)}</span>
                  </div>
                  <div class="contact-actions">
                    <a href="tel:+91${escapeHtml(cleanPhone)}" class="btn btn-secondary btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="call">Call</a>
                    <a href="https://wa.me/91${escapeHtml(cleanPhone)}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="whatsapp">WhatsApp</a>
                  </div>
                </div>
                <div class="card-extra-actions">
                  ${ownerActionsHtml}
                  <div class="card-extra-right">
                    <button type="button" class="btn-link btn-share-listing" data-id="${escapeHtml(item.id)}">Share</button>
                    <button type="button" class="btn-link btn-focus-map" data-id="${escapeHtml(item.id)}">Show on map</button>
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* =========================================================================
   * 6. HIMACHAL PRADESH LEAFLET MAP & INSTITUTES LAYER
   * ========================================================================= */
  const POI_META = {
    university: { label: 'University', color: '#C25E28', radius: 6.5 },
    college: { label: 'College / ITI', color: '#D97706', radius: 5.2 },
    coaching: { label: 'Coaching', color: '#0284C7', radius: 5.8 },
    library: { label: 'Library', color: '#7C3AED', radius: 5.5 },
    organisation: { label: 'Organisation', color: '#475569', radius: 4.8 }
  };

  const VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
  const VECTOR_ATTRIBUTION = '&copy; OpenFreeMap &copy; OpenStreetMap contributors';

  function hasWebGLSupport() {
    try {
      const canvas = document.createElement('canvas');
      return Boolean(
        window.WebGLRenderingContext &&
          (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
      );
    } catch {
      return false;
    }
  }

  function createOsmRasterLayer(onTileError) {
    const layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 21,
      maxNativeZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });
    if (typeof onTileError === 'function') layer.on('tileerror', onTileError);
    return layer;
  }

  function createHighDetailStreetLayer(onFallbackToOsm, onTileError) {
    if (typeof L.maplibreGL !== 'function' || !hasWebGLSupport()) {
      return createOsmRasterLayer(onTileError);
    }

    const vectorLayer = L.maplibreGL({
      style: VECTOR_STYLE_URL,
      interactive: false,
      pane: 'tilePane',
      attribution: VECTOR_ATTRIBUTION
    });

    vectorLayer.on('add', (ev) => {
      const map = ev.target && ev.target._map;
      const glMap = typeof vectorLayer.getMaplibreMap === 'function' ? vectorLayer.getMaplibreMap() : null;
      if (!glMap) return;

      let buildingsStyled = false;
      const enhanceBuildings = () => {
        if (buildingsStyled) return;
        try {
          if (!glMap.getLayer('building')) return;
          buildingsStyled = true;
          glMap.setLayerZoomRange('building', 12.5, 24);
          glMap.setPaintProperty('building', 'fill-color', '#e6e1d8');
          glMap.setPaintProperty('building', 'fill-outline-color', '#b5ada0');
          if (glMap.getLayer('building-3d')) {
            glMap.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.78);
          }
        } catch {
          // Keep default style if partial load prevents paint mutation
        }
      };

      glMap.on('styledata', enhanceBuildings);
      glMap.on('load', enhanceBuildings);

      let fellBack = false;
      glMap.on('error', (errEv) => {
        const msg = String(errEv?.error?.message || '').toLowerCase();
        if (!fellBack && !glMap.isStyleLoaded() && (msg.includes('style') || msg.includes('failed to fetch') || msg.includes('webgl'))) {
          fellBack = true;
          if (typeof onFallbackToOsm === 'function') {
            onFallbackToOsm(map, vectorLayer);
          } else if (map && map.hasLayer(vectorLayer)) {
            map.removeLayer(vectorLayer);
            createOsmRasterLayer(onTileError).addTo(map);
          }
        }
      });
    });

    return vectorLayer;
  }

  function createSatelliteHybridLayer(onTileError) {
    const imagery = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 21,
        maxNativeZoom: 18,
        zIndex: 1,
        attribution: '&copy; Esri, Maxar, Earthstar Geographics'
      }
    );
    const transport = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 21,
        maxNativeZoom: 18,
        zIndex: 2,
        opacity: 0.9
      }
    );
    const places = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_And_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 21,
        maxNativeZoom: 18,
        zIndex: 3
      }
    );
    if (typeof onTileError === 'function') imagery.on('tileerror', onTileError);
    return L.layerGroup([imagery, transport, places]);
  }

  function addStreetLayerSafely(map, streetLayer, onTileError) {
    try {
      streetLayer.addTo(map);
      return streetLayer;
    } catch {
      const osmLayer = createOsmRasterLayer(onTileError);
      osmLayer.addTo(map);
      return osmLayer;
    }
  }

  function initMap() {
    if (typeof L === 'undefined') {
      dom.mapBox.innerHTML = `
        <div class="map-offline-box">
          <strong>Offline Map Mode</strong>
          <p>Map tiles could not load offline. Distances and room cards below still work normally.</p>
        </div>
      `;
      dom.mapFallbackBanner.classList.remove('hidden');
      return;
    }

    const map = L.map(dom.mapBox, {
      zoomControl: true,
      minZoom: 7,
      maxZoom: 21,
      maxBounds: [[29.8, 74.8], [33.8, 79.6]],
      maxBoundsViscosity: 0.7,
      worldCopyJump: false
    }).setView([HIMACHAL_CENTER.lat, HIMACHAL_CENTER.lng], HIMACHAL_CENTER.zoom);

    const onTileError = () => {
      if (!appState.tileErrorShown) {
        appState.tileErrorShown = true;
        dom.mapFallbackBanner.classList.remove('hidden');
      }
    };

    const fallbackToOsm = (targetMap, failedLayer) => {
      const osmLayer = createOsmRasterLayer(onTileError);
      if (appState.streetLayer === failedLayer) {
        appState.streetLayer = osmLayer;
      }
      if (targetMap && appState.activeMapLayer === 'street') {
        if (targetMap.hasLayer(failedLayer)) targetMap.removeLayer(failedLayer);
        if (!targetMap.hasLayer(osmLayer)) osmLayer.addTo(targetMap);
      }
    };

    const streetLayer = createHighDetailStreetLayer(fallbackToOsm, onTileError);
    const satelliteLayer = createSatelliteHybridLayer(onTileError);

    const activeStreetLayer = addStreetLayerSafely(map, streetLayer, onTileError);
    L.control.scale({ imperial: false, maxWidth: 110 }).addTo(map);

    appState.mapInstance = map;
    appState.streetLayer = activeStreetLayer;
    appState.satelliteLayer = satelliteLayer;
    appState.poiCanvasRenderer = L.canvas({ padding: 0.5 });
    appState.hpBorderLayer = L.layerGroup().addTo(map);
    appState.poisLayer = L.layerGroup().addTo(map);
    appState.markersLayer = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      renderHpPois();
    });

    // Floating GPS Locate button directly inside the Leaflet map canvas
    const LocateControl = L.Control.extend({
      options: { position: 'topleft' },
      onAdd() {
        const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
        const link = L.DomUtil.create('a', 'leaflet-locate-btn', container);
        link.href = '#';
        link.title = 'Use My Location (Auto-detect)';
        link.setAttribute('role', 'button');
        link.setAttribute('aria-label', 'Use My Location');
        link.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/><circle cx="12" cy="12" r="8" stroke-opacity="0.45"/></svg>';
        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.on(link, 'click', (ev) => {
          L.DomEvent.preventDefault(ev);
          autoDetectLocation(false);
        });
        return container;
      }
    });
    map.addControl(new LocateControl());

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (!isInsideHimachal(lat, lng)) {
        showToast('HimNivas serves Himachal Pradesh only — please tap inside Himachal.', 'error');
        return;
      }
      appState.referencePoint = {
        type: 'pin',
        name: `Selected Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        lat,
        lng
      };
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Detect My Location';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Showing stays near your dropped pin (<code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code>)`;
      refreshView();
    });
  }

  function renderHpBorderOnMap() {
    if (!appState.mapInstance || !appState.hpBorderLayer || !appState.hpBorderGeoJson || typeof L === 'undefined') return;
    appState.hpBorderLayer.clearLayers();
    L.geoJSON(appState.hpBorderGeoJson, {
      style: {
        color: '#1B4332',
        weight: 2,
        opacity: 0.45,
        dashArray: '6 4',
        fillColor: '#2D6A4F',
        fillOpacity: 0.03
      },
      interactive: false
    }).addTo(appState.hpBorderLayer);
  }

  function renderHpPois() {
    if (!appState.mapInstance || !appState.poisLayer || typeof L === 'undefined') return;
    appState.poisLayer.clearLayers();
    if (appState.poiCategoryFilter === 'none' || !appState.hpPois.length) return;

    const zoom = appState.mapInstance.getZoom() || 8;
    const zoomScale = zoom >= 12 ? 1.35 : zoom >= 10 ? 1.15 : 0.85;
    const allListings = DataService.getAllListings();

    appState.hpPois.forEach((poi) => {
      if (appState.poiCategoryFilter !== 'all' && poi.cat !== appState.poiCategoryFilter) return;
      const meta = POI_META[poi.cat] || POI_META.organisation;
      const r = Math.max(3.5, Math.round(meta.radius * zoomScale * 10) / 10);

      const marker = L.circleMarker([poi.lat, poi.lng], {
        renderer: appState.poiCanvasRenderer,
        radius: r,
        fillColor: meta.color,
        color: '#ffffff',
        weight: zoom >= 11 ? 1.8 : 1.1,
        opacity: 0.95,
        fillOpacity: 0.9
      });

      marker.on('click', (ev) => {
        if (ev && ev.originalEvent) L.DomEvent.stopPropagation(ev);
        const nearbyCount = allListings.filter((item) => haversineKm(poi.lat, poi.lng, item.lat, item.lng) <= 5).length;
        const nearbyText =
          nearbyCount > 0
            ? `${nearbyCount} stay${nearbyCount > 1 ? 's' : ''} listed within 5 km`
            : 'See nearby & Himachal stays';
        const popupHtml = `
          <div style="min-width:195px;font-family:var(--font-ui, sans-serif);">
            <span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;text-transform:uppercase;background:${meta.color};color:#fff;margin-bottom:4px;">${escapeHtml(meta.label)}</span><br/>
            <strong style="font-size:13px;color:#14201A;">${escapeHtml(poi.name)}</strong><br/>
            <span style="font-size:11.5px;color:#4B5B53;">${escapeHtml(poi.place || 'Himachal Pradesh')} · ${escapeHtml(nearbyText)}</span><br/>
            <button type="button" onclick="window.__selectHpPoi('${escapeHtml(poi.id)}')" style="margin-top:8px;padding:6px 12px;border:none;border-radius:999px;background:#1B4332;color:#fff;cursor:pointer;font-size:12px;font-weight:600;width:100%;">
              Find PGs &amp; Rooms Near Here
            </button>
          </div>
        `;
        marker.bindPopup(popupHtml, { maxWidth: 260 }).openPopup();
      });

      marker.addTo(appState.poisLayer);
    });
  }

  function selectHpPoi(poi) {
    if (!poi) return;
    appState.referencePoint = {
      type: 'poi',
      name: poi.name,
      lat: poi.lat,
      lng: poi.lng
    };
    dom.citySearchInput.value = poi.name;
    dom.worldSearchInput.value = poi.name;
    if (dom.poiAutocomplete) dom.poiAutocomplete.classList.add('hidden');
    if (dom.mapPoiAutocomplete) dom.mapPoiAutocomplete.classList.add('hidden');
    dom.btnLiveGps.classList.remove('gps-active');
    dom.gpsBtnLabel.textContent = 'Detect My Location';
    dom.locationStatus.classList.remove('is-error');
    dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(poi.name)}</strong> (${escapeHtml(poi.place || 'HP')})`;
    if (appState.mapInstance) {
      appState.mapInstance.closePopup();
      appState.mapInstance.setView([poi.lat, poi.lng], poi.cat !== 'town' ? 16 : 14, { animate: true });
    }
    refreshView();
    showToast(`Focused near ${poi.name}`, 'success');
  }

  window.__selectHpPoi = function (id) {
    const poi = appState.hpPois.find((p) => p.id === id);
    if (poi) selectHpPoi(poi);
  };

  async function loadHpGeoData() {
    try {
      const res = await fetch('./hp-institutes.json');
      if (res.ok) {
        const data = await res.json();
        if (data.border) appState.hpBorderGeoJson = data.border;
        if (Array.isArray(data.pois)) appState.hpPois = data.pois;
      }

      const cloud = DataService.getCloudConfig();
      if (cloud.configured) {
        try {
          const commRes = await fetch(`${cloud.url}/rest/v1/hp_community_pois?select=id,name,cat,place,lat,lng&order=created_at.desc`, {
            headers: DataService.supabaseHeaders()
          });
          if (commRes.ok) {
            const commRows = await commRes.json();
            if (Array.isArray(commRows)) {
              const seen = new Set(appState.hpPois.map((p) => p.id));
              commRows.forEach((c) => {
                if (!seen.has(c.id)) {
                  appState.hpPois.push({
                    id: c.id,
                    name: c.name,
                    cat: c.cat,
                    place: c.place,
                    lat: Number(c.lat),
                    lng: Number(c.lng)
                  });
                }
              });
            }
          }
        } catch {
          // Community POIs optional offline
        }
      }

      if (dom.poiCountAll && appState.hpPois.length) {
        dom.poiCountAll.textContent = `(${appState.hpPois.length})`;
      }
      renderHpBorderOnMap();
      renderHpPois();
    } catch {
      // Silent fallback if offline without cache
    }
  }

  function findPoiMatches(query, limit = 8) {
    const q = (query || '').trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];

    appState.hpPois.forEach((p) => {
      const nameLow = p.name.toLowerCase();
      const hay = `${nameLow} ${(p.place || '').toLowerCase()} ${p.cat}`;
      if (!tokens.every((t) => hay.includes(t))) return;
      let score = 10;
      if (nameLow.startsWith(q)) score += 30;
      else if (nameLow.includes(q)) score += 15;
      if (p.cat === 'university') score += 6;
      else if (p.cat === 'coaching') score += 5;
      else if (p.cat === 'library') score += 4;
      scored.push({ kind: 'poi', score, item: p });
    });

    HP_HUBS.forEach((h) => {
      const hay = `${h.name.toLowerCase()} ${h.keys.join(' ')}`;
      if (!tokens.every((t) => hay.includes(t))) return;
      scored.push({
        kind: 'hub',
        score: h.name.toLowerCase().startsWith(q) ? 35 : 18,
        item: { name: h.name, cat: 'town', place: 'Himachal Town / Hub', lat: h.lat, lng: h.lng }
      });
    });

    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
    return scored.slice(0, limit).map((s) => s.item);
  }

  function renderPoiAutocomplete(listEl, matches) {
    if (!listEl) return;
    if (!matches.length) {
      listEl.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }
    listEl.innerHTML = matches
      .map((m, idx) => {
        const badgeLabel = m.cat === 'town' ? 'HP Town' : (POI_META[m.cat] ? POI_META[m.cat].label : m.cat);
        return `
          <button type="button" class="poi-ac-item" data-ac-idx="${idx}" role="option">
            <span>
              <span class="poi-ac-title">${escapeHtml(m.name)}</span>
              <span class="poi-ac-sub">${escapeHtml(m.place || 'Himachal Pradesh')}</span>
            </span>
            <span class="poi-cat-badge poi-cat-${escapeHtml(m.cat)}">${escapeHtml(badgeLabel)}</span>
          </button>
        `;
      })
      .join('');
    listEl.classList.remove('hidden');
  }

  function setMapLayer(mode) {
    if (!appState.mapInstance || !appState.streetLayer || !appState.satelliteLayer) return;
    appState.activeMapLayer = mode;
    if (mode === 'satellite') {
      if (appState.mapInstance.hasLayer(appState.streetLayer)) appState.mapInstance.removeLayer(appState.streetLayer);
      if (!appState.mapInstance.hasLayer(appState.satelliteLayer)) appState.satelliteLayer.addTo(appState.mapInstance);
    } else {
      if (appState.mapInstance.hasLayer(appState.satelliteLayer)) appState.mapInstance.removeLayer(appState.satelliteLayer);
      if (!appState.mapInstance.hasLayer(appState.streetLayer)) {
        appState.streetLayer = addStreetLayerSafely(appState.mapInstance, appState.streetLayer);
      }
    }
    dom.btnLayerStreet.classList.toggle('active', mode === 'street');
    dom.btnLayerSatellite.classList.toggle('active', mode === 'satellite');
  }

  async function geocodePlace(query) {
    const q = (query || '').trim();
    if (!q) return null;
    const lower = q.toLowerCase();

    // 1. Check verified Himachal institutes / coaching / libraries / organisations first
    const poiMatches = findPoiMatches(q, 1);
    if (poiMatches.length > 0 && poiMatches[0].cat !== 'town') {
      const hit = poiMatches[0];
      return { lat: hit.lat, lng: hit.lng, name: hit.name, isPoi: true };
    }

    // 2. Check built-in Himachal Pradesh town & campus dictionary (instant + offline safe)
    const hubMatch = HP_HUBS.find((h) => h.keys.some((k) => lower.includes(k)));
    if (hubMatch) {
      return { lat: hubMatch.lat, lng: hubMatch.lng, name: hubMatch.name };
    }

    // 3. Query Nominatim scoped explicitly to Himachal Pradesh, India & verify inside exact HP polygon
    const hpQuery = /himachal|hp\b/i.test(q) ? q : `${q}, Himachal Pradesh, India`;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(hpQuery)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) throw new Error('Geocoder unavailable');
    const results = await res.json();
    if (!Array.isArray(results) || results.length === 0) return null;

    const hpHit = results.find((r) => isInsideHimachal(parseFloat(r.lat), parseFloat(r.lon)));
    if (!hpHit) return null;

    return {
      lat: parseFloat(hpHit.lat),
      lng: parseFloat(hpHit.lon),
      name: hpHit.display_name.split(',').slice(0, 2).join(', ')
    };
  }

  async function searchCityOrPlace(query, sourceBtn = null) {
    const q = (query || '').trim();
    if (!q) {
      showToast('Enter a town, college, or tehsil in Himachal Pradesh.', 'error');
      return;
    }
    const prevLabel = sourceBtn ? sourceBtn.textContent : '';
    if (sourceBtn) {
      sourceBtn.disabled = true;
      sourceBtn.textContent = '...';
    }
    try {
      const hit = await geocodePlace(q);
      if (!hit) {
        showToast(`"${q}" not found in Himachal Pradesh. Try Shimla, Hamirpur, Solan, Kangra, Mandi, etc.`, 'error');
        return;
      }
      appState.referencePoint = { type: 'search', name: hit.name, lat: hit.lat, lng: hit.lng };
      dom.citySearchInput.value = hit.name;
      dom.worldSearchInput.value = hit.name;
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Detect My Location';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(hit.name)}</strong>`;
      if (appState.mapInstance) {
        appState.mapInstance.setView([hit.lat, hit.lng], hit.isPoi ? 16 : 14, { animate: true });
      }
      refreshView();
      showToast(`Location set to ${hit.name}`, 'success');
    } catch {
      showToast('Could not search location (check internet connection).', 'error');
    } finally {
      if (sourceBtn) {
        sourceBtn.disabled = false;
        sourceBtn.textContent = prevLabel;
      }
    }
  }

  function initOwnerPickerMap() {
    if (typeof L === 'undefined' || !dom.ownerPickerMap) return;
    if (!appState.ownerPickerMap) {
      const startLat = appState.referencePoint.type !== 'none' ? appState.referencePoint.lat : HIMACHAL_CENTER.lat;
      const startLng = appState.referencePoint.type !== 'none' ? appState.referencePoint.lng : HIMACHAL_CENTER.lng;
      const startZoom = appState.referencePoint.type !== 'none' ? 12 : HIMACHAL_CENTER.zoom;

      const picker = L.map(dom.ownerPickerMap, {
        zoomControl: true,
        minZoom: 7,
        maxZoom: 21,
        worldCopyJump: false
      }).setView([startLat, startLng], startZoom);

      addStreetLayerSafely(picker, createHighDetailStreetLayer());

      if (appState.hpBorderGeoJson) {
        L.geoJSON(appState.hpBorderGeoJson, {
          style: { color: '#1B4332', weight: 2, opacity: 0.45, dashArray: '6 4', fillOpacity: 0.03 },
          interactive: false
        }).addTo(picker);
      }

      picker.on('click', (e) => {
        if (!isInsideHimachal(e.latlng.lat, e.latlng.lng)) {
          showToast('Please pin a location inside Himachal Pradesh.', 'error');
          return;
        }
        setOwnerCustomPin(e.latlng.lat, e.latlng.lng);
      });
      appState.ownerPickerMap = picker;
    }
    setTimeout(() => appState.ownerPickerMap.invalidateSize(), 120);
  }

  function setOwnerCustomPin(lat, lng) {
    appState.ownerCustomCoords = { lat, lng };
    if (dom.ownerPinStatus) {
      dom.ownerPinStatus.innerHTML = `Pinned location: <code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code> (click map anytime to adjust)`;
    }
    if (appState.ownerPickerMap && typeof L !== 'undefined') {
      if (appState.ownerPickerMarker) {
        appState.ownerPickerMarker.setLatLng([lat, lng]);
      } else {
        appState.ownerPickerMarker = L.circleMarker([lat, lng], {
          radius: 9,
          fillColor: '#1B4332',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.95
        }).addTo(appState.ownerPickerMap);
      }
      appState.ownerPickerMap.setView([lat, lng], Math.max(appState.ownerPickerMap.getZoom(), 16));
    }
  }

  function renderMapMarkers(items) {
    if (!appState.mapInstance || !appState.markersLayer || typeof L === 'undefined') return;
    appState.markersLayer.clearLayers();

    if (appState.referencePoint.type !== 'none') {
      const { lat, lng, name, type } = appState.referencePoint;
      const isGps = type === 'gps';
      if (appState.filters.radiusKm !== 'all') {
        L.circle([lat, lng], {
          radius: Number(appState.filters.radiusKm) * 1000,
          color: isGps ? '#2563EB' : '#1B4332',
          weight: 1.5,
          dashArray: '5 5',
          fillColor: isGps ? '#3B82F6' : '#10b981',
          fillOpacity: 0.06,
          interactive: false
        }).addTo(appState.markersLayer);
      }
      if (isGps) {
        L.circleMarker([lat, lng], {
          radius: 18,
          fillColor: '#3B82F6',
          color: '#3B82F6',
          weight: 1,
          opacity: 0.35,
          fillOpacity: 0.16,
          interactive: false
        }).addTo(appState.markersLayer);
      }
      const customPin = L.circleMarker([lat, lng], {
        radius: 10,
        fillColor: isGps ? '#2563EB' : '#10b981',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 0.98
      });
      customPin.bindPopup(`<strong>${escapeHtml(name)}</strong><br/><span>${isGps ? 'Live GPS Location' : 'Selected reference point'}</span>`);
      customPin.addTo(appState.markersLayer);
    }

    items.forEach((item) => {
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: 9,
        fillColor: item.vacantBeds > 0 ? '#1B4332' : '#94a3b8',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95
      });

      const distLabel = item.distKm !== null ? `${item.distKm.toFixed(1)} km (${item.walkLabel})` : item.area;
      const popupHtml = `
        <div style="min-width:170px;font-family:sans-serif;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span>${formatINR(item.rent)}/mo · ${escapeHtml(item.gender)} · ${escapeHtml(item.roomType)}</span><br/>
          <span style="color:#2D6A4F;font-weight:600;">${escapeHtml(distLabel)}</span><br/>
          <button type="button" onclick="window.__focusListingCard('${escapeHtml(item.id)}')" style="margin-top:6px;padding:4px 10px;border:none;border-radius:999px;background:#1B4332;color:#fff;cursor:pointer;font-size:12px;font-weight:600;">
            View Card Details
          </button>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(appState.markersLayer);
    });
  }

  window.__focusListingCard = function (id) {
    appState.highlightedId = id;
    refreshView();
    const el = document.getElementById(`card-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  /* =========================================================================
   * 7. MAIN REFRESH & AUTO-LOCATION
   * ========================================================================= */
  function refreshView() {
    const computed = getComputedListings();
    renderParsedIntentBanner(computed.length);
    renderListings(computed);
    renderMapMarkers(computed);
  }

  function setMapGpsBtnBusy(busy, active = false) {
    if (dom.btnLiveGps) dom.btnLiveGps.disabled = busy;
    if (dom.btnMapMyLocation) {
      dom.btnMapMyLocation.disabled = busy;
      dom.btnMapMyLocation.textContent = busy ? 'Locating...' : active ? 'My Location ✓' : 'Use My Location';
      dom.btnMapMyLocation.classList.toggle('gps-active', active);
    }
  }

  function autoDetectLocation(silent = true) {
    if (!navigator.geolocation) {
      if (!silent) showToast('GPS is unavailable in this browser. Search your city above.', 'error');
      return;
    }
    if (!silent) {
      dom.gpsBtnLabel.textContent = 'Locating...';
      setMapGpsBtnBusy(true, false);
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const insideHp = isInsideHimachal(latitude, longitude);

        if (!insideHp) {
          setMapGpsBtnBusy(false, false);
          dom.gpsBtnLabel.textContent = 'Detect My Location';
          dom.btnLiveGps.classList.remove('gps-active');
          if (silent) {
            dom.locationStatus.textContent = 'Pick your Himachal town / campus above (you appear outside HP)';
            return;
          }
          appState.referencePoint = {
            type: 'gps',
            name: 'Your GPS Location',
            lat: latitude,
            lng: longitude
          };
          setRadiusFilter('all');
          dom.locationStatus.classList.remove('is-error');
          dom.locationStatus.innerHTML = `Detected GPS outside Himachal (<code>${latitude.toFixed(3)}, ${longitude.toFixed(3)}</code>) · Showing all HP stays`;
          showToast('Location detected outside Himachal — showing all HP stays.', 'info');
          return;
        }

        setMapGpsBtnBusy(false, true);
        appState.referencePoint = {
          type: 'gps',
          name: 'Your Live Location',
          lat: latitude,
          lng: longitude
        };
        dom.gpsBtnLabel.textContent = 'GPS Active';
        dom.btnLiveGps.classList.add('gps-active');
        dom.locationStatus.classList.remove('is-error');
        dom.locationStatus.innerHTML = `Showing rooms near your live GPS (<code>${latitude.toFixed(4)}, ${longitude.toFixed(4)}</code>)`;
        if (appState.mapInstance) {
          appState.mapInstance.setView([latitude, longitude], 16, { animate: true });
        }
        refreshView();
        if (!silent) showToast('Showing rooms near your live location!', 'success');
      },
      (err) => {
        setMapGpsBtnBusy(false, false);
        dom.gpsBtnLabel.textContent = 'Detect My Location';
        dom.btnLiveGps.classList.remove('gps-active');
        if (!silent) {
          const reason = err.code === 1 ? 'Location permission denied.' : 'Could not detect GPS.';
          dom.locationStatus.textContent = `${reason} Pick your Himachal town / campus above or tap map.`;
          dom.locationStatus.classList.add('is-error');
          showToast(`${reason} Pick your Himachal town above.`, 'error');
        } else if (appState.referencePoint.type === 'none') {
          dom.locationStatus.textContent = 'Pick your Himachal town / campus above or tap Detect My Location';
        }
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }

  /* =========================================================================
   * 8. SEARCH, FILTERS, OWNER SUBMIT & AUTH FLOWS
   * ========================================================================= */
  function clearSmartSearch() {
    appState.smartQueryRaw = '';
    appState.parsedIntent = null;
    dom.smartSearchInput.value = '';
    dom.btnClearSearch.classList.add('hidden');
    refreshView();
  }

  function applySmartSearch(queryText) {
    const trimmed = (queryText || '').trim();
    appState.smartQueryRaw = trimmed;
    dom.smartSearchInput.value = trimmed;
    dom.btnClearSearch.classList.toggle('hidden', !trimmed);
    appState.parsedIntent = parseHinglishQuery(trimmed);
    refreshView();
  }

  function setRadiusFilter(val) {
    appState.filters.radiusKm = val === 'all' ? 'all' : Number(val);
    dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === String(val));
    });
    refreshView();
  }

  function resetAllFilters() {
    appState.filters = {
      radiusKm: appState.referencePoint.type !== 'none' ? 25 : 'all',
      gender: 'all',
      roomType: 'all',
      maxRent: 18000,
      geyser: false,
      mess: false,
      wifi: false,
      availableOnly: false,
      verifiedOnly: false,
      offMapsOnly: false
    };

    dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === String(appState.filters.radiusKm));
    });
    dom.genderFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    dom.genderFilterGroup.querySelector('[data-value="all"]').classList.add('active');
    dom.roomTypeFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    dom.roomTypeFilterGroup.querySelector('[data-value="all"]').classList.add('active');
    dom.maxRentSlider.value = '18000';
    dom.maxRentDisplay.textContent = formatINR(18000);
    dom.toggleGeyser.checked = false;
    dom.toggleMess.checked = false;
    dom.toggleWifi.checked = false;
    dom.toggleAvailable.checked = false;
    dom.toggleVerified.checked = false;
    dom.toggleOffMaps.checked = false;
    if (dom.toggleSaved) dom.toggleSaved.checked = false;
    if (dom.toggleMyListings) dom.toggleMyListings.checked = false;

    clearSmartSearch();
  }

  function updateSavedChipLabel() {
    if (!dom.labelSavedChip) return;
    const n = appState.favorites.length;
    dom.labelSavedChip.textContent = n > 0 ? `Saved PGs (${n})` : 'Saved PGs';
  }

  function applyDeepLinkListing() {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'onboard') {
      switchTab('onboard');
      return;
    }
    const pgId = params.get('pg');
    if (!pgId) return;
    const match = DataService.getAllListings().find((l) => l.id === pgId);
    if (!match) return;
    appState.filters.radiusKm = 'all';
    if (dom.radiusFilterGroup) {
      dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.value === 'all');
      });
    }
    appState.highlightedId = match.id;
    refreshView();
    if (appState.mapInstance) {
      appState.mapInstance.setView([match.lat, match.lng], 15, { animate: true });
    }
    setTimeout(() => {
      const card = document.getElementById(`card-${match.id}`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);
  }

  function refreshPricingUI() {
    const p = appState.pricing || {};
    const oneTime = Number(p.oneTimePriceInr ?? 99);
    const monthly = Number(p.monthlyPriceInr ?? 69);

    if (dom.labelPlanOnetime) dom.labelPlanOnetime.textContent = `Step 1: ₹${oneTime} One-Time Publish Fee`;
    if (dom.labelPlanMonthly) dom.labelPlanMonthly.textContent = `Step 2: ₹${monthly} / Month From Next Month`;

    if (dom.ownerPlanSection) {
      dom.ownerPlanSection.classList.toggle('hidden', p.listingFeeEnabled === false || p.isFounderBypass === true);
    }
    if (dom.btnGoAdmin) {
      dom.btnGoAdmin.classList.toggle('hidden', p.isFounderBypass !== true);
    }

    if (dom.couponLiveHint) {
      if (appState.appliedCoupon) {
        dom.couponLiveHint.innerHTML = `<strong style="color:#166534;">✓ Coupon ${escapeHtml(appState.appliedCoupon.code)} applied!</strong> Free publish (₹0) + ${appState.appliedCoupon.freeMonths} months zero pay, then ₹${monthly}/mo (${appState.appliedCoupon.remainingSlots} launch slots left).`;
      } else if (p.defaultCouponCode && p.couponSlotsLeft > 0) {
        dom.couponLiveHint.innerHTML = `Launch Offer: First ${p.couponMaxUses} owners get <strong>FREE publish + ${p.couponFreeMonths} months zero pay</strong> with code <strong>${escapeHtml(p.defaultCouponCode)}</strong> (${p.couponSlotsLeft}/${p.couponMaxUses} slots left).`;
      } else if (p.defaultCouponCode && p.couponSlotsLeft === 0) {
        dom.couponLiveHint.textContent = `All 25 launch free slots are claimed. Publish fee is ₹${oneTime} one-time, then ₹${monthly}/month.`;
      }
    }

    if (dom.btnClearCoupon) {
      dom.btnClearCoupon.classList.toggle('hidden', !appState.appliedCoupon);
    }

    if (dom.btnOwnerSubmit) {
      if (p.isFounderBypass === true) {
        dom.btnOwnerSubmit.textContent = 'Publish Starter Listing (Founder Free)';
      } else if (p.listingFeeEnabled === false) {
        dom.btnOwnerSubmit.textContent = 'Publish Listing Now';
      } else if (appState.appliedCoupon) {
        dom.btnOwnerSubmit.textContent = `Publish Free (${appState.appliedCoupon.freeMonths} Months Zero Pay!)`;
      } else {
        dom.btnOwnerSubmit.textContent = `Proceed to Pay ₹${oneTime} & Publish`;
      }
    }
  }

  async function refreshPricingConfig() {
    const cfg = await DataService.loadPricingConfig();
    if (cfg) {
      appState.pricing = { ...appState.pricing, ...cfg };
      refreshPricingUI();
    }
  }

  function closeOwnerPaymentModal() {
    appState.pendingListingDraft = null;
    appState.renewListingTarget = null;
    appState.paymentMode = 'create';
    if (dom.ownerPaymentModal) dom.ownerPaymentModal.classList.add('hidden');
  }

  function openOwnerPaymentModal(mode = 'create', renewListing = null) {
    const isRenew = mode === 'renew' && renewListing;
    const draft = isRenew ? renewListing : appState.pendingListingDraft;
    if (!draft || !dom.ownerPaymentModal) return;

    appState.paymentMode = isRenew ? 'renew' : 'create';
    appState.renewListingTarget = isRenew ? renewListing : null;

    const p = appState.pricing || {};
    const oneTime = Number(p.oneTimePriceInr ?? 99);
    const monthly = Number(p.monthlyPriceInr ?? 69);
    const amount = isRenew ? monthly : oneTime;

    dom.paymentModalSubtitle.textContent = `${draft.title} · ${draft.area}`;
    if (dom.paymentPlanLabel) {
      dom.paymentPlanLabel.textContent = isRenew
        ? 'Monthly Active Listing Renewal (30 Days)'
        : `Publish Fee (1st Month Included · Then ₹${monthly}/mo)`;
    }
    dom.paymentPlanTitle.textContent = isRenew
      ? `₹${monthly} Monthly Renewal`
      : `₹${oneTime} One-Time Publish + ₹${monthly}/mo next month`;
    dom.paymentAmountTag.textContent = isRenew ? `₹${monthly}/mo` : `₹${oneTime}`;

    if (dom.modalCouponBox) {
      dom.modalCouponBox.classList.toggle('hidden', isRenew);
    }
    if (dom.modalCouponInput) dom.modalCouponInput.value = '';
    if (dom.modalCouponStatus) {
      dom.modalCouponStatus.textContent = !isRenew && p.couponSlotsLeft > 0
        ? `Tip: Apply ${p.defaultCouponCode || 'HIMFREE25'} (${p.couponSlotsLeft} free slots left for 2 months!).`
        : '';
    }
    if (dom.paymentUtrInput) dom.paymentUtrInput.value = '';
    if (dom.paymentFormError) dom.paymentFormError.classList.add('hidden');
    if (dom.btnSubmitPaymentUtr) {
      dom.btnSubmitPaymentUtr.textContent = isRenew ? `Submit ₹${monthly} Renewal UTR` : 'Submit Payment & Publish';
    }

    const upiId = (p.upiId || '').trim();
    const payee = (p.upiPayeeName || 'HimNivas').trim();
    if (upiId) {
      const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee)}&am=${amount}&cu=INR&tn=${encodeURIComponent((isRenew ? 'HimNivas Renew ' : 'HimNivas Publish ') + draft.title.slice(0, 22))}`;
      dom.paymentUpiInstructions.innerHTML = `Pay <strong>₹${amount}</strong> to UPI ID: <code>${escapeHtml(upiId)}</code> (${escapeHtml(payee)}), then enter your UTR number below.`;
      if (dom.btnUpiDeepLink) {
        dom.btnUpiDeepLink.href = upiUrl;
        dom.btnUpiDeepLink.classList.remove('hidden');
      }
      if (dom.btnCopyUpiId) dom.btnCopyUpiId.classList.remove('hidden');
    } else {
      dom.paymentUpiInstructions.innerHTML = !isRenew && p.couponSlotsLeft > 0
        ? `UPI ID is being configured — use launch coupon <strong>${escapeHtml(p.defaultCouponCode || 'HIMFREE25')}</strong> above to publish FREE for 2 months, or contact <code>rakshitfiverr@gmail.com</code>.`
        : `Contact <code>rakshitfiverr@gmail.com</code> for UPI details, then enter your Transaction Ref below.`;
      if (dom.btnUpiDeepLink) dom.btnUpiDeepLink.classList.add('hidden');
      if (dom.btnCopyUpiId) dom.btnCopyUpiId.classList.add('hidden');
    }

    if (dom.btnRazorpayPay) {
      dom.btnRazorpayPay.classList.toggle('hidden', !p.razorpayKeyId);
    }

    dom.ownerPaymentModal.classList.remove('hidden');
  }

  async function finalizeOwnerListingPublish(listingDraft, paymentMeta, btnEl, defaultBtnLabel) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Publishing...';
    }
    let savedListing = listingDraft;
    try {
      savedListing = await DataService.addListing(listingDraft, paymentMeta);
    } catch (err) {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = defaultBtnLabel;
      }
      throw err;
    }

    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = defaultBtnLabel;
    }

    const savedLat = listingDraft.lat;
    const savedLng = listingDraft.lng;
    const savedArea = listingDraft.area;

    closeOwnerPaymentModal();
    dom.ownerForm.reset();
    appState.ownerDraftPhotos = [];
    appState.ownerCustomCoords = null;
    appState.appliedCoupon = null;
    if (dom.ownerCouponInput) dom.ownerCouponInput.value = '';
    renderOwnerPhotoPreviews();
    document.getElementById('owner-beds').value = '2';
    document.getElementById('owner-electricity').value = 'Sub-meter ₹7/unit';
    document.getElementById('owner-gate-rule').value = '9:30 PM Gate · Room heater allowed';
    document.getElementById('owner-geyser').checked = true;
    document.getElementById('owner-wifi').checked = true;
    document.getElementById('owner-heater').checked = true;
    document.getElementById('owner-offmaps').checked = true;
    appState.selectedPlan = 'initial_99';
    await refreshPricingConfig();

    appState.referencePoint = { type: 'pin', name: savedArea, lat: savedLat, lng: savedLng };
    dom.citySearchInput.value = savedArea;
    dom.locationStatus.classList.remove('is-error');
    dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(savedArea)}</strong>`;

    resetAllFilters();
    appState.highlightedId = savedListing.status === 'pending' ? null : listingDraft.id;
    switchTab('discover');
    refreshView();
    if (appState.mapInstance) {
      appState.mapInstance.setView([savedLat, savedLng], 13, { animate: true });
    }
    if (savedListing.status === 'pending') {
      showToast(`"${listingDraft.title}" submitted! It will go live once payment/listing is verified.`, 'success');
    } else {
      showToast(`"${listingDraft.title}" is now live!`, 'success');
    }

    if (savedListing.status !== 'pending') {
      setTimeout(() => {
        const card = document.getElementById(`card-${listingDraft.id}`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }

  async function handleOwnerSubmit(e) {
    e.preventDefault();
    dom.ownerFormError.classList.add('hidden');

    const title = document.getElementById('owner-pg-name').value.trim();
    const areaCity = dom.ownerCity.value.trim();
    const gender = document.getElementById('owner-gender').value;
    const roomType = document.getElementById('owner-room-type').value;
    const rent = parseInt(document.getElementById('owner-rent').value, 10);
    const deposit = parseInt(document.getElementById('owner-deposit').value, 10);
    const vacantBeds = parseInt(document.getElementById('owner-beds').value, 10);
    const electricity = document.getElementById('owner-electricity').value.trim();
    const gateRule = document.getElementById('owner-gate-rule').value.trim();
    const ownerName = document.getElementById('owner-name').value.trim();
    const ownerPhone = document.getElementById('owner-phone').value.replace(/\D/g, '');

    const showErr = (msg) => {
      dom.ownerFormError.textContent = msg;
      dom.ownerFormError.classList.remove('hidden');
    };

    if (title.length < 3) return showErr('Please enter a valid PG or property name.');
    if (areaCity.length < 2) return showErr('Please enter your Himachal Town / Locality / Nearby College.');
    if (Number.isNaN(rent) || rent < 1000) return showErr('Please enter a valid monthly rent (minimum ₹1,000).');
    if (Number.isNaN(deposit) || deposit < 0) return showErr('Please enter a valid security deposit (0 or higher).');
    if (Number.isNaN(vacantBeds) || vacantBeds < 0) return showErr('Please enter valid vacant beds count.');
    if (!electricity) return showErr('Please specify electricity terms.');
    if (!gateRule) return showErr('Please specify gate timing & appliance rule.');
    if (ownerName.length < 2) return showErr('Please enter the owner or caretaker name.');
    const ownerPhoneCheck = validateIndianMobile(ownerPhone);
    if (!ownerPhoneCheck.valid) return showErr(ownerPhoneCheck.reason);

    if (!appState.ownerCustomCoords) {
      try {
        const hit = await geocodePlace(areaCity);
        if (hit) setOwnerCustomPin(hit.lat, hit.lng);
      } catch {
        // Ignore geocode network failure
      }
    }

    if (!appState.ownerCustomCoords) {
      return showErr('Please click "Find on Map", "Use My GPS", or tap on the map to pin your property location.');
    }
    if (!isInsideHimachal(appState.ownerCustomCoords.lat, appState.ownerCustomCoords.lng)) {
      return showErr('HimNivas currently serves Himachal Pradesh only. Please pin a location inside Himachal Pradesh.');
    }

    const authUser = DataService.getAuthUser();
    if (!authUser || authUser.phone === 'guest' || !authUser.sessionToken) {
      openLoginModal();
      return showErr('Please sign in with your verified Indian mobile number before publishing a listing.');
    }

    const newListing = {
      id: `owner-${Date.now()}`,
      title,
      isOffMaps: document.getElementById('owner-offmaps').checked,
      isFeatured: false,
      verifiedVacantToday: vacantBeds > 0,
      lastVerifiedText: vacantBeds > 0 ? 'Verified Just Now · Live' : 'Waitlist Only · Just Listed',
      area: areaCity,
      lat: Number(appState.ownerCustomCoords.lat.toFixed(5)),
      lng: Number(appState.ownerCustomCoords.lng.toFixed(5)),
      gender,
      roomType,
      rent,
      deposit,
      vacantBeds,
      electricity,
      gateRule,
      amenities: {
        geyser: document.getElementById('owner-geyser').checked,
        mess: document.getElementById('owner-mess').checked,
        wifi: document.getElementById('owner-wifi').checked,
        heaterAllowed: document.getElementById('owner-heater').checked
      },
      ownerName,
      ownerPhone: ownerPhoneCheck.clean,
      createdByPhone: authUser.phone,
      photos: [...appState.ownerDraftPhotos],
      note: '',
      contactClicks: 0
    };

    const feeEnabled = appState.pricing?.listingFeeEnabled !== false;
    const isFounderBypass = appState.pricing?.isFounderBypass === true;
    if (!feeEnabled || isFounderBypass || appState.appliedCoupon) {
      const btn = dom.btnOwnerSubmit || dom.ownerForm.querySelector('button[type="submit"]');
      const prevLabel = btn ? btn.textContent : 'Publish Listing Now';
      try {
        await finalizeOwnerListingPublish(
          newListing,
          {
            planType: isFounderBypass ? 'free' : appState.appliedCoupon ? 'coupon_free_2m' : 'free',
            couponCode: !isFounderBypass && appState.appliedCoupon ? appState.appliedCoupon.code : '',
            paymentMethod: isFounderBypass ? 'founder_free' : appState.appliedCoupon ? 'coupon' : 'free',
            paymentRef: !isFounderBypass && appState.appliedCoupon ? appState.appliedCoupon.code : ''
          },
          btn,
          prevLabel
        );
      } catch (err) {
        showErr((err && err.message) || 'Could not save listing — please try again.');
      }
      return;
    }

    appState.pendingListingDraft = newListing;
    openOwnerPaymentModal('create');
  }

  let otpCooldownTimer = null;

  function startResendCooldown(seconds = 30) {
    if (otpCooldownTimer) clearInterval(otpCooldownTimer);
    let left = seconds;
    dom.btnResendOtp.disabled = true;
    dom.btnResendOtp.textContent = `Resend in ${left}s`;
    otpCooldownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(otpCooldownTimer);
        otpCooldownTimer = null;
        dom.btnResendOtp.disabled = false;
        dom.btnResendOtp.textContent = 'Resend OTP';
      } else {
        dom.btnResendOtp.textContent = `Resend in ${left}s`;
      }
    }, 1000);
  }

  function resetLoginToPhoneStep() {
    if (otpCooldownTimer) {
      clearInterval(otpCooldownTimer);
      otpCooldownTimer = null;
    }
    appState.pendingOtp = null;
    appState.pendingLoginDraft = null;
    dom.loginName.readOnly = false;
    dom.loginPhone.readOnly = false;
    dom.loginOtp.value = '';
    if (dom.phoneValidationHint) {
      dom.phoneValidationHint.textContent = '';
      dom.phoneValidationHint.className = 'phone-validation-hint hidden';
    }
    dom.otpStep.classList.add('hidden');
    dom.loginError.classList.add('hidden');
    dom.btnSendOtp.classList.remove('hidden');
    dom.btnSendOtp.disabled = false;
    dom.btnSendOtp.textContent = 'Send OTP';
    dom.btnVerifyOtp.classList.add('hidden');
    dom.btnChangePhone.classList.add('hidden');
    dom.btnResendOtp.disabled = false;
    dom.btnResendOtp.textContent = 'Resend OTP';
  }

  function showLoginError(msg) {
    dom.loginError.textContent = msg;
    dom.loginError.classList.remove('hidden');
  }

  function updatePhoneHint() {
    if (!dom.phoneValidationHint) return;
    const digits = dom.loginPhone.value.replace(/\D/g, '').slice(0, 10);
    if (dom.loginPhone.value !== digits) dom.loginPhone.value = digits;
    if (!digits.length) {
      dom.phoneValidationHint.classList.add('hidden');
      dom.phoneValidationHint.classList.remove('is-valid', 'is-invalid');
      return;
    }
    if (digits.length < 10) {
      if (!/^[6-9]/.test(digits)) {
        dom.phoneValidationHint.textContent = 'Indian mobile numbers must start with 6, 7, 8, or 9.';
        dom.phoneValidationHint.className = 'phone-validation-hint is-invalid';
      } else {
        dom.phoneValidationHint.textContent = `${digits.length}/10 digits`;
        dom.phoneValidationHint.className = 'phone-validation-hint';
      }
      return;
    }
    const check = validateIndianMobile(digits);
    if (check.valid) {
      dom.phoneValidationHint.textContent = '✓ Valid Indian mobile number';
      dom.phoneValidationHint.className = 'phone-validation-hint is-valid';
    } else {
      dom.phoneValidationHint.textContent = `✗ ${check.reason}`;
      dom.phoneValidationHint.className = 'phone-validation-hint is-invalid';
    }
  }

  async function sendOtpFlow() {
    dom.loginError.classList.add('hidden');
    const name = dom.loginName.value.trim();
    const phoneCheck = validateIndianMobile(dom.loginPhone.value);

    if (name.length < 2) return showLoginError('Please enter your name (at least 2 characters).');
    if (!phoneCheck.valid) {
      updatePhoneHint();
      return showLoginError(phoneCheck.reason);
    }

    const phone = phoneCheck.clean;
    dom.loginPhone.value = phone;
    const cloud = DataService.getCloudConfig();
    if (!cloud.configured) {
      return showLoginError('Backend service unavailable. Please check your connection.');
    }

    dom.btnSendOtp.disabled = true;
    dom.btnSendOtp.textContent = 'Sending OTP...';

    try {
      const res = await fetch(`${cloud.url}/functions/v1/auth-otp`, {
        method: 'POST',
        headers: {
          apikey: cloud.key,
          Authorization: `Bearer ${cloud.key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action: 'send', name, phone })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        dom.btnSendOtp.disabled = false;
        dom.btnSendOtp.textContent = 'Send OTP';
        return showLoginError(data.error || 'Could not send SMS OTP. Please try again.');
      }

      appState.pendingOtp = 'sms_server';
      appState.pendingLoginDraft = { name, phone };
      dom.loginName.readOnly = true;
      dom.loginPhone.readOnly = true;
      if (data.mode === 'test_preview' && data.testOtp) {
        dom.otpStatusBanner.innerHTML = `Founder Test OTP for <strong>${escapeHtml(data.maskedPhone || `+91 ******${phone.slice(-4)}`)}</strong>: <strong>${escapeHtml(data.testOtp)}</strong> <small>(Fast2SMS ₹100 activation pending)</small>`;
      } else {
        dom.otpStatusBanner.innerHTML = `6-digit SMS OTP sent to <strong>${escapeHtml(data.maskedPhone || `+91 ******${phone.slice(-4)}`)}</strong> · Valid for 5 minutes.`;
      }
      dom.otpStep.classList.remove('hidden');
      dom.btnSendOtp.classList.add('hidden');
      dom.btnVerifyOtp.classList.remove('hidden');
      dom.btnChangePhone.classList.remove('hidden');
      dom.loginOtp.value = '';
      dom.loginOtp.focus();
      startResendCooldown(data.cooldownSec || 30);
      showToast(data.mode === 'test_preview' && data.testOtp ? `Test OTP: ${data.testOtp}` : 'SMS OTP sent to your mobile!', 'success');
    } catch {
      dom.btnSendOtp.disabled = false;
      dom.btnSendOtp.textContent = 'Send OTP';
      showLoginError('Network error while requesting OTP. Check your internet connection.');
    }
  }

  function openLoginModal() {
    resetLoginToPhoneStep();
    if (dom.loginScreen) dom.loginScreen.classList.remove('hidden');
  }

  function closeLoginModal() {
    if (dom.loginScreen) dom.loginScreen.classList.add('hidden');
  }

  async function syncAuthScreen() {
    let user = DataService.getAuthUser();
    if (!user) {
      user = DataService.loginUser({ name: 'Himachal Guest', phone: 'guest' });
    }
    closeLoginModal();
    if (dom.appShell) dom.appShell.classList.remove('hidden');

    const isGuest = user.phone === 'guest' || !user.sessionToken;
    const firstName = isGuest ? 'Guest' : user.name.split(/\s+/)[0];
    dom.headerUserName.textContent = isGuest ? 'Free Student Browse' : `Hi, ${firstName}`;
    const logoutLabel = dom.btnLogout ? dom.btnLogout.querySelector('span') : null;
    if (logoutLabel) logoutLabel.textContent = isGuest ? 'Sign In' : 'Logout';
    if (dom.onboardGuestNotice) dom.onboardGuestNotice.classList.toggle('hidden', !isGuest);
    if (dom.chipMyListings) {
      dom.chipMyListings.classList.toggle('hidden', isGuest);
      if (isGuest && dom.toggleMyListings) {
        dom.toggleMyListings.checked = false;
        appState.filters.myListingsOnly = false;
      }
    }
    if (dom.ownerForm) {
      const submitBtn = dom.ownerForm.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = isGuest;
    }

    await DataService.syncFromServer();
    await refreshPricingConfig();
    updateSavedChipLabel();
    refreshView();
    applyDeepLinkListing();
    if (appState.mapInstance && appState.showMap) {
      setTimeout(() => appState.mapInstance.invalidateSize(), 120);
    }
    if (!appState.autoLocateAttempted) {
      appState.autoLocateAttempted = true;
      autoDetectLocation(true);
    }
  }

  function bindEvents() {
    dom.loginPhone.addEventListener('input', updatePhoneHint);
    dom.btnSendOtp.addEventListener('click', sendOtpFlow);
    dom.btnResendOtp.addEventListener('click', sendOtpFlow);
    dom.btnChangePhone.addEventListener('click', resetLoginToPhoneStep);
    if (dom.btnGuestBrowse) {
      dom.btnGuestBrowse.addEventListener('click', () => {
        if (!DataService.getAuthUser()) {
          DataService.loginUser({ name: 'Himachal Guest', phone: 'guest' });
        }
        closeLoginModal();
      });
    }
    if (dom.btnCloseLogin) {
      dom.btnCloseLogin.addEventListener('click', closeLoginModal);
    }
    if (dom.loginScreen) {
      dom.loginScreen.addEventListener('click', (e) => {
        if (e.target === dom.loginScreen) closeLoginModal();
      });
    }

    dom.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!appState.pendingOtp) {
        sendOtpFlow();
        return;
      }
      dom.loginError.classList.add('hidden');
      const enteredOtp = dom.loginOtp.value.replace(/\D/g, '');
      if (!/^\d{6}$/.test(enteredOtp)) {
        return showLoginError('Please enter the 6-digit SMS OTP sent to your mobile.');
      }

      const cloud = DataService.getCloudConfig();
      dom.btnVerifyOtp.disabled = true;
      dom.btnVerifyOtp.textContent = 'Verifying...';
      try {
        const res = await fetch(`${cloud.url}/functions/v1/auth-otp`, {
          method: 'POST',
          headers: {
            apikey: cloud.key,
            Authorization: `Bearer ${cloud.key}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            action: 'verify',
            phone: appState.pendingLoginDraft.phone,
            otp: enteredOtp
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.verified) {
          return showLoginError(data.error || 'Incorrect or expired OTP.');
        }

        const user = DataService.loginUser({
          name: data.name || appState.pendingLoginDraft.name,
          phone: data.phone || appState.pendingLoginDraft.phone,
          sessionToken: data.sessionToken,
          isAdmin: Boolean(data.isAdmin)
        });
        appState.pendingOtp = null;
        appState.pendingLoginDraft = null;
        if (data.isAdmin) {
          showToast('Welcome Founder! Opening Admin Portal...', 'success');
          window.location.href = './admin.html';
          return;
        }
        await syncAuthScreen();
        showToast(`Welcome to HimNivas, ${user.name.split(/\s+/)[0]}!`, 'success');
      } catch {
        showLoginError('Network error while verifying OTP.');
      } finally {
        dom.btnVerifyOtp.disabled = false;
        dom.btnVerifyOtp.textContent = 'Verify & Continue';
      }
    });

    dom.btnLogout.addEventListener('click', () => {
      const current = DataService.getAuthUser();
      const isGuest = !current || current.phone === 'guest' || !current.sessionToken;
      if (isGuest) {
        openLoginModal();
        return;
      }
      DataService.logoutUser();
      DataService.loginUser({ name: 'Himachal Guest', phone: 'guest' });
      syncAuthScreen();
      showToast('Logged out successfully.');
    });

    dom.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    dom.btnLiveGps.addEventListener('click', () => autoDetectLocation(false));

    const wirePoiAutocomplete = (inputEl, listEl) => {
      if (!inputEl || !listEl) return;
      let currentMatches = [];
      inputEl.addEventListener('input', () => {
        currentMatches = findPoiMatches(inputEl.value, 8);
        renderPoiAutocomplete(listEl, currentMatches);
      });
      inputEl.addEventListener('focus', () => {
        if (inputEl.value.trim().length >= 2) {
          currentMatches = findPoiMatches(inputEl.value, 8);
          renderPoiAutocomplete(listEl, currentMatches);
        }
      });
      listEl.addEventListener('click', (e) => {
        const btn = e.target.closest('.poi-ac-item');
        if (!btn) return;
        const chosen = currentMatches[parseInt(btn.dataset.acIdx, 10)];
        if (chosen) selectHpPoi(chosen);
      });
      document.addEventListener('click', (e) => {
        if (!listEl.contains(e.target) && e.target !== inputEl) {
          listEl.classList.add('hidden');
        }
      });
    };

    wirePoiAutocomplete(dom.citySearchInput, dom.poiAutocomplete);
    wirePoiAutocomplete(dom.worldSearchInput, dom.mapPoiAutocomplete);

    if (dom.poiCategoryBar) {
      dom.poiCategoryBar.addEventListener('click', (e) => {
        const btn = e.target.closest('.poi-filter-pill');
        if (!btn) return;
        appState.poiCategoryFilter = btn.dataset.poiCat || 'all';
        dom.poiCategoryBar.querySelectorAll('.poi-filter-pill').forEach((p) => {
          p.classList.toggle('active', p === btn);
        });
        renderHpPois();
      });
    }

    dom.btnCityGo.addEventListener('click', () => {
      if (dom.poiAutocomplete) dom.poiAutocomplete.classList.add('hidden');
      searchCityOrPlace(dom.citySearchInput.value, dom.btnCityGo);
    });
    dom.citySearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (dom.poiAutocomplete) dom.poiAutocomplete.classList.add('hidden');
        searchCityOrPlace(dom.citySearchInput.value, dom.btnCityGo);
      }
    });

    dom.btnWorldSearch.addEventListener('click', () => {
      if (dom.mapPoiAutocomplete) dom.mapPoiAutocomplete.classList.add('hidden');
      searchCityOrPlace(dom.worldSearchInput.value, dom.btnWorldSearch);
    });
    dom.worldSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (dom.mapPoiAutocomplete) dom.mapPoiAutocomplete.classList.add('hidden');
        searchCityOrPlace(dom.worldSearchInput.value, dom.btnWorldSearch);
      }
    });

    dom.btnLayerStreet.addEventListener('click', () => setMapLayer('street'));
    dom.btnLayerSatellite.addEventListener('click', () => setMapLayer('satellite'));
    if (dom.btnMapMyLocation) {
      dom.btnMapMyLocation.addEventListener('click', () => autoDetectLocation(false));
    }
    dom.btnRecenterMap.addEventListener('click', () => {
      if (appState.mapInstance) {
        appState.mapInstance.setView([HIMACHAL_CENTER.lat, HIMACHAL_CENTER.lng], HIMACHAL_CENTER.zoom, { animate: true });
      }
    });

    if (dom.btnApplyCoupon) {
      dom.btnApplyCoupon.addEventListener('click', async () => {
        const code = (dom.ownerCouponInput?.value || '').trim().toUpperCase();
        if (!code) return showToast('Enter coupon code (e.g. HIMFREE25).', 'error');
        const user = DataService.getAuthUser();
        const phone = user && user.phone !== 'guest' ? user.phone : '';
        dom.btnApplyCoupon.disabled = true;
        const out = await DataService.validateCoupon(code, phone);
        dom.btnApplyCoupon.disabled = false;
        if (!out.valid) {
          appState.appliedCoupon = null;
          refreshPricingUI();
          return showToast(out.error || 'Invalid coupon code.', 'error');
        }
        appState.appliedCoupon = out;
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = out.code;
        refreshPricingUI();
        showToast(`Coupon ${out.code} applied! ${out.freeMonths} months free listing.`, 'success');
      });
    }

    if (dom.btnClearCoupon) {
      dom.btnClearCoupon.addEventListener('click', () => {
        appState.appliedCoupon = null;
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = '';
        refreshPricingUI();
      });
    }

    if (dom.btnClosePaymentModal) dom.btnClosePaymentModal.addEventListener('click', closeOwnerPaymentModal);
    if (dom.btnCancelPaymentModal) dom.btnCancelPaymentModal.addEventListener('click', closeOwnerPaymentModal);
    if (dom.ownerPaymentModal) {
      dom.ownerPaymentModal.addEventListener('click', (e) => {
        if (e.target === dom.ownerPaymentModal) closeOwnerPaymentModal();
      });
    }

    if (dom.btnCopyUpiId) {
      dom.btnCopyUpiId.addEventListener('click', () => {
        const upi = (appState.pricing?.upiId || '').trim();
        if (!upi) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(upi).then(() => showToast(`Copied UPI ID: ${upi}`, 'success'));
        } else {
          showToast(`UPI ID: ${upi}`);
        }
      });
    }

    if (dom.btnModalApplyCoupon) {
      dom.btnModalApplyCoupon.addEventListener('click', async () => {
        const draft = appState.pendingListingDraft;
        if (!draft) return;
        const code = (dom.modalCouponInput?.value || '').trim().toUpperCase();
        if (!code) {
          dom.modalCouponStatus.textContent = 'Enter a coupon code (e.g. HIMFREE25).';
          return;
        }
        const user = DataService.getAuthUser();
        dom.btnModalApplyCoupon.disabled = true;
        const out = await DataService.validateCoupon(code, user?.phone || '');
        if (!out.valid) {
          dom.btnModalApplyCoupon.disabled = false;
          dom.modalCouponStatus.textContent = out.error || 'Invalid coupon.';
          return;
        }
        try {
          await finalizeOwnerListingPublish(
            draft,
            {
              planType: 'coupon_free_2m',
              couponCode: out.code,
              paymentMethod: 'coupon',
              paymentRef: out.code
            },
            dom.btnModalApplyCoupon,
            'Apply & Publish Free'
          );
        } catch (err) {
          dom.btnModalApplyCoupon.disabled = false;
          dom.btnModalApplyCoupon.textContent = 'Apply & Publish Free';
          dom.modalCouponStatus.textContent = (err && err.message) || 'Could not apply coupon.';
        }
      });
    }

    if (dom.ownerPaymentForm) {
      dom.ownerPaymentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        dom.paymentFormError.classList.add('hidden');
        const utr = (dom.paymentUtrInput?.value || '').trim();
        if (utr.length < 6) {
          dom.paymentFormError.textContent = 'Enter a valid UPI UTR / Transaction Reference (min 6 characters).';
          dom.paymentFormError.classList.remove('hidden');
          return;
        }

        if (appState.paymentMode === 'renew' && appState.renewListingTarget) {
          const target = appState.renewListingTarget;
          dom.btnSubmitPaymentUtr.disabled = true;
          dom.btnSubmitPaymentUtr.textContent = 'Submitting...';
          const out = await DataService.renewListingPayment(target.id, {
            paymentMethod: 'upi',
            paymentRef: utr
          });
          dom.btnSubmitPaymentUtr.disabled = false;
          dom.btnSubmitPaymentUtr.textContent = `Submit ₹${Number(appState.pricing?.monthlyPriceInr ?? 69)} Renewal UTR`;
          if (!out || !out.ok) {
            dom.paymentFormError.textContent = (out && out.error) || 'Could not submit renewal.';
            dom.paymentFormError.classList.remove('hidden');
            return;
          }
          closeOwnerPaymentModal();
          showToast(`Renewal UTR submitted for "${target.title}"! Founder will verify shortly.`, 'success');
          await DataService.syncFromServer();
          refreshView();
          return;
        }

        const draft = appState.pendingListingDraft;
        if (!draft) return;
        try {
          await finalizeOwnerListingPublish(
            draft,
            {
              planType: 'initial_99',
              couponCode: '',
              paymentMethod: 'upi',
              paymentRef: utr
            },
            dom.btnSubmitPaymentUtr,
            'Submit Payment & Publish'
          );
        } catch (err) {
          dom.paymentFormError.textContent = (err && err.message) || 'Could not save listing payment.';
          dom.paymentFormError.classList.remove('hidden');
        }
      });
    }

    if (dom.btnRazorpayPay) {
      dom.btnRazorpayPay.addEventListener('click', () => {
        const isRenew = appState.paymentMode === 'renew' && appState.renewListingTarget;
        const draft = isRenew ? appState.renewListingTarget : appState.pendingListingDraft;
        const p = appState.pricing || {};
        if (!draft || !p.razorpayKeyId) return;
        const amountInr = isRenew ? Number(p.monthlyPriceInr ?? 69) : Number(p.oneTimePriceInr ?? 99);

        const openRzp = () => {
          const rzp = new window.Razorpay({
            key: p.razorpayKeyId,
            amount: amountInr * 100,
            currency: 'INR',
            name: 'HimNivas',
            description: isRenew ? `Monthly Renewal (₹${amountInr}/mo)` : `One-Time Publish Fee (₹${amountInr})`,
            prefill: {
              name: draft.ownerName,
              contact: `+91${draft.ownerPhone}`
            },
            handler: async (response) => {
              try {
                if (isRenew) {
                  const out = await DataService.renewListingPayment(draft.id, {
                    paymentMethod: 'razorpay',
                    paymentRef: response.razorpay_payment_id
                  });
                  if (!out || !out.ok) throw new Error((out && out.error) || 'Renewal save failed.');
                  closeOwnerPaymentModal();
                  showToast(`"${draft.title}" renewed for 30 days!`, 'success');
                  await DataService.syncFromServer();
                  refreshView();
                  return;
                }
                await finalizeOwnerListingPublish(
                  draft,
                  {
                    planType: 'initial_99',
                    couponCode: '',
                    paymentMethod: 'razorpay',
                    paymentRef: response.razorpay_payment_id
                  },
                  dom.btnRazorpayPay,
                  'Pay Online (Razorpay)'
                );
              } catch (err) {
                showToast((err && err.message) || 'Payment saved error.', 'error');
              }
            }
          });
          rzp.open();
        };

        if (window.Razorpay) {
          openRzp();
        } else {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = openRzp;
          s.onerror = () => showToast('Could not load Razorpay. Please use UPI payment.', 'error');
          document.head.appendChild(s);
        }
      });
    }

    dom.btnOwnerGeocode.addEventListener('click', async () => {
      const q = dom.ownerCity.value.trim();
      if (!q) return showToast('Enter your Himachal town or locality first.', 'error');
      dom.btnOwnerGeocode.disabled = true;
      dom.btnOwnerGeocode.textContent = '...';
      try {
        const hit = await geocodePlace(q);
        if (!hit) {
          showToast(`"${q}" not found in Himachal — click directly on the map below.`, 'error');
          return;
        }
        initOwnerPickerMap();
        setOwnerCustomPin(hit.lat, hit.lng);
        showToast(`Pinned ${hit.name}! Click map to fine-tune.`, 'success');
      } catch {
        showToast('Could not search map — click directly on the map below.', 'error');
      } finally {
        dom.btnOwnerGeocode.disabled = false;
        dom.btnOwnerGeocode.textContent = 'Find on Map';
      }
    });

    dom.btnOwnerGps.addEventListener('click', () => {
      if (!navigator.geolocation) return showToast('GPS not supported in this browser.', 'error');
      dom.btnOwnerGps.textContent = 'Locating...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          dom.btnOwnerGps.textContent = 'Use My GPS';
          initOwnerPickerMap();
          setOwnerCustomPin(pos.coords.latitude, pos.coords.longitude);
          showToast('Pinned your current GPS location!', 'success');
        },
        () => {
          dom.btnOwnerGps.textContent = 'Use My GPS';
          showToast('Could not get GPS — click anywhere on the map to pin.', 'error');
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    });

    dom.btnSmartSearch.addEventListener('click', () => applySmartSearch(dom.smartSearchInput.value));
    dom.smartSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applySmartSearch(dom.smartSearchInput.value);
      }
    });
    dom.smartSearchInput.addEventListener('input', () => {
      const hasVal = dom.smartSearchInput.value.trim().length > 0;
      dom.btnClearSearch.classList.toggle('hidden', !hasVal);
      if (!hasVal && appState.parsedIntent) clearSmartSearch();
    });
    dom.btnClearSearch.addEventListener('click', clearSmartSearch);
    dom.quickQueryChips.forEach((chip) => {
      chip.addEventListener('click', () => applySmartSearch(chip.dataset.query));
    });

    dom.radiusFilterGroup.addEventListener('click', (e) => {
      const pill = e.target.closest('.filter-pill');
      if (!pill) return;
      setRadiusFilter(pill.dataset.value);
    });

    dom.genderFilterGroup.addEventListener('click', (e) => {
      const pill = e.target.closest('.filter-pill');
      if (!pill) return;
      dom.genderFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      pill.classList.add('active');
      appState.filters.gender = pill.dataset.value;
      refreshView();
    });

    dom.roomTypeFilterGroup.addEventListener('click', (e) => {
      const pill = e.target.closest('.filter-pill');
      if (!pill) return;
      dom.roomTypeFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
      pill.classList.add('active');
      appState.filters.roomType = pill.dataset.value;
      refreshView();
    });

    dom.maxRentSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      appState.filters.maxRent = val;
      dom.maxRentDisplay.textContent = formatINR(val);
      refreshView();
    });

    [
      [dom.toggleGeyser, 'geyser'],
      [dom.toggleMess, 'mess'],
      [dom.toggleWifi, 'wifi'],
      [dom.toggleAvailable, 'availableOnly'],
      [dom.toggleVerified, 'verifiedOnly'],
      [dom.toggleOffMaps, 'offMapsOnly'],
      [dom.toggleSaved, 'savedOnly'],
      [dom.toggleMyListings, 'myListingsOnly']
    ].forEach(([el, key]) => {
      if (!el) return;
      el.addEventListener('change', () => {
        appState.filters[key] = el.checked;
        refreshView();
      });
    });

    dom.btnResetFilters.addEventListener('click', resetAllFilters);
    dom.btnEmptyReset.addEventListener('click', () => {
      if (dom.btnEmptyReset.dataset.mode === 'onboard') {
        switchTab('onboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        resetAllFilters();
      }
    });
    dom.btnEmptyAllIndia.addEventListener('click', () => setRadiusFilter('all'));

    dom.btnToggleMap.addEventListener('click', () => {
      appState.showMap = !appState.showMap;
      dom.mapSection.classList.toggle('hidden', !appState.showMap);
      dom.mapToggleLabel.textContent = appState.showMap ? 'Hide Map' : 'Show Map';
      if (appState.showMap && appState.mapInstance) {
        setTimeout(() => appState.mapInstance.invalidateSize(), 100);
      }
    });

    dom.listingsGrid.addEventListener('click', async (e) => {
      const favBtn = e.target.closest('.heart-btn');
      if (favBtn) {
        e.stopPropagation();
        const favId = favBtn.dataset.favId;
        const idx = appState.favorites.indexOf(favId);
        if (idx >= 0) {
          appState.favorites.splice(idx, 1);
          favBtn.classList.remove('on');
        } else {
          appState.favorites.push(favId);
          favBtn.classList.add('on');
        }
        DataService.saveFavorites(appState.favorites);
        updateSavedChipLabel();
        if (appState.filters.savedOnly) refreshView();
        return;
      }

      const shareBtn = e.target.closest('.btn-share-listing');
      if (shareBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === shareBtn.dataset.id);
        if (!listing) return;
        const shareUrl = `${window.location.origin}${window.location.pathname}?pg=${encodeURIComponent(listing.id)}`;
        const shareText = `${listing.title} (${listing.area}) · ${formatINR(listing.rent)}/mo on HimNivas`;
        if (navigator.share) {
          navigator.share({ title: listing.title, text: shareText, url: shareUrl }).catch(() => {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(`${shareText}\n${shareUrl}`)
            .then(() => showToast('Room link copied! Paste in WhatsApp to share.', 'success'))
            .catch(() => showToast(`Share link: ${shareUrl}`));
        } else {
          showToast(`Share link: ${shareUrl}`);
        }
        return;
      }

      const photoWrap = e.target.closest('.pg-photo-wrap');
      if (photoWrap) {
        const listing = DataService.getAllListings().find((l) => l.id === photoWrap.dataset.id);
        if (listing) openLightbox(getListingPhotos(listing), listing.title, 0);
        return;
      }

      const focusBtn = e.target.closest('.btn-focus-map');
      if (focusBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === focusBtn.dataset.id);
        if (!listing) return;
        if (!appState.showMap) {
          appState.showMap = true;
          dom.mapSection.classList.remove('hidden');
          dom.mapToggleLabel.textContent = 'Hide Map';
        }
        if (appState.mapInstance) {
          appState.mapInstance.invalidateSize();
          appState.mapInstance.setView([listing.lat, listing.lng], 15, { animate: true });
          dom.mapSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }

      const contactLink = e.target.closest('.btn-contact-track');
      if (contactLink) {
        const cid = contactLink.dataset.contactId;
        const chan = contactLink.dataset.channel || 'whatsapp';
        DataService.recordContactClick(cid, chan).then(() => refreshView());
        return;
      }

      const editBtn = e.target.closest('.btn-edit-listing');
      if (editBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === editBtn.dataset.id);
        if (listing) openOwnerEditModal(listing);
        return;
      }

      const renewBtn = e.target.closest('.btn-renew-listing');
      if (renewBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === renewBtn.dataset.id);
        if (listing) openOwnerPaymentModal('renew', listing);
        return;
      }

      const removeBtn = e.target.closest('.btn-remove-listing');
      if (removeBtn) {
        const res = await DataService.removeUserListing(removeBtn.dataset.id);
        if (res.deleted) {
          showToast('Your listing was removed.');
          refreshView();
        } else {
          showToast(res.error || 'Could not remove listing.', 'error');
        }
      }
    });

    dom.ownerPhotosInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      const slotsLeft = 4 - appState.ownerDraftPhotos.length;
      if (slotsLeft <= 0) {
        showToast('Maximum 4 room photos allowed per listing.', 'error');
        dom.ownerPhotosInput.value = '';
        return;
      }
      const chosen = files.slice(0, slotsLeft);
      try {
        const compressed = await Promise.all(chosen.map(compressImageFile));
        appState.ownerDraftPhotos.push(...compressed);
        renderOwnerPhotoPreviews();
        showToast(`${compressed.length} photo${compressed.length > 1 ? 's' : ''} ready.`, 'success');
      } catch {
        showToast('Could not process selected image.', 'error');
      }
      dom.ownerPhotosInput.value = '';
    });

    dom.ownerPhotoPreviews.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('.btn-remove-photo');
      if (!rmBtn) return;
      appState.ownerDraftPhotos.splice(parseInt(rmBtn.dataset.idx, 10), 1);
      renderOwnerPhotoPreviews();
    });

    dom.btnCloseLightbox.addEventListener('click', closeLightbox);
    dom.photoLightbox.addEventListener('click', (e) => {
      if (e.target === dom.photoLightbox) closeLightbox();
    });
    dom.btnLightboxPrev.addEventListener('click', () => {
      const len = appState.lightbox.photos.length;
      if (!len) return;
      appState.lightbox.index = (appState.lightbox.index - 1 + len) % len;
      updateLightboxUI();
    });
    dom.btnLightboxNext.addEventListener('click', () => {
      const len = appState.lightbox.photos.length;
      if (!len) return;
      appState.lightbox.index = (appState.lightbox.index + 1) % len;
      updateLightboxUI();
    });

    if (dom.btnBannerList) {
      dom.btnBannerList.addEventListener('click', () => {
        switchTab('onboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    dom.footerNavBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.nav);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
    dom.footerQuickFilterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.quickFilter;
        switchTab('discover');
        dom.genderFilterGroup.querySelectorAll('.filter-pill').forEach((p) => {
          p.classList.toggle('active', p.dataset.value === g);
        });
        appState.filters.gender = g;
        refreshView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    dom.ownerForm.addEventListener('submit', handleOwnerSubmit);

    if (dom.btnOnboardSignin) {
      dom.btnOnboardSignin.addEventListener('click', () => {
        openLoginModal();
      });
    }

    if (dom.btnCloseEditModal) dom.btnCloseEditModal.addEventListener('click', closeOwnerEditModal);
    if (dom.btnCancelEditModal) dom.btnCancelEditModal.addEventListener('click', closeOwnerEditModal);
    if (dom.ownerEditModal) {
      dom.ownerEditModal.addEventListener('click', (e) => {
        if (e.target === dom.ownerEditModal) closeOwnerEditModal();
      });
    }
    if (dom.btnEditMarkFull) {
      dom.btnEditMarkFull.addEventListener('click', () => {
        dom.editBeds.value = '0';
        showToast('Set beds to 0 (Full / Waitlist) — click Save Changes.');
      });
    }
    if (dom.ownerEditForm) {
      dom.ownerEditForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!appState.editingListingId) return;
        dom.editFormError.classList.add('hidden');
        const rent = parseInt(dom.editRent.value, 10);
        const vacantBeds = parseInt(dom.editBeds.value, 10);
        const electricity = dom.editElectricity.value.trim();
        const gateRule = dom.editGateRule.value.trim();

        if (Number.isNaN(rent) || rent < 1000) {
          dom.editFormError.textContent = 'Enter a valid monthly rent (minimum ₹1,000).';
          dom.editFormError.classList.remove('hidden');
          return;
        }
        if (Number.isNaN(vacantBeds) || vacantBeds < 0) {
          dom.editFormError.textContent = 'Vacant beds must be 0 or more.';
          dom.editFormError.classList.remove('hidden');
          return;
        }

        dom.btnSaveEditModal.disabled = true;
        dom.btnSaveEditModal.textContent = 'Saving...';
        const res = await DataService.updateListing(appState.editingListingId, {
          rent,
          vacantBeds,
          electricity,
          gateRule
        });
        dom.btnSaveEditModal.disabled = false;
        dom.btnSaveEditModal.textContent = 'Save Changes';

        if (!res.updated) {
          dom.editFormError.textContent = res.error || 'Could not update listing.';
          dom.editFormError.classList.remove('hidden');
          return;
        }

        closeOwnerEditModal();
        refreshView();
        showToast('Listing updated live!', 'success');
      });
    }

    if (dom.btnSuggestPoi) dom.btnSuggestPoi.addEventListener('click', openSuggestPoiModal);
    if (dom.btnClosePoiModal) dom.btnClosePoiModal.addEventListener('click', closeSuggestPoiModal);
    if (dom.btnCancelPoiModal) dom.btnCancelPoiModal.addEventListener('click', closeSuggestPoiModal);
    if (dom.suggestPoiModal) {
      dom.suggestPoiModal.addEventListener('click', (e) => {
        if (e.target === dom.suggestPoiModal) closeSuggestPoiModal();
      });
    }
    if (dom.btnPoiGeocode) {
      dom.btnPoiGeocode.addEventListener('click', async () => {
        const q = dom.poiPlace.value.trim();
        if (!q) return showToast('Enter a Himachal town or locality first.', 'error');
        dom.btnPoiGeocode.disabled = true;
        dom.btnPoiGeocode.textContent = '...';
        try {
          const hit = await geocodePlace(q);
          if (!hit) {
            showToast(`"${q}" not found in Himachal — tap directly on the map below.`, 'error');
            return;
          }
          initPoiPickerMap();
          setPoiCustomPin(hit.lat, hit.lng);
          showToast(`Pinned near ${hit.name}`, 'success');
        } catch {
          showToast('Could not search — tap directly on the map below.', 'error');
        } finally {
          dom.btnPoiGeocode.disabled = false;
          dom.btnPoiGeocode.textContent = 'Find Pin';
        }
      });
    }
    if (dom.suggestPoiForm) {
      dom.suggestPoiForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        dom.poiFormError.classList.add('hidden');
        const showPoiErr = (msg) => {
          dom.poiFormError.textContent = msg;
          dom.poiFormError.classList.remove('hidden');
        };

        const name = dom.poiName.value.trim();
        const cat = dom.poiCat.value;
        const place = dom.poiPlace.value.trim();
        if (name.length < 3) return showPoiErr('Enter a valid name (minimum 3 characters).');
        if (place.length < 2) return showPoiErr('Enter the Himachal town or locality.');

        if (!appState.poiCustomCoords) {
          try {
            const hit = await geocodePlace(place);
            if (hit) setPoiCustomPin(hit.lat, hit.lng);
          } catch {
            // Fall through to validation message
          }
        }
        if (!appState.poiCustomCoords) {
          return showPoiErr('Click "Find Pin" or tap on the map to pin its location inside Himachal.');
        }
        if (!isInsideHimachal(appState.poiCustomCoords.lat, appState.poiCustomCoords.lng)) {
          return showPoiErr('Location must be inside Himachal Pradesh.');
        }

        dom.btnSubmitPoi.disabled = true;
        dom.btnSubmitPoi.textContent = 'Adding...';
        const out = await DataService.addCommunityPoi({
          name,
          cat,
          place,
          lat: Number(appState.poiCustomCoords.lat.toFixed(5)),
          lng: Number(appState.poiCustomCoords.lng.toFixed(5))
        });
        dom.btnSubmitPoi.disabled = false;
        dom.btnSubmitPoi.textContent = 'Add to Himachal Map';

        if (!out || !out.ok || !out.poi) {
          return showPoiErr((out && out.error) || 'Could not add institute.');
        }

        appState.hpPois.push(out.poi);
        if (dom.poiCountAll) dom.poiCountAll.textContent = `(${appState.hpPois.length})`;
        closeSuggestPoiModal();
        renderHpPois();
        selectHpPoi(out.poi);
        showToast(`"${out.poi.name}" added to Himachal map!`, 'success');
      });
    }
  }

  function openOwnerEditModal(listing) {
    appState.editingListingId = listing.id;
    dom.editModalSubtitle.textContent = `${listing.title} · ${listing.area}`;
    dom.editRent.value = String(listing.rent);
    dom.editBeds.value = String(listing.vacantBeds);
    dom.editElectricity.value = listing.electricity;
    dom.editGateRule.value = listing.gateRule;
    dom.editFormError.classList.add('hidden');
    dom.ownerEditModal.classList.remove('hidden');
  }

  function closeOwnerEditModal() {
    appState.editingListingId = null;
    if (dom.ownerEditModal) dom.ownerEditModal.classList.add('hidden');
  }

  function openSuggestPoiModal() {
    const user = DataService.getAuthUser();
    if (!user || user.phone === 'guest' || !user.sessionToken) {
      showToast('Please Sign In with your Indian mobile to add a missing coaching or library.', 'info');
      openLoginModal();
      return;
    }
    dom.poiFormError.classList.add('hidden');
    dom.suggestPoiForm.reset();
    appState.poiCustomCoords = null;
    dom.poiPinStatus.textContent = 'Search town above or tap inside Himachal Pradesh on the map below to pin exact location:';
    dom.suggestPoiModal.classList.remove('hidden');
    initPoiPickerMap();
  }

  function closeSuggestPoiModal() {
    if (dom.suggestPoiModal) dom.suggestPoiModal.classList.add('hidden');
  }

  function initPoiPickerMap() {
    if (typeof L === 'undefined' || !dom.poiPickerMap) return;
    if (!appState.poiPickerMap) {
      const startLat = appState.referencePoint.type !== 'none' ? appState.referencePoint.lat : HIMACHAL_CENTER.lat;
      const startLng = appState.referencePoint.type !== 'none' ? appState.referencePoint.lng : HIMACHAL_CENTER.lng;
      const startZoom = appState.referencePoint.type !== 'none' ? 12 : HIMACHAL_CENTER.zoom;

      const picker = L.map(dom.poiPickerMap, {
        zoomControl: true,
        minZoom: 7,
        maxZoom: 21,
        worldCopyJump: false
      }).setView([startLat, startLng], startZoom);

      addStreetLayerSafely(picker, createHighDetailStreetLayer());

      if (appState.hpBorderGeoJson) {
        L.geoJSON(appState.hpBorderGeoJson, {
          style: { color: '#1B4332', weight: 2, opacity: 0.45, dashArray: '6 4', fillOpacity: 0.03 },
          interactive: false
        }).addTo(picker);
      }

      picker.on('click', (e) => {
        if (!isInsideHimachal(e.latlng.lat, e.latlng.lng)) {
          showToast('Please pin inside Himachal Pradesh.', 'error');
          return;
        }
        setPoiCustomPin(e.latlng.lat, e.latlng.lng);
      });
      appState.poiPickerMap = picker;
    }
    setTimeout(() => appState.poiPickerMap.invalidateSize(), 120);
  }

  function setPoiCustomPin(lat, lng) {
    appState.poiCustomCoords = { lat, lng };
    if (dom.poiPinStatus) {
      dom.poiPinStatus.innerHTML = `Pinned spot: <code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code>`;
    }
    if (appState.poiPickerMap && typeof L !== 'undefined') {
      if (appState.poiPickerMarker) {
        appState.poiPickerMarker.setLatLng([lat, lng]);
      } else {
        appState.poiPickerMarker = L.circleMarker([lat, lng], {
          radius: 8,
          fillColor: '#0284C7',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.95
        }).addTo(appState.poiPickerMap);
      }
      appState.poiPickerMap.setView([lat, lng], Math.max(appState.poiPickerMap.getZoom(), 16));
    }
  }

  /* =========================================================================
   * 9. BOOTSTRAP
   * ========================================================================= */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    cacheDom();
    initMap();
    loadHpGeoData();
    refreshPricingConfig();
    bindEvents();
    syncAuthScreen();
    registerServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
