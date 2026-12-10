/**
 * RoomSaathi — Paprola & Baijnath (Kangra, HP) PG & Room Rent Discovery MVP
 * Zero-build Vanilla JS architecture with a clean DataService boundary
 * designed to plug directly into Supabase (Auth/DB/RPC) + Razorpay later.
 */

(() => {
  'use strict';

  /* =========================================================================
   * 1. LANDMARKS & DEMO SAMPLE DATA (Paprola - Baijnath Corridor)
   * ========================================================================= */
  const LANDMARKS = [
    {
      id: 'rggpgac',
      name: 'RGGPGAC Ayurvedic College Gate, Paprola',
      shortName: 'RGGPGAC Ayurvedic Gate',
      area: 'Paprola',
      lat: 32.049,
      lng: 76.625
    },
    {
      id: 'paprola-bazaar',
      name: 'Paprola Main Bazaar',
      shortName: 'Paprola Main Bazaar',
      area: 'Paprola',
      lat: 32.052,
      lng: 76.629
    },
    {
      id: 'baijnath-stand',
      name: 'Baijnath Bus Stand / Temple Road',
      shortName: 'Baijnath Bus Stand',
      area: 'Baijnath',
      lat: 32.051,
      lng: 76.644
    },
    {
      id: 'sant-ram',
      name: 'Pandit Sant Ram Govt Degree College, Baijnath',
      shortName: 'Sant Ram Govt College',
      area: 'Baijnath',
      lat: 32.055,
      lng: 76.650
    }
  ];

  // Clean production slate: zero preloaded sample listings or users.
  const DEMO_LISTINGS = [];

  /* =========================================================================
   * 2. DATA SERVICE (localStorage Persistence — Supabase/Razorpay Ready)
   * ========================================================================= */
  const STORAGE_KEYS = {
    USER_LISTINGS: 'roomsaathi_user_listings_v1',
    PASS_STATE: 'roomsaathi_pass_state_v1',
    LAUNCH_MODE: 'roomsaathi_launch_mode_v1',
    AUTH_USER: 'roomsaathi_auth_user_v1'
  };

  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  const DataService = {
    serverAvailable: false,
    unlockedContacts: {},

    getCloudConfig() {
      const cfg = window.ROOMSAATHI_CONFIG || {};
      const url = (cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
      const key = (cfg.supabaseAnonKey || '').trim();
      const bucket = (cfg.storageBucket || 'room-photos').trim();
      const configured = Boolean(url && key && url.startsWith('https://'));
      return { configured, url, key, bucket, launchMode: cfg.launchMode || 'pass' };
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
        isDemo: false,
        isOffMaps: Boolean(row.is_off_maps),
        isFeatured: Boolean(row.is_featured),
        verifiedVacantToday: Boolean(row.verified_vacant_today),
        lastVerifiedText: row.last_verified_text || 'Verified Live',
        area: row.area,
        nearestLandmarkId: row.nearest_landmark_id,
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
        ownerName: row.owner_name || '',
        ownerPhone: row.owner_phone || '',
        photos: Array.isArray(row.photos) ? row.photos : [],
        note: row.note || ''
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
          const user = this.getAuthUser();
          const phone = user ? user.phone : 'guest';
          const [listRes, stateRes] = await Promise.all([
            fetch(`${cloud.url}/rest/v1/listings?select=*&order=created_at.desc`, {
              headers: this.supabaseHeaders()
            }),
            fetch(`${cloud.url}/rest/v1/rpc/get_student_state`, {
              method: 'POST',
              headers: this.supabaseHeaders(),
              body: JSON.stringify({ p_phone: phone })
            })
          ]);
          if (listRes.ok) {
            const rows = await listRes.json();
            const mapped = Array.isArray(rows) ? rows.map((r) => this.mapRowFromSupabase(r)) : [];
            localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(mapped));
          }
          if (stateRes.ok) {
            const st = await stateRes.json();
            this.unlockedContacts = st.contacts || {};
            localStorage.setItem(
              STORAGE_KEYS.PASS_STATE,
              JSON.stringify({
                freeUnlocksUsed: st.freeUnlocksUsed || 0,
                unlockedIds: Array.isArray(st.unlockedIds) ? st.unlockedIds : [],
                passActive: Boolean(st.passActive),
                passExpiresAt: st.passExpiresAt || null
              })
            );
          }
          return true;
        } catch {
          return false;
        }
      }

      if (!(await this.probeServer())) return false;
      try {
        const user = this.getAuthUser();
        const phone = user ? user.phone : 'guest';
        const res = await fetch(`/api/state?phone=${encodeURIComponent(phone)}`);
        if (!res.ok) return false;
        const data = await res.json();
        if (Array.isArray(data.userListings)) {
          localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(data.userListings));
        }
        if (data.launchMode) {
          localStorage.setItem(STORAGE_KEYS.LAUNCH_MODE, data.launchMode);
        }
        if (data.passState) {
          localStorage.setItem(STORAGE_KEYS.PASS_STATE, JSON.stringify(data.passState));
        }
        return true;
      } catch {
        return false;
      }
    },

    getUserListings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.USER_LISTINGS);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },

    getAllListings() {
      return [...this.getUserListings(), ...DEMO_LISTINGS];
    },

    async addListing(listing) {
      let saved = listing;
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
          p_nearest_landmark_id: listing.nearestLandmarkId,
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
          p_is_featured: listing.isFeatured,
          p_verified_vacant_today: listing.verifiedVacantToday,
          p_last_verified_text: listing.lastVerifiedText,
          p_note: listing.note
        };
        const res = await fetch(`${cloud.url}/rest/v1/rpc/create_listing_with_contact`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('Cloud listing save failed');
        saved = { ...listing, photos: uploadedUrls };
        this.unlockedContacts[listing.id] = {
          ownerName: listing.ownerName,
          ownerPhone: listing.ownerPhone
        };
      } else if (this.serverAvailable) {
        try {
          const res = await fetch('/api/listings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(listing)
          });
          if (res.ok) {
            saved = await res.json();
          }
        } catch {
          // Local fallback below
        }
      }
      const current = this.getUserListings();
      const updated = [saved, ...current];
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      return saved;
    },

    removeUserListing(id) {
      const current = this.getUserListings();
      const updated = current.filter((item) => item.id !== id);
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        fetch(`${cloud.url}/rest/v1/listings?id=eq.${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: this.supabaseHeaders()
        }).catch(() => {});
      } else if (this.serverAvailable) {
        fetch(`/api/listings?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      }
    },

    getUnlockedContact(item) {
      const cached = this.unlockedContacts[item.id];
      if (cached && cached.ownerPhone) return cached;
      return {
        ownerName: item.ownerName || 'Verified Owner',
        ownerPhone: item.ownerPhone || ''
      };
    },

    getPassState() {
      const defaults = {
        freeUnlocksUsed: 0,
        unlockedIds: [],
        passActive: false,
        passExpiresAt: null
      };
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.PASS_STATE);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        const state = { ...defaults, ...parsed };
        if (state.passActive && state.passExpiresAt && Date.now() > state.passExpiresAt) {
          state.passActive = false;
          state.passExpiresAt = null;
          this.savePassState(state);
        }
        return state;
      } catch {
        return defaults;
      }
    },

    savePassState(passState) {
      localStorage.setItem(STORAGE_KEYS.PASS_STATE, JSON.stringify(passState));
      if (this.serverAvailable) {
        const user = this.getAuthUser();
        const phone = user ? user.phone : 'guest';
        fetch('/api/pass', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, passState })
        }).catch(() => {});
      }
    },

    isListingUnlocked(listingId) {
      const pass = this.getPassState();
      return pass.passActive || pass.unlockedIds.includes(listingId);
    },

    /**
     * Mimics a Supabase RPC (`unlock_owner_contact(listing_id)`):
     * Grants 1 free unlock, then triggers the ₹49 7-day pass paywall.
     */
    async attemptUnlock(listingId) {
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        const user = this.getAuthUser();
        const phone = user ? user.phone : 'guest';
        const res = await fetch(`${cloud.url}/rest/v1/rpc/unlock_owner_contact`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_listing_id: listingId, p_phone: phone })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.passState) {
            localStorage.setItem(STORAGE_KEYS.PASS_STATE, JSON.stringify(data.passState));
          }
          if (data.granted && data.ownerPhone) {
            this.unlockedContacts[listingId] = {
              ownerName: data.ownerName,
              ownerPhone: data.ownerPhone
            };
          }
          return data;
        }
      }

      const pass = this.getPassState();
      if (pass.passActive || pass.unlockedIds.includes(listingId)) {
        return { granted: true, mode: 'already_unlocked', pass };
      }
      if (pass.freeUnlocksUsed < 1) {
        pass.freeUnlocksUsed += 1;
        pass.unlockedIds.push(listingId);
        this.savePassState(pass);
        return { granted: true, mode: 'free_unlock', pass };
      }
      return { granted: false, mode: 'requires_pass', pass };
    },

    async activateDemoPass() {
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        const user = this.getAuthUser();
        const phone = user ? user.phone : 'guest';
        const res = await fetch(`${cloud.url}/rest/v1/rpc/activate_student_pass`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone: phone, p_payment_id: `upi_${Date.now()}` })
        });
        if (res.ok) {
          const passState = await res.json();
          localStorage.setItem(STORAGE_KEYS.PASS_STATE, JSON.stringify(passState));
          await this.syncFromServer();
          return passState;
        }
      }

      const pass = this.getPassState();
      pass.passActive = true;
      pass.passExpiresAt = Date.now() + SEVEN_DAYS_MS;
      this.savePassState(pass);
      return pass;
    },

    getLaunchMode() {
      const cloud = this.getCloudConfig();
      if (cloud.launchMode === 'free') return 'free';
      const saved = localStorage.getItem(STORAGE_KEYS.LAUNCH_MODE);
      return saved === 'free' ? 'free' : 'pass';
    },

    setLaunchMode(mode) {
      const normalized = mode === 'free' ? 'free' : 'pass';
      localStorage.setItem(STORAGE_KEYS.LAUNCH_MODE, normalized);
      if (this.serverAvailable) {
        fetch('/api/launch-mode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: normalized })
        }).catch(() => {});
      }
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

    loginUser({ name, phone }) {
      const user = { name: name.trim(), phone: phone.trim(), verifiedAt: Date.now() };
      localStorage.setItem(STORAGE_KEYS.AUTH_USER, JSON.stringify(user));
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        fetch(`${cloud.url}/rest/v1/rpc/register_student_login`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_name: user.name, p_phone: user.phone })
        }).catch(() => {});
      }
      return user;
    },

    logoutUser() {
      localStorage.removeItem(STORAGE_KEYS.AUTH_USER);
    }
  };

  /* =========================================================================
   * 3. GEO HELPERS & AI HINGLISH SMART SEARCH PARSER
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
    // Avg walking speed in hilly towns ~4.5 km/h (~13.3 min/km)
    const mins = Math.max(1, Math.round(km * 13.3));
    return `${mins} min walk`;
  }

  function formatINR(amount) {
    return '₹' + Number(amount || 0).toLocaleString('en-IN');
  }

  /**
   * Client-side Hinglish + English natural query parser.
   * Extracts budget, gender, roomType, landmark/area, and amenities.
   */
  function parseHinglishQuery(raw) {
    const text = (raw || '').trim().toLowerCase();
    if (!text) return null;

    const intent = {
      raw: raw.trim(),
      maxBudget: null,
      gender: null,
      roomType: null,
      pgHint: false,
      landmarkId: null,
      area: null,
      amenities: []
    };

    // 1. Budget extraction ("5000 ke andar", "5k", "under 9000", "4500 tak")
    const kMatch = text.match(/(\d+(?:\.\d+)?)\s*k\b/);
    if (kMatch) {
      const val = Math.round(parseFloat(kMatch[1]) * 1000);
      if (val >= 1500 && val <= 25000) intent.maxBudget = val;
    }
    if (!intent.maxBudget) {
      const numMatches = text.match(/\b\d{4,5}\b/g);
      if (numMatches) {
        const candidate = parseInt(numMatches[0], 10);
        if (candidate >= 1500 && candidate <= 25000) {
          intent.maxBudget = candidate;
        }
      }
    }

    // 2. Gender extraction
    if (/\b(girls|girl|ladki|ladkiyon|female|women|ladies)\b/.test(text)) {
      intent.gender = 'Girls';
    } else if (/\b(boys|boy|ladko|ladka|male|men|gents)\b/.test(text)) {
      intent.gender = 'Boys';
    } else if (/\b(co-?ed|family|unisex|couple|any)\b/.test(text)) {
      intent.gender = 'Co-ed / Any';
    }

    // 3. Room Type extraction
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

    // 4. Landmark & Area extraction
    if (/\b(ayurvedic|ayurveda|rggpgac)\b/.test(text)) {
      intent.landmarkId = 'rggpgac';
      intent.area = 'Paprola';
    } else if (/\b(main\s*bazaar|paprola\s*bazaar|bazaar|bazar)\b/.test(text)) {
      intent.landmarkId = 'paprola-bazaar';
      intent.area = 'Paprola';
    } else if (/\b(temple\s*road|bus\s*stand|mandir)\b/.test(text)) {
      intent.landmarkId = 'baijnath-stand';
      intent.area = 'Baijnath';
    } else if (/\b(sant\s*ram|degree\s*college|govt\s*college)\b/.test(text)) {
      intent.landmarkId = 'sant-ram';
      intent.area = 'Baijnath';
    } else if (/\bpaprola\b/.test(text)) {
      intent.area = 'Paprola';
    } else if (/\bbaijnath\b/.test(text)) {
      intent.area = 'Baijnath';
    }

    // 5. Amenities extraction (Hinglish + English)
    if (/\b(geyser|garam\s*pani|hot\s*water|warm\s*water)\b/.test(text)) {
      intent.amenities.push('geyser');
    }
    if (/\b(mess|khana|food|tiffin|roti|meal|meals|breakfast|dinner)\b/.test(text)) {
      intent.amenities.push('mess');
    }
    if (/\b(wifi|wi-fi|internet|net|broadband)\b/.test(text)) {
      intent.amenities.push('wifi');
    }
    if (/\b(heater|sardi|winter)\b/.test(text)) {
      intent.amenities.push('heaterAllowed');
    }

    return intent;
  }

  /* =========================================================================
   * 4. APPLICATION STATE & DOM REFERENCES
   * ========================================================================= */
  const appState = {
    activeTab: 'discover',
    referencePoint: {
      type: 'hub',
      hubId: LANDMARKS[0].id,
      name: LANDMARKS[0].name,
      lat: LANDMARKS[0].lat,
      lng: LANDMARKS[0].lng
    },
    filters: {
      gender: 'all',
      roomType: 'all',
      maxRent: 12000,
      geyser: false,
      mess: false,
      wifi: false,
      availableOnly: false,
      verifiedOnly: false,
      offMapsOnly: false
    },
    smartQueryRaw: '',
    parsedIntent: null,
    showMap: true,
    highlightedId: null,
    pendingUnlockId: null,
    pendingOtp: null,
    pendingLoginDraft: null,
    ownerDraftPhotos: [],
    favorites: [],
    lightbox: { photos: [], title: '', index: 0 },
    mapInstance: null,
    markersLayer: null,
    streetLayer: null,
    satelliteLayer: null,
    activeMapLayer: 'street',
    mapHasFittedOnce: false,
    ownerPickerMap: null,
    ownerPickerMarker: null,
    ownerCustomCoords: null,
    tileErrorShown: false
  };

  const dom = {};

  function cacheDom() {
    // Login & App Shell
    dom.loginScreen = document.getElementById('login-screen');
    dom.appShell = document.getElementById('app-shell');
    dom.loginForm = document.getElementById('login-form');
    dom.loginName = document.getElementById('login-name');
    dom.loginPhone = document.getElementById('login-phone');
    dom.otpStep = document.getElementById('otp-step');
    dom.demoOtpHint = document.getElementById('demo-otp-hint');
    dom.loginOtp = document.getElementById('login-otp');
    dom.loginError = document.getElementById('login-error');
    dom.btnSendOtp = document.getElementById('btn-send-otp');
    dom.btnVerifyOtp = document.getElementById('btn-verify-otp');
    dom.btnChangePhone = document.getElementById('btn-change-phone');
    dom.btnResendOtp = document.getElementById('btn-resend-otp');
    dom.headerUserName = document.getElementById('header-user-name');
    dom.btnLogout = document.getElementById('btn-logout');

    dom.headerPassBtn = document.getElementById('header-pass-btn');
    dom.headerPassText = document.getElementById('header-pass-text');
    dom.navTabs = document.querySelectorAll('.nav-tab');
    dom.tabPanels = {
      discover: document.getElementById('tab-discover'),
      onboard: document.getElementById('tab-onboard')
    };

    // Arrival & Location
    dom.hubSelect = document.getElementById('hub-select');
    dom.btnLiveGps = document.getElementById('btn-live-gps');
    dom.gpsBtnLabel = document.getElementById('gps-btn-label');
    dom.locationStatus = document.getElementById('location-status');

    // Smart Search
    dom.smartSearchInput = document.getElementById('smart-search-input');
    dom.btnSmartSearch = document.getElementById('btn-smart-search');
    dom.btnClearSearch = document.getElementById('btn-clear-search');
    dom.quickQueryChips = document.querySelectorAll('.chip-query');
    dom.parsedIntentBar = document.getElementById('parsed-intent-bar');

    // Filters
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
    dom.btnResetFilters = document.getElementById('btn-reset-filters');
    dom.btnEmptyReset = document.getElementById('btn-empty-reset');

    // Map & Listings
    dom.btnToggleMap = document.getElementById('btn-toggle-map');
    dom.mapToggleLabel = document.getElementById('map-toggle-label');
    dom.mapSection = document.getElementById('map-section');
    dom.worldSearchInput = document.getElementById('world-search-input');
    dom.btnWorldSearch = document.getElementById('btn-world-search');
    dom.btnLayerStreet = document.getElementById('btn-layer-street');
    dom.btnLayerSatellite = document.getElementById('btn-layer-satellite');
    dom.btnRecenterMap = document.getElementById('btn-recenter-map');
    dom.mapBox = document.getElementById('map');
    dom.mapFallbackBanner = document.getElementById('map-fallback-banner');
    dom.resultsCount = document.getElementById('results-count');
    dom.resultsSubtitle = document.getElementById('results-subtitle');
    dom.listingsGrid = document.getElementById('listings-grid');
    dom.btnBannerList = document.getElementById('btn-banner-list');
    dom.footerNavBtns = document.querySelectorAll('[data-nav]');
    dom.footerQuickFilterBtns = document.querySelectorAll('[data-quick-filter]');
    dom.emptyState = document.getElementById('empty-state');

    // Dark Slate Owner Banner & Footer Links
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

    // Owner Form
    dom.ownerForm = document.getElementById('owner-form');
    dom.ownerLandmark = document.getElementById('owner-landmark');
    dom.ownerDistanceWrap = document.getElementById('owner-distance-wrap');
    dom.ownerCustomLocationBox = document.getElementById('owner-custom-location-box');
    dom.ownerCustomArea = document.getElementById('owner-custom-area');
    dom.btnOwnerGps = document.getElementById('btn-owner-gps');
    dom.ownerPinStatus = document.getElementById('owner-pin-status');
    dom.ownerPickerMap = document.getElementById('owner-picker-map');
    dom.ownerPhotosInput = document.getElementById('owner-photos');
    dom.ownerPhotoPreviews = document.getElementById('owner-photo-previews');
    dom.ownerFormError = document.getElementById('owner-form-error');

    // Lightbox
    dom.photoLightbox = document.getElementById('photo-lightbox');
    dom.lightboxImg = document.getElementById('lightbox-img');
    dom.lightboxCaption = document.getElementById('lightbox-caption');
    dom.btnCloseLightbox = document.getElementById('btn-close-lightbox');
    dom.btnLightboxPrev = document.getElementById('btn-lightbox-prev');
    dom.btnLightboxNext = document.getElementById('btn-lightbox-next');

    // Modal
    dom.passModal = document.getElementById('pass-modal');
    dom.passModalSubtitle = document.getElementById('pass-modal-subtitle');
    dom.btnCloseModal = document.getElementById('btn-close-modal');
    dom.btnCancelModal = document.getElementById('btn-cancel-modal');
    dom.btnPayPass = document.getElementById('btn-pay-pass');
    dom.toastContainer = document.getElementById('toast-container');
  }

  /* =========================================================================
   * 5. UI HELPERS (Toasts, Tabs, Pass Badge, Modal)
   * ========================================================================= */
  function showToast(message, variant = 'default') {
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'success' ? 'toast-success' : variant === 'error' ? 'toast-error' : ''}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3400);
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
    if (tabName === 'onboard' && appState.ownerPickerMap) {
      setTimeout(() => appState.ownerPickerMap.invalidateSize(), 120);
    }
  }

  function updatePassHeaderUI() {
    const launchMode = DataService.getLaunchMode();
    const pass = DataService.getPassState();

    if (launchMode === 'free') {
      dom.headerPassBtn.classList.add('pass-active');
      dom.headerPassText.textContent = 'Free Launch Mode';
      return;
    }

    if (pass.passActive) {
      const daysLeft = Math.max(1, Math.ceil((pass.passExpiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
      dom.headerPassBtn.classList.add('pass-active');
      dom.headerPassText.textContent = `Pass Active (${daysLeft}d)`;
    } else if (pass.freeUnlocksUsed < 1) {
      dom.headerPassBtn.classList.remove('pass-active');
      dom.headerPassText.textContent = '1 Free Unlock Left';
    } else {
      dom.headerPassBtn.classList.remove('pass-active');
      dom.headerPassText.textContent = 'Get ₹49 Pass';
    }
  }

  function openPassModal(customSubtitle) {
    if (customSubtitle) {
      dom.passModalSubtitle.innerHTML = customSubtitle;
    } else {
      const pass = DataService.getPassState();
      dom.passModalSubtitle.innerHTML =
        pass.freeUnlocksUsed >= 1
          ? 'You’ve used your <strong>1 Free Verified Contact Unlock</strong>. Get 7-day unlimited direct access to all PG &amp; room owners in Paprola &amp; Baijnath.'
          : 'Unlock unlimited verified PG &amp; room owner WhatsApp contacts across Paprola &amp; Baijnath for 7 full days.';
    }
    dom.passModal.classList.remove('hidden');
  }

  function closePassModal() {
    dom.passModal.classList.add('hidden');
    appState.pendingUnlockId = null;
  }

  /* =========================================================================
   * 6. FILTERING, SMART RANKING & RENDERING
   * ========================================================================= */
  function populateLandmarkSelects() {
    const optionsHtml = LANDMARKS.map(
      (hub) => `<option value="${hub.id}">${hub.name}</option>`
    ).join('');
    dom.hubSelect.innerHTML = optionsHtml;
    dom.ownerLandmark.innerHTML =
      optionsHtml + `<option value="custom">Other City / Drop Pin Anywhere on World Map</option>`;
    dom.hubSelect.value = appState.referencePoint.hubId;
  }

  function getComputedListings() {
    const all = DataService.getAllListings();
    const { lat: refLat, lng: refLng } = appState.referencePoint;
    const f = appState.filters;
    const intent = appState.parsedIntent;

    const enriched = all.map((item) => {
      const distKm = haversineKm(refLat, refLng, item.lat, item.lng);
      const walkLabel = formatWalkingMinutes(distKm);
      const matchReasons = [];
      let score = 0;

      // Smart search scoring
      if (intent) {
        if (intent.maxBudget !== null && item.rent <= intent.maxBudget) {
          score += 30;
          matchReasons.push(`✓ Within ${formatINR(intent.maxBudget)}`);
        }
        if (intent.gender && (item.gender === intent.gender || item.gender === 'Co-ed / Any')) {
          score += 25;
          matchReasons.push(`✓ ${item.gender}`);
        }
        if (intent.roomType && item.roomType === intent.roomType) {
          score += 25;
          matchReasons.push(`✓ ${item.roomType}`);
        } else if (intent.pgHint && (item.roomType === 'Shared PG' || item.roomType === 'Single Room')) {
          score += 12;
          matchReasons.push(`✓ PG Stay`);
        }
        if (intent.landmarkId && item.nearestLandmarkId === intent.landmarkId) {
          score += 22;
          const hub = LANDMARKS.find((h) => h.id === intent.landmarkId);
          matchReasons.push(`✓ Near ${hub ? hub.shortName : 'Landmark'}`);
        } else if (intent.area && item.area === intent.area) {
          score += 15;
          matchReasons.push(`✓ ${intent.area}`);
        }
        intent.amenities.forEach((am) => {
          if (item.amenities[am]) {
            score += 15;
            const labels = {
              geyser: 'Geyser',
              mess: 'Mess/Food',
              wifi: 'Wi-Fi',
              heaterAllowed: 'Heater OK'
            };
            matchReasons.push(`✓ ${labels[am]}`);
          }
        });
      }

      // Proximity bonus (closer = higher)
      score += Math.max(0, 15 - distKm * 4);
      if (item.vacantBeds > 0) score += 5;

      return { ...item, distKm, walkLabel, score, matchReasons };
    });

    // Apply hard UI filters + smart intent constraints
    const filtered = enriched.filter((item) => {
      if (f.gender !== 'all' && item.gender !== f.gender) return false;
      if (f.roomType !== 'all' && item.roomType !== f.roomType) return false;
      if (item.rent > f.maxRent) return false;
      if (f.geyser && !item.amenities.geyser) return false;
      if (f.mess && !item.amenities.mess) return false;
      if (f.wifi && !item.amenities.wifi) return false;
      if (f.availableOnly && item.vacantBeds <= 0) return false;
      if (f.verifiedOnly && !item.verifiedVacantToday) return false;
      if (f.offMapsOnly && !item.isOffMaps) return false;

      // Smart search constraints when active
      if (intent) {
        if (intent.maxBudget !== null && item.rent > intent.maxBudget) return false;
        if (intent.gender && item.gender !== intent.gender && item.gender !== 'Co-ed / Any') return false;
        if (intent.roomType && item.roomType !== intent.roomType) return false;
        if (intent.pgHint && item.roomType !== 'Shared PG' && item.roomType !== 'Single Room') return false;
        if (intent.area && item.area !== intent.area) return false;
        for (const am of intent.amenities) {
          if (!item.amenities[am]) return false;
        }
        // Fallback keyword match if parser didn't extract structured tokens
        const hasStructuredToken =
          intent.maxBudget !== null ||
          intent.gender !== null ||
          intent.roomType !== null ||
          intent.pgHint ||
          intent.area !== null ||
          intent.amenities.length > 0;

        if (!hasStructuredToken) {
          const hay = `${item.title} ${item.area} ${item.roomType} ${item.note} ${item.electricity} ${item.gateRule}`.toLowerCase();
          if (!hay.includes(intent.raw.toLowerCase())) return false;
        }
      }

      return true;
    });

    // Sort: if smart query active, sort by score desc then distance asc; otherwise featured + distance asc
    filtered.sort((a, b) => {
      if (intent && Math.abs(b.score - a.score) > 0.5) {
        return b.score - a.score;
      }
      if (!intent && Boolean(b.isFeatured) !== Boolean(a.isFeatured)) {
        return b.isFeatured ? 1 : -1;
      }
      return a.distKm - b.distKm;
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
    if (intent.gender) chips.push(`Gender: ${intent.gender}`);
    if (intent.roomType) chips.push(`Type: ${intent.roomType}`);
    else if (intent.pgHint) chips.push(`Type: PG Stay`);
    if (intent.landmarkId) {
      const hub = LANDMARKS.find((h) => h.id === intent.landmarkId);
      if (hub) chips.push(`Near: ${hub.shortName}`);
    } else if (intent.area) {
      chips.push(`Area: ${intent.area}`);
    }
    const amenityLabels = { geyser: 'Geyser', mess: 'Mess / Food', wifi: 'Wi-Fi', heaterAllowed: 'Heater Allowed' };
    intent.amenities.forEach((a) => chips.push(amenityLabels[a]));

    if (chips.length === 0) {
      chips.push(`Keyword: "${intent.raw}"`);
    }

    dom.parsedIntentBar.innerHTML = `
      <strong>Smart Match (${resultCount}):</strong>
      ${chips.map((c) => `<span class="intent-chip">${escapeHtml(c)}</span>`).join('')}
      <button type="button" class="btn-link" id="btn-inline-clear-query">Clear query</button>
    `;
    dom.parsedIntentBar.classList.remove('hidden');

    const inlineClear = document.getElementById('btn-inline-clear-query');
    if (inlineClear) {
      inlineClear.addEventListener('click', clearSmartSearch);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createDemoRoomVisual(item) {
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
    if (Array.isArray(item.photos) && item.photos.length > 0) {
      return item.photos;
    }
    return [createDemoRoomVisual(item)];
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
    dom.resultsCount.textContent = `${items.length} Stay${items.length === 1 ? '' : 's'} near campus`;
    dom.resultsSubtitle.textContent =
      appState.referencePoint.type === 'gps'
        ? 'Sorted from your Live GPS location · All hidden costs shown upfront'
        : `Sorted from ${appState.referencePoint.name} · Prices & rules checked upfront`;

    if (items.length === 0) {
      dom.listingsGrid.innerHTML = '';
      const totalCount = DataService.getAllListings().length;
      const titleEl = dom.emptyState.querySelector('h3');
      const descEl = dom.emptyState.querySelector('p');
      if (totalCount === 0) {
        if (titleEl) titleEl.textContent = 'No PGs or rooms listed yet';
        if (descEl) descEl.textContent = 'Starting fresh with zero preloaded listings. Be the first landlord or PG owner to add a room for free.';
        dom.btnEmptyReset.textContent = 'List Your Property (Free)';
        dom.btnEmptyReset.dataset.mode = 'onboard';
      } else {
        if (titleEl) titleEl.textContent = 'No matching rooms found';
        if (descEl) descEl.textContent = 'Try raising your budget slider, clearing a filter, or simplifying your search.';
        dom.btnEmptyReset.textContent = 'Show All Listings';
        dom.btnEmptyReset.dataset.mode = 'reset';
      }
      dom.emptyState.classList.remove('hidden');
      return;
    }

    dom.emptyState.classList.add('hidden');
    const pass = DataService.getPassState();
    const launchMode = DataService.getLaunchMode();

    dom.listingsGrid.innerHTML = items
      .map((item) => {
        const isUnlocked = launchMode === 'free' || pass.passActive || pass.unlockedIds.includes(item.id);
        const isFav = appState.favorites.includes(item.id);
        const photos = getListingPhotos(item);
        const hasRealPhotos = Array.isArray(item.photos) && item.photos.length > 0;
        const bedsBadge =
          item.vacantBeds > 0
            ? `<span class="pg-beds-badge beds-open">${item.vacantBeds} bed${item.vacantBeds > 1 ? 's' : ''} left</span>`
            : `<span class="pg-beds-badge beds-full">Waitlist</span>`;

        const verifiedBadgeHtml = item.verifiedVacantToday
          ? `<span class="photo-verified-pill"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zm-1.2 14-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4z"/></svg>Verified</span>`
          : '';

        const sourceTag = item.isFeatured
          ? `<span class="photo-tag photo-tag-featured">Featured</span>`
          : item.isDemo
          ? `<span class="photo-tag">Sample</span>`
          : `<span class="photo-tag">Owner Listed</span>`;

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

        const verifiedStampHtml = item.verifiedVacantToday
          ? `<div class="verified-stamp-row"><span>Verified Vacant Today</span><span>${escapeHtml(item.lastVerifiedText || 'Verified Today')}</span></div>`
          : `<div class="verified-stamp-row is-stale"><span>${escapeHtml(item.lastVerifiedText || 'Waitlist Only')}</span><span>Call to check</span></div>`;

        const landmarkObj = LANDMARKS.find((h) => h.id === item.nearestLandmarkId);
        const landmarkShort = landmarkObj ? landmarkObj.shortName : item.area;

        const matchChipsHtml = item.matchReasons.length
          ? `<div class="match-reasons">${item.matchReasons
              .map((r) => `<span class="match-tag">${escapeHtml(r.replace(/^✓\s*/, ''))}</span>`)
              .join('')}</div>`
          : '';

        const unlockButtonLabel =
          pass.freeUnlocksUsed < 1
            ? 'View Owner Contact (1 Free Left)'
            : 'Unlock Owner Contact (₹49 Pass)';

        const contactInfo = DataService.getUnlockedContact(item);
        const formattedPhone = contactInfo.ownerPhone
          ? `+91 ${contactInfo.ownerPhone.slice(0, 5)} ${contactInfo.ownerPhone.slice(5)}`
          : 'Unlocked';
        const waText = encodeURIComponent(
          `Namaste ${contactInfo.ownerName.split(' ')[0]}, I found "${item.title}" on RoomSaathi (${formatINR(item.rent)}/mo). Is a bed/room available?`
        );

        const contactSectionHtml = isUnlocked
          ? `
            <div class="contact-revealed-box">
              <div class="contact-owner-info">
                <strong>${escapeHtml(contactInfo.ownerName)}</strong>
                <span class="contact-phone-text">${escapeHtml(formattedPhone)}</span>
              </div>
              <div class="contact-actions">
                <a href="tel:+91${escapeHtml(contactInfo.ownerPhone)}" class="btn btn-secondary btn-sm">Call</a>
                <a href="https://wa.me/91${escapeHtml(contactInfo.ownerPhone)}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm">WhatsApp</a>
              </div>
            </div>`
          : `
            <button type="button" class="btn btn-primary btn-unlock-contact" data-id="${escapeHtml(item.id)}">
              ${unlockButtonLabel}
            </button>`;

        const deleteBtnHtml = !item.isDemo
          ? `<button type="button" class="btn-link btn-remove-listing" data-id="${escapeHtml(item.id)}" style="color:#dc2626;">Remove listing</button>`
          : `<span>${escapeHtml(item.area)} · Near ${escapeHtml(landmarkShort)}</span>`;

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
                  <p class="pg-location-sub">${escapeHtml(item.area)} · ${item.distKm.toFixed(2)} km (~${escapeHtml(item.walkLabel)})</p>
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
                  ${item.amenities.heaterAllowed ? 'Heater OK' : 'No Coil'}
                </span>
              </div>

              <div class="pg-price-row">
                <p class="pg-rent">${formatINR(item.rent)} <span class="pg-rent-unit">/month</span></p>
              </div>

              <div class="pg-card-footer">
                ${contactSectionHtml}
                <div class="card-extra-actions">
                  ${deleteBtnHtml}
                  <button type="button" class="btn-link btn-focus-map" data-id="${escapeHtml(item.id)}">Show on map</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* =========================================================================
   * 7. LEAFLET MAP WITH GRACEFUL OFFLINE FALLBACK
   * ========================================================================= */
  function initMap() {
    if (typeof L === 'undefined') {
      dom.mapBox.innerHTML = `
        <div class="map-offline-box">
          <strong>Offline Map Fallback</strong>
          <p>Leaflet map library could not load (offline or CDN blocked). All Haversine distances, walking times, and PG cards work normally below.</p>
        </div>
      `;
      dom.mapFallbackBanner.classList.remove('hidden');
      return;
    }

    const map = L.map(dom.mapBox, {
      zoomControl: true,
      minZoom: 2,
      worldCopyJump: true
    }).setView([32.0515, 76.637], 14);

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    });

    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: '&copy; Esri World Imagery'
      }
    );

    const onTileError = () => {
      if (!appState.tileErrorShown) {
        appState.tileErrorShown = true;
        dom.mapFallbackBanner.classList.remove('hidden');
      }
    };
    streetLayer.on('tileerror', onTileError);
    satelliteLayer.on('tileerror', onTileError);

    streetLayer.addTo(map);
    appState.mapInstance = map;
    appState.streetLayer = streetLayer;
    appState.satelliteLayer = satelliteLayer;
    appState.markersLayer = L.layerGroup().addTo(map);

    // Allow clicking anywhere on the world map to drop a distance reference pin
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      appState.referencePoint = {
        type: 'pin',
        hubId: null,
        name: `Map Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        lat,
        lng
      };
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Use Live GPS';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Custom map pin set (<code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code>) — distances updated.`;
      refreshView(false);
    });
  }

  function setMapLayer(mode) {
    if (!appState.mapInstance || !appState.streetLayer || !appState.satelliteLayer) return;
    appState.activeMapLayer = mode;
    if (mode === 'satellite') {
      if (appState.mapInstance.hasLayer(appState.streetLayer)) {
        appState.mapInstance.removeLayer(appState.streetLayer);
      }
      if (!appState.mapInstance.hasLayer(appState.satelliteLayer)) {
        appState.satelliteLayer.addTo(appState.mapInstance);
      }
    } else {
      if (appState.mapInstance.hasLayer(appState.satelliteLayer)) {
        appState.mapInstance.removeLayer(appState.satelliteLayer);
      }
      if (!appState.mapInstance.hasLayer(appState.streetLayer)) {
        appState.streetLayer.addTo(appState.mapInstance);
      }
    }
    dom.btnLayerStreet.classList.toggle('active', mode === 'street');
    dom.btnLayerSatellite.classList.toggle('active', mode === 'satellite');
  }

  async function searchWorldPlace(query) {
    const q = (query || '').trim();
    if (!q) {
      showToast('Enter any city, town, or landmark to search on the map.', 'error');
      return;
    }
    if (!appState.mapInstance) {
      showToast('Map is unavailable offline.', 'error');
      return;
    }

    dom.btnWorldSearch.disabled = true;
    dom.btnWorldSearch.textContent = 'Searching...';
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Geocoder error');
      const results = await res.json();
      if (!results || results.length === 0) {
        showToast(`Could not find "${q}" on the world map.`, 'error');
        return;
      }
      const place = results[0];
      const lat = parseFloat(place.lat);
      const lng = parseFloat(place.lon);
      const shortTitle = place.display_name.split(',').slice(0, 2).join(', ');

      appState.referencePoint = {
        type: 'search',
        hubId: null,
        name: shortTitle,
        lat,
        lng
      };
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Use Live GPS';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Map centered on <strong>${escapeHtml(shortTitle)}</strong> (<code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code>)`;
      appState.mapInstance.setView([lat, lng], 13, { animate: true });
      refreshView(false);
      showToast(`Moved map to ${shortTitle}`, 'success');
    } catch {
      showToast('Could not search world places right now (check internet connection).', 'error');
    } finally {
      dom.btnWorldSearch.disabled = false;
      dom.btnWorldSearch.textContent = 'Go to Place';
    }
  }

  function initOwnerPickerMap() {
    if (typeof L === 'undefined' || !dom.ownerPickerMap) return;
    if (!appState.ownerPickerMap) {
      const picker = L.map(dom.ownerPickerMap, {
        zoomControl: true,
        minZoom: 2,
        worldCopyJump: true
      }).setView([32.0515, 76.637], 11);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(picker);

      picker.on('click', (e) => {
        setOwnerCustomPin(e.latlng.lat, e.latlng.lng);
      });
      appState.ownerPickerMap = picker;
    }
    setTimeout(() => appState.ownerPickerMap.invalidateSize(), 100);
  }

  function setOwnerCustomPin(lat, lng) {
    appState.ownerCustomCoords = { lat, lng };
    if (dom.ownerPinStatus) {
      dom.ownerPinStatus.innerHTML = `Selected pin: <code>${lat.toFixed(4)}, ${lng.toFixed(4)}</code> (click anywhere to move)`;
    }
    if (appState.ownerPickerMap && typeof L !== 'undefined') {
      if (appState.ownerPickerMarker) {
        appState.ownerPickerMarker.setLatLng([lat, lng]);
      } else {
        appState.ownerPickerMarker = L.circleMarker([lat, lng], {
          radius: 9,
          fillColor: '#145347',
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.95
        }).addTo(appState.ownerPickerMap);
      }
      appState.ownerPickerMap.setView([lat, lng], Math.max(appState.ownerPickerMap.getZoom(), 12));
    }
  }

  function renderMapMarkers(items, shouldFitBounds = false) {
    if (!appState.mapInstance || !appState.markersLayer || typeof L === 'undefined') return;
    appState.markersLayer.clearLayers();

    const boundsPoints = [];

    // 1. Landmark Hub Pins
    LANDMARKS.forEach((hub) => {
      const marker = L.circleMarker([hub.lat, hub.lng], {
        radius: 8,
        fillColor: '#f59e0b',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95
      });
      marker.bindPopup(`<strong>${escapeHtml(hub.name)}</strong><br/><span>Reference Landmark</span>`);
      marker.addTo(appState.markersLayer);
      boundsPoints.push([hub.lat, hub.lng]);
    });

    // 2. Custom / GPS / World Search Pin (if active)
    if (appState.referencePoint.type !== 'hub') {
      const { lat, lng, name } = appState.referencePoint;
      const customPin = L.circleMarker([lat, lng], {
        radius: 9,
        fillColor: '#10b981',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 0.95
      });
      customPin.bindPopup(`<strong>${escapeHtml(name)}</strong><br/><span>Distance Reference Point</span>`);
      customPin.addTo(appState.markersLayer);
    }

    // 3. PG / Room Pins
    items.forEach((item) => {
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: 9,
        fillColor: item.vacantBeds > 0 ? '#4f46e5' : '#94a3b8',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.95
      });

      const popupHtml = `
        <div style="min-width:170px;font-family:sans-serif;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span>${formatINR(item.rent)}/mo · ${escapeHtml(item.gender)} · ${escapeHtml(item.roomType)}</span><br/>
          <span style="color:#4f46e5;font-weight:600;">${item.distKm.toFixed(2)} km (${escapeHtml(item.walkLabel)})</span><br/>
          <button type="button" onclick="window.__focusListingCard('${escapeHtml(item.id)}')" style="margin-top:6px;padding:4px 10px;border:none;border-radius:999px;background:#4f46e5;color:#fff;cursor:pointer;font-size:12px;font-weight:600;">
            View Card Details
          </button>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(appState.markersLayer);
      boundsPoints.push([item.lat, item.lng]);
    });

    if ((shouldFitBounds || !appState.mapHasFittedOnce) && boundsPoints.length > 0) {
      appState.mapHasFittedOnce = true;
      appState.mapInstance.fitBounds(boundsPoints, { padding: [26, 26], maxZoom: 15 });
    }
  }

  window.__focusListingCard = function (id) {
    appState.highlightedId = id;
    refreshView();
    const el = document.getElementById(`card-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  /* =========================================================================
   * 8. MAIN REFRESH PIPELINE
   * ========================================================================= */
  function refreshView(fitMapBounds = false) {
    const computed = getComputedListings();
    renderParsedIntentBanner(computed.length);
    renderListings(computed);
    renderMapMarkers(computed, fitMapBounds);
    updatePassHeaderUI();
  }

  /* =========================================================================
   * 9. EVENT HANDLERS (Filters, Smart Search, GPS, Unlock, Owner Form)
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

    // If smart query specifies a landmark, also align reference hub (unless GPS is active)
    if (appState.parsedIntent && appState.parsedIntent.landmarkId && appState.referencePoint.type === 'hub') {
      const hub = LANDMARKS.find((h) => h.id === appState.parsedIntent.landmarkId);
      if (hub) {
        appState.referencePoint = {
          type: 'hub',
          hubId: hub.id,
          name: hub.name,
          lat: hub.lat,
          lng: hub.lng
        };
        dom.hubSelect.value = hub.id;
        dom.locationStatus.innerHTML = `Showing walking distance from <strong>${escapeHtml(hub.name)}</strong>`;
      }
    }

    refreshView();
  }

  function resetAllFilters() {
    appState.filters = {
      gender: 'all',
      roomType: 'all',
      maxRent: 12000,
      geyser: false,
      mess: false,
      wifi: false,
      availableOnly: false,
      verifiedOnly: false,
      offMapsOnly: false
    };

    dom.genderFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === 'all');
    });
    dom.roomTypeFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === 'all');
    });
    dom.maxRentSlider.value = '12000';
    dom.maxRentDisplay.textContent = formatINR(12000);
    dom.toggleGeyser.checked = false;
    dom.toggleMess.checked = false;
    dom.toggleWifi.checked = false;
    dom.toggleAvailable.checked = false;
    dom.toggleVerified.checked = false;
    dom.toggleOffMaps.checked = false;

    clearSmartSearch();
  }

  function handleLiveGps() {
    if (!navigator.geolocation) {
      dom.locationStatus.textContent = 'Geolocation is not supported by this browser. Using selected landmark instead.';
      dom.locationStatus.classList.add('is-error');
      showToast('GPS unavailable — using landmark distance.', 'error');
      return;
    }

    dom.gpsBtnLabel.textContent = 'Locating...';
    dom.btnLiveGps.disabled = true;
    dom.locationStatus.classList.remove('is-error');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        appState.referencePoint = {
          type: 'gps',
          hubId: null,
          name: 'Your Live GPS Location',
          lat: latitude,
          lng: longitude
        };
        dom.btnLiveGps.disabled = false;
        dom.gpsBtnLabel.textContent = 'GPS Active';
        dom.btnLiveGps.classList.add('gps-active');
        dom.locationStatus.innerHTML = `Live GPS active (<code>${latitude.toFixed(4)}, ${longitude.toFixed(4)}</code>) — distances updated.`;
        showToast('Live GPS active! Listings sorted by proximity.', 'success');
        if (appState.mapInstance) {
          appState.mapInstance.setView([latitude, longitude], 14, { animate: true });
        }
        refreshView(false);
      },
      (err) => {
        dom.btnLiveGps.disabled = false;
        dom.gpsBtnLabel.textContent = 'Use Live GPS';
        dom.btnLiveGps.classList.remove('gps-active');
        const reason =
          err.code === 1
            ? 'GPS permission denied.'
            : err.code === 3
            ? 'GPS request timed out.'
            : 'Location signal unavailable.';
        dom.locationStatus.textContent = `${reason} Fallback active: measuring from ${appState.referencePoint.name}.`;
        dom.locationStatus.classList.add('is-error');
        showToast(`${reason} Using selected hub instead.`, 'error');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  }

  async function handleOwnerSubmit(e) {
    e.preventDefault();
    dom.ownerFormError.classList.add('hidden');

    const title = document.getElementById('owner-pg-name').value.trim();
    const landmarkId = dom.ownerLandmark.value;
    const isCustomLoc = landmarkId === 'custom';
    const customArea = dom.ownerCustomArea ? dom.ownerCustomArea.value.trim() : '';
    const distanceKm = parseFloat(document.getElementById('owner-distance').value);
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
    if (isCustomLoc && customArea.length < 2) return showErr('Please enter your City / Area name.');
    if (isCustomLoc && !appState.ownerCustomCoords) return showErr('Please click on the map (or tap Use My GPS) to drop your property pin.');
    if (!isCustomLoc && (Number.isNaN(distanceKm) || distanceKm <= 0)) return showErr('Please enter a valid distance in km (e.g., 0.3).');
    if (Number.isNaN(rent) || rent < 1000) return showErr('Please enter a realistic monthly rent (minimum ₹1,000).');
    if (Number.isNaN(deposit) || deposit < 0) return showErr('Please enter a valid security deposit (0 or higher).');
    if (Number.isNaN(vacantBeds) || vacantBeds < 0) return showErr('Please enter valid vacant beds count.');
    if (!electricity) return showErr('Please specify electricity terms (e.g., Sub-meter ₹7/unit).');
    if (!gateRule) return showErr('Please specify gate timing & heater rule.');
    if (ownerName.length < 2) return showErr('Please enter the owner or caretaker name.');
    if (!/^\d{10}$/.test(ownerPhone)) return showErr('Please enter a valid 10-digit WhatsApp mobile number.');

    let areaName;
    let finalLandmarkId;
    let finalLat;
    let finalLng;
    let refHub = null;

    if (isCustomLoc) {
      areaName = customArea;
      finalLandmarkId = 'custom';
      finalLat = Number(appState.ownerCustomCoords.lat.toFixed(5));
      finalLng = Number(appState.ownerCustomCoords.lng.toFixed(5));
    } else {
      const hub = LANDMARKS.find((h) => h.id === landmarkId) || LANDMARKS[0];
      refHub = hub;
      areaName = hub.area;
      finalLandmarkId = hub.id;
      const angle = ((title.length * 47) % 360) * (Math.PI / 180);
      const latOffset = (distanceKm * Math.cos(angle)) / 111;
      const lngOffset = (distanceKm * Math.sin(angle)) / (111 * Math.cos((hub.lat * Math.PI) / 180));
      finalLat = Number((hub.lat + latOffset).toFixed(5));
      finalLng = Number((hub.lng + lngOffset).toFixed(5));
    }

    const newListing = {
      id: `owner-${Date.now()}`,
      title,
      isDemo: false,
      isOffMaps: document.getElementById('owner-offmaps').checked,
      isFeatured: document.getElementById('owner-featured').checked,
      verifiedVacantToday: vacantBeds > 0,
      lastVerifiedText: vacantBeds > 0 ? 'Verified Just Now · Live' : 'Waitlist Only · Just Listed',
      area: areaName,
      nearestLandmarkId: finalLandmarkId,
      lat: finalLat,
      lng: finalLng,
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
      ownerPhone,
      photos: [...appState.ownerDraftPhotos],
      note: isCustomLoc ? `Owner self-listed in ${areaName}.` : `Owner self-listed near ${refHub.shortName}.`
    };

    try {
      await DataService.addListing(newListing);
    } catch {
      return showErr('Could not save listing — please remove 1–2 photos or older listings and try again.');
    }

    dom.ownerForm.reset();
    appState.ownerDraftPhotos = [];
    appState.ownerCustomCoords = null;
    renderOwnerPhotoPreviews();
    dom.ownerCustomLocationBox.classList.add('hidden');
    dom.ownerDistanceWrap.classList.remove('hidden');
    // Restore sensible defaults after reset
    document.getElementById('owner-distance').value = '0.3';
    document.getElementById('owner-beds').value = '2';
    document.getElementById('owner-electricity').value = 'Sub-meter ₹7/unit';
    document.getElementById('owner-gate-rule').value = '10:00 PM Gate · Room heater allowed';
    document.getElementById('owner-geyser').checked = true;
    document.getElementById('owner-wifi').checked = true;
    document.getElementById('owner-offmaps').checked = true;
    document.getElementById('owner-featured').checked = false;

    // Center discover map on the newly added listing
    appState.referencePoint = isCustomLoc
      ? { type: 'pin', hubId: null, name: areaName, lat: finalLat, lng: finalLng }
      : { type: 'hub', hubId: refHub.id, name: refHub.name, lat: refHub.lat, lng: refHub.lng };
    if (!isCustomLoc) dom.hubSelect.value = refHub.id;
    dom.btnLiveGps.classList.remove('gps-active');
    dom.gpsBtnLabel.textContent = 'Use Live GPS';
    dom.locationStatus.classList.remove('is-error');
    dom.locationStatus.innerHTML = isCustomLoc
      ? `Showing distance from <strong>${escapeHtml(areaName)}</strong>`
      : `Showing walking distance from <strong>${escapeHtml(refHub.name)}</strong>`;

    resetAllFilters();
    appState.highlightedId = newListing.id;
    switchTab('discover');
    refreshView(false);
    if (appState.mapInstance) {
      appState.mapInstance.setView([finalLat, finalLng], 14, { animate: true });
    }
    showToast(`"${newListing.title}" is now live on list & map!`, 'success');

    setTimeout(() => {
      const card = document.getElementById(`card-${newListing.id}`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  }

  function resetLoginToPhoneStep() {
    appState.pendingOtp = null;
    appState.pendingLoginDraft = null;
    dom.loginName.readOnly = false;
    dom.loginPhone.readOnly = false;
    dom.loginOtp.value = '';
    dom.otpStep.classList.add('hidden');
    dom.loginError.classList.add('hidden');
    dom.btnSendOtp.classList.remove('hidden');
    dom.btnVerifyOtp.classList.add('hidden');
    dom.btnChangePhone.classList.add('hidden');
  }

  function showLoginError(msg) {
    dom.loginError.textContent = msg;
    dom.loginError.classList.remove('hidden');
  }

  async function sendDemoOtp() {
    dom.loginError.classList.add('hidden');
    const name = dom.loginName.value.trim();
    const phone = dom.loginPhone.value.replace(/\D/g, '');

    if (name.length < 2) {
      return showLoginError('Please enter your name (at least 2 characters).');
    }
    if (!/^\d{10}$/.test(phone)) {
      return showLoginError('Please enter a valid 10-digit mobile number.');
    }

    let otp = String(Math.floor(1000 + Math.random() * 9000));
    if (await DataService.probeServer()) {
      try {
        const res = await fetch('/api/auth/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, phone })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.localOtp) otp = String(data.localOtp);
        }
      } catch {
        // Fallback to local OTP
      }
    }

    appState.pendingOtp = otp;
    appState.pendingLoginDraft = { name, phone };

    dom.loginName.readOnly = true;
    dom.loginPhone.value = phone;
    dom.loginPhone.readOnly = true;
    dom.demoOtpHint.innerHTML = `Verification OTP for <strong>+91 ${escapeHtml(phone)}</strong>: <strong>${otp}</strong>`;
    dom.otpStep.classList.remove('hidden');
    dom.btnSendOtp.classList.add('hidden');
    dom.btnVerifyOtp.classList.remove('hidden');
    dom.btnChangePhone.classList.remove('hidden');
    dom.loginOtp.value = '';
    dom.loginOtp.focus();
    showToast(`OTP sent: ${otp}`, 'success');
  }

  async function syncAuthScreen() {
    const user = DataService.getAuthUser();
    if (user) {
      dom.loginScreen.classList.add('hidden');
      dom.appShell.classList.remove('hidden');
      const firstName = user.name.split(/\s+/)[0];
      dom.headerUserName.textContent = `Hi, ${firstName}`;
      await DataService.syncFromServer();
      refreshView();
      if (appState.mapInstance && appState.showMap) {
        setTimeout(() => {
          appState.mapInstance.invalidateSize();
          renderMapMarkers(getComputedListings(), true);
        }, 120);
      }
    } else {
      dom.appShell.classList.add('hidden');
      dom.loginScreen.classList.remove('hidden');
      resetLoginToPhoneStep();
    }
  }

  function bindEvents() {
    // Login & OTP Flow
    dom.btnSendOtp.addEventListener('click', sendDemoOtp);
    dom.btnResendOtp.addEventListener('click', sendDemoOtp);
    dom.btnChangePhone.addEventListener('click', resetLoginToPhoneStep);

    dom.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!appState.pendingOtp) {
        sendDemoOtp();
        return;
      }
      dom.loginError.classList.add('hidden');
      const enteredOtp = dom.loginOtp.value.replace(/\D/g, '');

      let verified = enteredOtp === appState.pendingOtp;
      if (DataService.serverAvailable) {
        try {
          const res = await fetch('/api/auth/verify-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: appState.pendingLoginDraft.phone, otp: enteredOtp })
          });
          if (res.status === 401) verified = false;
          if (res.ok) verified = true;
        } catch {
          // Local check fallback
        }
      }

      if (!verified) {
        return showLoginError('Incorrect OTP. Please enter the 4-digit OTP shown above.');
      }
      const user = DataService.loginUser(appState.pendingLoginDraft);
      appState.pendingOtp = null;
      appState.pendingLoginDraft = null;
      await syncAuthScreen();
      showToast(`Welcome to RoomSaathi, ${user.name.split(/\s+/)[0]}!`, 'success');
    });

    dom.btnLogout.addEventListener('click', () => {
      DataService.logoutUser();
      syncAuthScreen();
      showToast('Logged out successfully.');
    });

    // Tab Switching
    dom.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Header Pass Pill
    dom.headerPassBtn.addEventListener('click', () => {
      if (DataService.getLaunchMode() === 'free') {
        showToast('All owner contacts are currently unlocked for free!', 'success');
        return;
      }
      const pass = DataService.getPassState();
      if (pass.passActive) {
        showToast('Your ₹49 Student Verified Pass is active! All contacts are unlocked.', 'success');
      } else {
        openPassModal();
      }
    });

    // Hub Selector
    dom.hubSelect.addEventListener('change', (e) => {
      const hub = LANDMARKS.find((h) => h.id === e.target.value);
      if (!hub) return;
      appState.referencePoint = {
        type: 'hub',
        hubId: hub.id,
        name: hub.name,
        lat: hub.lat,
        lng: hub.lng
      };
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Use Live GPS';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Showing walking distance from <strong>${escapeHtml(hub.name)}</strong>`;
      refreshView(true);
    });

    // Live GPS
    dom.btnLiveGps.addEventListener('click', handleLiveGps);

    // World Map Search, Street/Satellite Layer Switch & Reset View
    dom.btnWorldSearch.addEventListener('click', () => searchWorldPlace(dom.worldSearchInput.value));
    dom.worldSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchWorldPlace(dom.worldSearchInput.value);
      }
    });
    dom.btnLayerStreet.addEventListener('click', () => setMapLayer('street'));
    dom.btnLayerSatellite.addEventListener('click', () => setMapLayer('satellite'));
    dom.btnRecenterMap.addEventListener('click', () => {
      const hub = LANDMARKS[0];
      appState.referencePoint = { type: 'hub', hubId: hub.id, name: hub.name, lat: hub.lat, lng: hub.lng };
      dom.hubSelect.value = hub.id;
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Use Live GPS';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = `Walking distances from <strong>${escapeHtml(hub.name)}</strong>`;
      refreshView(true);
    });

    // Owner Custom Location Picker
    dom.ownerLandmark.addEventListener('change', (e) => {
      const isCustom = e.target.value === 'custom';
      dom.ownerCustomLocationBox.classList.toggle('hidden', !isCustom);
      dom.ownerDistanceWrap.classList.toggle('hidden', isCustom);
      if (isCustom) {
        initOwnerPickerMap();
      }
    });

    dom.btnOwnerGps.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showToast('GPS not supported in this browser.', 'error');
        return;
      }
      dom.btnOwnerGps.textContent = 'Locating...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          dom.btnOwnerGps.textContent = 'Use My GPS';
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

    // Smart Search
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
      if (!hasVal && appState.parsedIntent) {
        clearSmartSearch();
      }
    });
    dom.btnClearSearch.addEventListener('click', clearSmartSearch);
    dom.quickQueryChips.forEach((chip) => {
      chip.addEventListener('click', () => applySmartSearch(chip.dataset.query));
    });

    // Filters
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
      [dom.toggleOffMaps, 'offMapsOnly']
    ].forEach(([el, key]) => {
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

    // Map Toggle
    dom.btnToggleMap.addEventListener('click', () => {
      appState.showMap = !appState.showMap;
      dom.mapSection.classList.toggle('hidden', !appState.showMap);
      dom.mapToggleLabel.textContent = appState.showMap ? 'Hide Map' : 'Show Map';
      if (appState.showMap && appState.mapInstance) {
        setTimeout(() => appState.mapInstance.invalidateSize(), 100);
      }
    });

    // Listing Card Delegated Actions (Heart Save, Lightbox, Unlock Contact, Focus Map, Remove Listing)
    dom.listingsGrid.addEventListener('click', (e) => {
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
        return;
      }

      const photoWrap = e.target.closest('.pg-photo-wrap');
      if (photoWrap) {
        const listing = DataService.getAllListings().find((l) => l.id === photoWrap.dataset.id);
        if (listing) {
          openLightbox(getListingPhotos(listing), listing.title, 0);
        }
        return;
      }

      const unlockBtn = e.target.closest('.btn-unlock-contact');
      if (unlockBtn) {
        const id = unlockBtn.dataset.id;
        unlockBtn.disabled = true;
        Promise.resolve(DataService.attemptUnlock(id)).then((result) => {
          if (result.granted) {
            showToast(
              result.mode === 'free_unlock'
                ? '1st Verified Contact unlocked free!'
                : 'Contact unlocked!',
              'success'
            );
            refreshView();
          } else {
            unlockBtn.disabled = false;
            appState.pendingUnlockId = id;
            openPassModal();
          }
        });
        return;
      }

      const focusBtn = e.target.closest('.btn-focus-map');
      if (focusBtn) {
        const id = focusBtn.dataset.id;
        const listing = DataService.getAllListings().find((l) => l.id === id);
        if (!listing) return;
        if (!appState.showMap) {
          appState.showMap = true;
          dom.mapSection.classList.remove('hidden');
          dom.mapToggleLabel.textContent = 'Hide Map';
        }
        if (appState.mapInstance) {
          appState.mapInstance.invalidateSize();
          appState.mapInstance.setView([listing.lat, listing.lng], 16, { animate: true });
          dom.mapSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }

      const removeBtn = e.target.closest('.btn-remove-listing');
      if (removeBtn) {
        DataService.removeUserListing(removeBtn.dataset.id);
        showToast('Your listing was removed from local browser storage.');
        refreshView();
      }
    });

    // Pass Modal Actions
    dom.btnCloseModal.addEventListener('click', closePassModal);
    dom.btnCancelModal.addEventListener('click', closePassModal);
    dom.passModal.addEventListener('click', (e) => {
      if (e.target === dom.passModal) closePassModal();
    });

    dom.btnPayPass.addEventListener('click', async () => {
      await DataService.activateDemoPass();
      const targetId = appState.pendingUnlockId;
      closePassModal();
      if (targetId) appState.highlightedId = targetId;
      refreshView();
      showToast('₹49 Student Pass Activated! All owner contacts unlocked for 7 days.', 'success');
    });

    // Owner Photo Upload & Preview Removal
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
        showToast(`${compressed.length} photo${compressed.length > 1 ? 's' : ''} ready to publish.`, 'success');
      } catch {
        showToast('Could not process one of the selected images.', 'error');
      }
      dom.ownerPhotosInput.value = '';
    });

    dom.ownerPhotoPreviews.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('.btn-remove-photo');
      if (!rmBtn) return;
      const idx = parseInt(rmBtn.dataset.idx, 10);
      appState.ownerDraftPhotos.splice(idx, 1);
      renderOwnerPhotoPreviews();
    });

    // Lightbox Actions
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

    // Dark Slate Owner Banner & Footer Links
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

    // Owner Form
    dom.ownerForm.addEventListener('submit', handleOwnerSubmit);
  }

  /* =========================================================================
   * 10. PWA SERVICE WORKER & BOOTSTRAP
   * ========================================================================= */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fail if blocked or offline during first load
      });
    }
  }

  function init() {
    cacheDom();
    populateLandmarkSelects();
    initMap();
    bindEvents();
    syncAuthScreen();
    registerServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
