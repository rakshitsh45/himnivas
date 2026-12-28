/**
 * HimNivas — Find Your Space, Anywhere. Pan-India Rentals, PGs, Hostels, Flats & Homestays
 * 100% free for renters, families & professionals · Owner-supported Featured Subscriptions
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
    FAVORITES: 'himnivas_favorites_v1',
    PROPERTY_DRAFT: 'himnivas_property_draft_v1',
    PENDING_CATEGORY: 'himnivas_pending_listing_category_v1',
    PENDING_BOOKING_ID: 'himnivas_pending_booking_id_v1',
    VISITOR_ID: 'himnivas_visitor_id_v1'
  };

  const PHOTO_CATEGORIES = [
    'Bedrooms',
    'Bathrooms',
    'Kitchen',
    'Common Areas',
    'Building Exterior',
    'Balcony / Terrace'
  ];

  const AMENITIES_CATALOG = [
    { key: 'wifi', label: 'Wi-Fi', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>' },
    { key: 'geyser', label: 'Geyser', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v6"/><path d="M12 22a6 6 0 0 0 6-6c0-4-6-10-6-10S6 12 6 16a6 6 0 0 0 6 6z"/></svg>' },
    { key: 'heaterAllowed', label: 'Room Heater', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a4 4 0 0 0-4 4v8a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4z"/><path d="M12 18v4"/><path d="M8 22h8"/></svg>' },
    { key: 'electricity', label: 'Electricity', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>' },
    { key: 'waterSupply', label: 'Water Supply', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>' },
    { key: 'parking', label: 'Parking', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/></svg>' },
    { key: 'cctv', label: 'CCTV', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>' },
    { key: 'securityGuard', label: 'Security Guard', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' },
    { key: 'laundry', label: 'Laundry', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="2" width="18" height="20" rx="2"/><circle cx="12" cy="13" r="4"/><path d="M7 6h2"/></svg>' },
    { key: 'housekeeping', label: 'Housekeeping', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M12 3v12"/><path d="M8 15h8l2 6H6l2-6z"/></svg>' },
    { key: 'lift', label: 'Lift', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="m9 10 3-3 3 3"/><path d="m9 14 3 3 3-3"/></svg>' },
    { key: 'powerBackup', label: 'Power Backup', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="16" height="10" rx="2"/><line x1="22" y1="11" x2="22" y2="13"/><path d="M10 10l-2 2h3l-1 2"/></svg>' },
    { key: 'kitchen', label: 'Kitchen', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>' },
    { key: 'refrigerator', label: 'Refrigerator', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="5" y1="10" x2="19" y2="10"/><line x1="9" y1="6" x2="9" y2="7"/><line x1="9" y1="14" x2="9" y2="16"/></svg>' },
    { key: 'furniture', label: 'Furniture', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/></svg>' },
    { key: 'mess', label: 'Food / Mess', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>' },
    { key: 'garden', label: 'Garden', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-9"/><path d="M12 13a5 5 0 0 0 5-5c0-2.8-2.2-5-5-5s-5 2.2-5 5a5 5 0 0 0 5 5z"/><path d="M5 22h14"/></svg>' },
    { key: 'balcony', label: 'Balcony', icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="10" rx="1"/><path d="M2 14h20v6H2z"/><path d="M6 14v6"/><path d="M12 14v6"/><path d="M18 14v6"/></svg>' }
  ];

  const PROPERTY_CATEGORIES = {
    individual_room: {
      label: 'Individual Room',
      badge: 'Individual Room',
      titleLabel: 'Room / Property Title *',
      titlePlaceholder: 'e.g. Sunlit Single Room near HPU Summer Hill',
      descPlaceholder: 'Example: Peaceful furnished private room 5 mins walk from Summer Hill Chowk. Attached bathroom, 24x7 hot water geyser, high-speed Wi-Fi & shared kitchen access.',
      priceLabel: 'Monthly Rent (₹) *',
      priceUnit: 'month',
      totalUnitsLabel: 'Total Rooms *',
      availUnitsLabel: 'Available Rooms *',
      defaultGateRule: '10:00 PM Gate · Room heater allowed',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply', 'furniture', 'kitchen', 'balcony', 'parking', 'cctv']
    },
    pg: {
      label: 'PG Accommodation',
      badge: 'PG Accommodation',
      titleLabel: 'PG Name *',
      titlePlaceholder: 'e.g. Dhauladhar Boys PG / Pineview Girls PG',
      descPlaceholder: 'Example: Clean PG & shared accommodation near main road & offices. Offers single & double sharing beds, home-cooked Himachali meals, 24x7 geyser, high-speed Wi-Fi & workspace.',
      priceLabel: 'Monthly Rent per Bed (₹) *',
      priceUnit: 'month',
      totalUnitsLabel: 'Total Capacity (Beds) *',
      availUnitsLabel: 'Available Beds *',
      defaultGateRule: '9:30 PM Gate · Room heater allowed',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'mess', 'electricity', 'waterSupply', 'cctv', 'laundry', 'housekeeping', 'powerBackup', 'furniture', 'securityGuard']
    },
    hostel: {
      label: 'Hostel',
      badge: 'Hostel',
      titleLabel: 'Hostel Name *',
      titlePlaceholder: 'e.g. Shivalik Residency Hostel / Alpine Backpacker Hostel',
      descPlaceholder: 'Example: Spacious hostel for working professionals, travelers & students near Sanjauli. Features 6-bed dorms & private rooms, CCTV security, laundry, high-speed Wi-Fi and daily/monthly stay plans.',
      priceLabel: 'Monthly Rent / Base Rate (₹) *',
      priceUnit: 'month',
      totalUnitsLabel: 'Total Beds *',
      availUnitsLabel: 'Available Beds *',
      defaultGateRule: '10:00 PM Gate · ID proof required',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'mess', 'electricity', 'waterSupply', 'cctv', 'securityGuard', 'laundry', 'housekeeping', 'powerBackup', 'furniture']
    },
    flat: {
      label: 'Flat / Apartment',
      badge: 'Flat / Apartment',
      titleLabel: 'Flat / Apartment Title *',
      titlePlaceholder: 'e.g. 2BHK Furnished Flat with Valley View, Solan',
      descPlaceholder: 'Example: Spacious 2BHK semi-furnished apartment on 2nd floor with modular kitchen, 2 sunlit balconies, covered parking, lift access and 24x7 water supply.',
      priceLabel: 'Monthly Rent (₹) *',
      priceUnit: 'month',
      totalUnitsLabel: 'Total Flats / Units *',
      availUnitsLabel: 'Available Units *',
      defaultGateRule: 'No gate restriction · Family / Student friendly',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply', 'parking', 'lift', 'powerBackup', 'kitchen', 'refrigerator', 'furniture', 'balcony', 'cctv', 'securityGuard']
    },
    independent_house: {
      label: 'Independent House',
      badge: 'Independent House',
      titleLabel: 'House / Property Title *',
      titlePlaceholder: 'e.g. 3BHK Independent Villa with Garden, Palampur',
      descPlaceholder: 'Example: Peaceful standalone 3BHK house surrounded by pine trees with private garden, sunny terrace, modular kitchen, car parking and 24x7 water.',
      priceLabel: 'Monthly Rent (₹) *',
      priceUnit: 'month',
      totalUnitsLabel: 'Total Units / Floors *',
      availUnitsLabel: 'Available Units *',
      defaultGateRule: 'Independent entry · Pets/Heater terms apply',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply', 'parking', 'garden', 'balcony', 'kitchen', 'refrigerator', 'furniture', 'powerBackup', 'cctv']
    },
    homestay: {
      label: 'Homestay / Guest House',
      badge: 'Homestay / Guest House',
      titleLabel: 'Property Name *',
      titlePlaceholder: 'e.g. Deodar Mist Homestay / Old Manali Guest House',
      descPlaceholder: 'Example: Warm family-run Himachali homestay with panoramic Dhauladhar views, cozy wooden rooms, home-cooked pahadi breakfast, high-speed Wi-Fi and parking.',
      priceLabel: 'Per Night Pricing (₹) *',
      priceUnit: 'night',
      totalUnitsLabel: 'Number of Rooms *',
      availUnitsLabel: 'Currently Available Rooms *',
      defaultGateRule: 'Check-in 12:00 PM · Check-out 11:00 AM',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply', 'parking', 'housekeeping', 'kitchen', 'mess', 'garden', 'balcony', 'powerBackup']
    },
    hotel: {
      label: 'Hotel',
      badge: 'Hotel',
      titleLabel: 'Hotel Name *',
      titlePlaceholder: 'e.g. Hotel Pine Crest, Mall Road Shimla',
      descPlaceholder: 'Example: Comfortable hotel 5 mins from the bus stand with clean deluxe and family rooms, in-house restaurant, 24x7 front desk, hot water, Wi-Fi and parking.',
      priceLabel: 'Per Night Pricing (₹) *',
      priceUnit: 'night',
      totalUnitsLabel: 'Number of Rooms *',
      availUnitsLabel: 'Currently Available Rooms *',
      defaultGateRule: 'Check-in 12:00 PM · Check-out 11:00 AM',
      recommendedAmenities: ['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply', 'parking', 'housekeeping', 'laundry', 'lift', 'mess', 'powerBackup', 'cctv', 'securityGuard', 'balcony']
    }
  };

  // The database knows six categories and turns any other into 'pg', so a hotel is
  // stored as a nightly stay (homestay) with the room type 'Hotel' and read back from that.
  const toStoredCategory = (category) => (category === 'hotel' ? 'homestay' : category || 'pg');
  const fromStoredCategory = (category, roomType) => (roomType === 'Hotel' ? 'hotel' : category || 'pg');

  const INDIA_CENTER = { lat: 22.5937, lng: 78.9629, zoom: 5 };
  const INDIA_BOUNDS = { minLat: 6.5, maxLat: 37.5, minLng: 68.0, maxLng: 97.5 };
  const INDIA_VIEW = [[6.6, 68.1], [37.1, 97.4]];

  const CITY_ALIASES = {
    bangalore: 'bengaluru',
    bengaluru: 'bangalore',
    blr: 'bengaluru',
    gurgaon: 'gurugram',
    gurugram: 'gurgaon',
    bombay: 'mumbai',
    mumbai: 'bombay',
    madras: 'chennai',
    chennai: 'madras',
    calcutta: 'kolkata',
    kolkata: 'calcutta',
    trivandrum: 'thiruvananthapuram',
    thiruvananthapuram: 'trivandrum',
    baroda: 'vadodara',
    vadodara: 'baroda',
    banaras: 'varanasi',
    varanasi: 'banaras',
    mysore: 'mysuru',
    mysuru: 'mysore',
    cochin: 'kochi',
    kochi: 'cochin',
    mangalore: 'mangaluru',
    mangaluru: 'mangalore',
    allahabad: 'prayagraj',
    prayagraj: 'allahabad',
    vizag: 'visakhapatnam',
    visakhapatnam: 'vizag',
    pondicherry: 'puducherry',
    puducherry: 'pondicherry'
  };

  // Fallback Himachal Pradesh town & campus coordinates (merged dynamically with india-locations.json)
  const HP_HUBS = [
    { keys: ['shimla', 'summer hill', 'hpu', 'sanjauli', 'chotta shimla'], name: 'Shimla, Himachal Pradesh', city: 'Shimla', district: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
    { keys: ['hamirpur', 'nit hamirpur', 'anu'], name: 'Hamirpur, Himachal Pradesh', city: 'Hamirpur', district: 'Hamirpur', state: 'Himachal Pradesh', lat: 31.6862, lng: 76.5213 },
    { keys: ['solan', 'shoolini', 'nauni'], name: 'Solan, Himachal Pradesh', city: 'Solan', district: 'Solan', state: 'Himachal Pradesh', lat: 30.9084, lng: 77.0999 },
    { keys: ['waknaghat', 'juit'], name: 'Waknaghat, Solan, Himachal Pradesh', city: 'Waknaghat', district: 'Solan', state: 'Himachal Pradesh', lat: 31.0167, lng: 77.0706 },
    { keys: ['baddi', 'barotiwala', 'nalagarh'], name: 'Baddi, Solan, Himachal Pradesh', city: 'Baddi', district: 'Solan', state: 'Himachal Pradesh', lat: 30.9578, lng: 76.7914 },
    { keys: ['dharamshala', 'mcleodganj', 'dari', 'sidhpur'], name: 'Dharamshala, Kangra, Himachal Pradesh', city: 'Dharamshala', district: 'Kangra', state: 'Himachal Pradesh', lat: 32.2190, lng: 76.3234 },
    { keys: ['kangra', 'tanda', 'rpgmc', 'nagrota'], name: 'Kangra, Himachal Pradesh', city: 'Kangra', district: 'Kangra', state: 'Himachal Pradesh', lat: 32.0998, lng: 76.2691 },
    { keys: ['palampur', 'cskhpkv', 'holta', 'maranda'], name: 'Palampur, Kangra, Himachal Pradesh', city: 'Palampur', district: 'Kangra', state: 'Himachal Pradesh', lat: 32.1109, lng: 76.5363 },
    { keys: ['paprola', 'rggpgac', 'ayurvedic'], name: 'Paprola, Kangra, Himachal Pradesh', city: 'Paprola', district: 'Kangra', state: 'Himachal Pradesh', lat: 32.0505, lng: 76.6270 },
    { keys: ['baijnath', 'sant ram'], name: 'Baijnath, Kangra, Himachal Pradesh', city: 'Baijnath', district: 'Kangra', state: 'Himachal Pradesh', lat: 32.0525, lng: 76.6455 },
    { keys: ['mandi', 'iit mandi', 'kamand', 'vallabh'], name: 'Mandi, Himachal Pradesh', city: 'Mandi', district: 'Mandi', state: 'Himachal Pradesh', lat: 31.7088, lng: 76.9320 },
    { keys: ['sundernagar', 'ner chowk', 'nerchowk'], name: 'Sundernagar, Mandi, Himachal Pradesh', city: 'Sundernagar', district: 'Mandi', state: 'Himachal Pradesh', lat: 31.5318, lng: 76.8906 },
    { keys: ['una', 'iiit una', 'haroli'], name: 'Una, Himachal Pradesh', city: 'Una', district: 'Una', state: 'Himachal Pradesh', lat: 31.4685, lng: 76.2708 },
    { keys: ['bilaspur', 'aiims bilaspur', 'kothipura'], name: 'Bilaspur, Himachal Pradesh', city: 'Bilaspur', district: 'Bilaspur', state: 'Himachal Pradesh', lat: 31.3414, lng: 76.7623 },
    { keys: ['chamba', 'dalhousie'], name: 'Chamba, Himachal Pradesh', city: 'Chamba', district: 'Chamba', state: 'Himachal Pradesh', lat: 32.5534, lng: 76.1258 },
    { keys: ['nahan', 'sirmaur', 'paonta'], name: 'Nahan, Sirmaur, Himachal Pradesh', city: 'Nahan', district: 'Sirmaur', state: 'Himachal Pradesh', lat: 30.5596, lng: 77.2950 },
    { keys: ['kullu', 'bhuntar'], name: 'Kullu, Himachal Pradesh', city: 'Kullu', district: 'Kullu', state: 'Himachal Pradesh', lat: 31.9579, lng: 77.1095 },
    { keys: ['manali'], name: 'Manali, Kullu, Himachal Pradesh', city: 'Manali', district: 'Kullu', state: 'Himachal Pradesh', lat: 32.2432, lng: 77.1892 }
  ];

  function isInsideIndia(lat, lng) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= INDIA_BOUNDS.minLat &&
      lat <= INDIA_BOUNDS.maxLat &&
      lng >= INDIA_BOUNDS.minLng &&
      lng <= INDIA_BOUNDS.maxLng
    );
  }

  const DataService = {
    serverAvailable: false,
    lastListingsLoadFailed: false,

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
        propertyCode: row.property_code || String(row.id || '').toUpperCase(),
        ownerId: row.owner_id || null,
        propertyCategory: fromStoredCategory(row.property_category, row.room_type),
        title: row.title,
        description: row.description || row.note || '',
        country: row.country || 'India',
        state: row.state || '',
        district: row.district || '',
        city: row.city || '',
        locality: row.locality || '',
        nearbyLandmark: row.nearby_landmark || '',
        nearbyCollege: row.nearby_college || '',
        isOffMaps: Boolean(row.is_off_maps),
        isFeatured: Boolean(row.is_featured),
        isVerified: Boolean(row.is_verified),
        status: row.status || 'approved',
        rejectionReason: row.rejection_reason || '',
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
        priceUnit: row.price_unit || 'month',
        deposit: Number(row.deposit),
        totalUnits: Number(row.total_units || Math.max(1, Number(row.vacant_beds || 1))),
        vacantBeds: Number(row.vacant_beds),
        availableFrom: row.available_from || '',
        availabilityStatus: row.availability_status || (Number(row.vacant_beds) > 0 ? 'available' : 'full'),
        minStay: row.min_stay || '1 Month',
        electricity: row.electricity,
        gateRule: row.gate_rule,
        amenities: row.amenities || { geyser: true, mess: false, wifi: true, heaterAllowed: true },
        categoryDetails: row.category_details || {},
        ownerName: row.owner_name || 'Property Owner',
        ownerPhone: row.owner_phone || '',
        whatsappNumber: row.whatsapp_number || row.owner_phone || '',
        ownerType: row.owner_type || 'Individual',
        photos: Array.isArray(row.photos) ? row.photos : [],
        photoMeta: Array.isArray(row.photo_meta) ? row.photo_meta : [],
        note: row.note || '',
        contactClicks: Number(row.contact_clicks || 0),
        createdAt: row.created_at || null
      };
    },

    async uploadPhotoToSupabase(dataUrl, listingId, index) {
      if (!String(dataUrl).startsWith('data:image/')) return dataUrl;
      const { url, key } = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!user || user.phone === 'guest' || !user.sessionToken) {
        throw new Error('Verified mobile login session required to upload photos.');
      }
      const res = await fetch(`${url}/functions/v1/upload-photo`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          phone: user.phone,
          sessionToken: user.sessionToken,
          listingId: `${listingId}-${index}`,
          dataUrl
        })
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok || !out.url) {
        throw new Error(out.error || 'Photo upload failed');
      }
      return out.url;
    },

    async uploadListingPhotos(photoItems, listingId, onProgress) {
      const items = Array.isArray(photoItems) ? photoItems : [];
      const urls = [];
      const meta = [];
      for (let i = 0; i < items.length; i++) {
        const entry = typeof items[i] === 'string' ? { url: items[i], category: 'Bedrooms' } : items[i];
        const uploadedUrl = await this.uploadPhotoToSupabase(entry.url, listingId, i);
        urls.push(uploadedUrl);
        meta.push({ url: uploadedUrl, category: entry.category || 'Bedrooms' });
        if (typeof onProgress === 'function') onProgress(i + 1, items.length);
      }
      return { urls, meta };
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

    // Listing ids the signed-in user manages. The owner's login number is private,
    // so ownership comes from the session-checked dashboard, not public listing data.
    ownedListings: { phone: '', ids: new Set() },

    async refreshOwnedListings() {
      const user = this.getAuthUser();
      if (!user || user.phone === 'guest' || !user.sessionToken) {
        this.ownedListings = { phone: '', ids: new Set() };
        return;
      }
      const out = await this.fetchOwnerDashboard();
      if (out && Array.isArray(out.listings)) {
        this.ownedListings = { phone: user.phone, ids: new Set(out.listings.map((l) => l.id)) };
      }
    },

    isOwnedByViewer(item) {
      const user = this.getAuthUser();
      if (!user || user.phone === 'guest' || !user.sessionToken) return false;
      return (
        (this.ownedListings.phone === user.phone && this.ownedListings.ids.has(item.id)) ||
        item.createdByPhone === user.phone ||
        (item.ownerPhone || '').replace(/\D/g, '') === user.phone
      );
    },

    async syncFromServer() {
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        const ownedReady = this.refreshOwnedListings();
        try {
          const publicCols = [
            'id', 'property_code', 'owner_id', 'property_category', 'title', 'description',
            'country', 'state', 'district', 'city', 'locality', 'area', 'nearby_landmark', 'nearby_college',
            'lat', 'lng', 'gender', 'room_type', 'rent', 'price_unit', 'deposit',
            'total_units', 'vacant_beds', 'available_from', 'availability_status', 'min_stay',
            'electricity', 'gate_rule', 'amenities', 'category_details', 'photos', 'photo_meta',
            'is_off_maps', 'is_featured', 'is_verified', 'verified_vacant_today',
            'last_verified_text', 'note', 'owner_name', 'owner_phone', 'whatsapp_number',
            'owner_type', 'contact_clicks', 'status', 'created_at'
          ].join(',');
          const listRes = await fetch(`${cloud.url}/rest/v1/listings?select=${publicCols}&order=created_at.desc`, {
            headers: this.supabaseHeaders()
          });
          this.lastListingsLoadFailed = !listRes.ok;
          if (listRes.ok) {
            const rows = await listRes.json();
            const mapped = Array.isArray(rows) ? rows.map((r) => this.mapRowFromSupabase(r)) : [];
            localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(mapped));
          }
          await ownedReady;
          return listRes.ok;
        } catch {
          this.lastListingsLoadFailed = true;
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
        const [legacyRes, saasRes] = await Promise.all([
          fetch(`${cloud.url}/rest/v1/rpc/get_listing_pricing_config`, {
            method: 'POST',
            headers: this.supabaseHeaders(),
            body: JSON.stringify({ p_phone, p_session_token })
          }).catch(() => null),
          fetch(`${cloud.url}/rest/v1/rpc/get_public_pricing_catalog`, {
            method: 'POST',
            headers: this.supabaseHeaders(),
            body: JSON.stringify({ p_phone, p_session_token })
          }).catch(() => null)
        ]);
        const legacy = legacyRes && legacyRes.ok ? await legacyRes.json().catch(() => ({})) : {};
        const saas = saasRes && saasRes.ok ? await saasRes.json().catch(() => ({})) : {};
        const monthlyPlan = (Array.isArray(saas.plans) ? saas.plans : []).find((pl) => pl.planCode === 'monthly');
        return {
          ...legacy,
          monthlyPriceInr: monthlyPlan ? Number(monthlyPlan.sellingPriceInr) : legacy.monthlyPriceInr,
          paymentGateway: saas.paymentGateway || 'cashfree',
          cashfreeMode: saas.cashfreeMode || 'sandbox',
          razorpayKeyId: saas.razorpayKeyId || legacy.razorpayKeyId || '',
          sessionValid: saas.sessionValid ?? legacy.sessionValid ?? false,
          isFounderBypass: saas.isFounder ?? legacy.isFounderBypass ?? false,
          plans: Array.isArray(saas.plans) ? saas.plans : [],
          campaign: saas.campaign || null,
          ownerSlotUsage: saas.ownerSlotUsage || null,
          freePlanEnabled: saas.freePlanEnabled ?? true,
          freePlanPropertyLimit: saas.freePlanPropertyLimit ?? 1
        };
      } catch {
        return null;
      }
    },

    async validateCoupon(code, phone = '', planCode = 'monthly') {
      const cloud = this.getCloudConfig();
      if (!cloud.configured) return { valid: false, error: 'Cloud backend unavailable.' };
      const user = this.getAuthUser();
      try {
        const res = await fetch(`${cloud.url}/functions/v1/validate-coupon`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            code,
            planCode,
            phone: phone || (user && user.phone !== 'guest' ? user.phone : ''),
            sessionToken: user?.sessionToken || ''
          })
        });
        const out = await res.json().catch(() => ({}));
        return out;
      } catch {
        return { valid: false, error: 'Network error validating coupon.' };
      }
    },

    async submitPropertyOnPlan(listingId, planCode = 'free') {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Verified mobile login required.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_submit_property_on_plan`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_phone: user.phone,
            p_session_token: user.sessionToken,
            p_listing_id: listingId,
            p_plan_code: planCode
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Could not submit property.' };
        return out;
      } catch {
        return { ok: false, error: 'Network error submitting property.' };
      }
    },

    async fetchPerformanceOverview() {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) return null;
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_get_performance_overview`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone: user.phone, p_session_token: user.sessionToken })
        });
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    },

    async fetchOwnerSubscriptionSummary() {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return null;
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_get_subscription_summary`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone: user.phone, p_session_token: user.sessionToken })
        });
        if (!res.ok) return null;
        return await res.json().catch(() => null);
      } catch {
        return null;
      }
    },

    async submitManualPlanPayment(listingId, { planCode = 'monthly', paymentRef = '', couponCode = '', isRenew = false } = {}) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Please sign in with your verified mobile number.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_submit_manual_plan_payment`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_phone: user.phone,
            p_session_token: user.sessionToken,
            p_listing_id: listingId,
            p_plan_code: planCode,
            p_payment_ref: paymentRef,
            p_coupon_code: couponCode,
            p_order_type: isRenew ? 'renewal' : 'subscription'
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Could not submit payment.' };
        return out;
      } catch {
        return { ok: false, error: 'Network error submitting payment.' };
      }
    },

    async createRazorpayOrder(listingId, mode = 'create', planCode = 'monthly', couponCode = '') {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Verified mobile login required.' };
      }
      try {
        const returnUrl = `${window.location.origin}/?tab=dashboard&cf_order_id={order_id}`;
        const res = await fetch(`${cloud.url}/functions/v1/create-subscription-order`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            phone: user.phone,
            sessionToken: user.sessionToken,
            planCode: planCode || 'monthly',
            couponCode: couponCode || '',
            listingId: listingId || null,
            orderType: mode === 'renew' ? 'renewal' : 'subscription',
            returnUrl
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) {
          return {
            ok: false,
            code: out.code || (res.status === 404 ? 'GATEWAY_NOT_DEPLOYED' : 'ORDER_ERROR'),
            error: out.error || 'Online payment unavailable. Please try again.'
          };
        }
        return out;
      } catch {
        return { ok: false, error: 'Network error creating payment order.' };
      }
    },

    async verifyRazorpayPayment({ action = 'verify', orderId = '', paymentId = '', signature = '', paymentOrderId = null, reason = '' } = {}) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Verified mobile login required.' };
      }
      try {
        const res = await fetch(`${cloud.url}/functions/v1/verify-subscription-payment`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            action,
            phone: user.phone,
            sessionToken: user.sessionToken,
            orderId,
            razorpayOrderId: orderId,
            razorpayPaymentId: paymentId,
            razorpaySignature: signature,
            paymentOrderId,
            reason
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) {
          return {
            ok: false,
            pending: Boolean(out.pending),
            paymentStatus: out.paymentStatus || '',
            error: out.error || 'Payment verification failed.'
          };
        }
        return out;
      } catch {
        return { ok: false, error: 'Network error verifying payment.' };
      }
    },

    async addListing(listing, paymentMeta = {}, onProgress = null) {
      let saved = listing;
      const user = this.getAuthUser();
      if (!user || user.phone === 'guest' || !user.sessionToken) {
        throw new Error('Verified mobile login session required before submitting a property.');
      }
      const cloud = this.getCloudConfig();
      if (cloud.configured) {
        const photoItems = listing.photoMeta && listing.photoMeta.length ? listing.photoMeta : (listing.photos || []);
        const { urls: uploadedUrls, meta: uploadedMeta } = await this.uploadListingPhotos(photoItems, listing.id, onProgress);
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
          p_note: listing.description || listing.note || '',
          p_created_by_phone: listing.createdByPhone || listing.ownerPhone,
          p_session_token: user ? (user.sessionToken || '') : '',
          p_plan_type: paymentMeta.planType || 'initial_99',
          p_coupon_code: paymentMeta.couponCode || '',
          p_payment_method: paymentMeta.paymentMethod || 'upi',
          p_payment_ref: paymentMeta.paymentRef || '',
          p_property_category: toStoredCategory(listing.propertyCategory),
          p_description: listing.description || '',
          p_district: listing.district || '',
          p_city: listing.city || '',
          p_locality: listing.locality || '',
          p_full_address: listing.fullAddress || '',
          p_nearby_landmark: listing.nearbyLandmark || '',
          p_nearby_college: listing.nearbyCollege || '',
          p_price_unit: listing.priceUnit || 'month',
          p_total_units: listing.totalUnits || Math.max(1, listing.vacantBeds || 1),
          p_available_from: listing.availableFrom || null,
          p_availability_status: listing.availabilityStatus || 'available',
          p_min_stay: listing.minStay || '1 Month',
          p_category_details: listing.categoryDetails || {},
          p_photo_meta: uploadedMeta,
          p_whatsapp_number: listing.whatsappNumber || listing.ownerPhone,
          p_owner_email: listing.ownerEmail || '',
          p_owner_type: listing.ownerType || 'Individual',
          p_authorization_confirmed: Boolean(listing.authorizationConfirmed !== false),
          p_state: listing.state || 'Himachal Pradesh',
          p_country: listing.country || 'India'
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
          photoMeta: uploadedMeta,
          propertyCode: rpcOut.propertyCode || listing.propertyCode || '',
          ownerId: rpcOut.ownerId || null,
          contactClicks: 0,
          status: rpcOut.status || 'approved',
          isVerified: false,
          listingPlan: rpcOut.plan || paymentMeta.planType || 'initial_99',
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

      if (saved.status === 'approved') {
        const current = this.getAllListings().filter((it) => it.id !== saved.id);
        const updated = [saved, ...current];
        localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      }
      return saved;
    },

    async saveDraftToCloud(draft, onProgress = null) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, localOnly: true };
      }
      const photoItems = draft.photoMeta && draft.photoMeta.length ? draft.photoMeta : (draft.photos || []);
      const { urls: uploadedUrls, meta: uploadedMeta } = await this.uploadListingPhotos(photoItems, draft.id, onProgress);
      const res = await fetch(`${cloud.url}/rest/v1/rpc/save_listing_draft`, {
        method: 'POST',
        headers: this.supabaseHeaders(),
        body: JSON.stringify({
          p_id: draft.id,
          p_phone: user.phone,
          p_session_token: user.sessionToken,
          p_property_category: toStoredCategory(draft.propertyCategory),
          p_title: draft.title || '',
          p_description: draft.description || '',
          p_district: draft.district || '',
          p_city: draft.city || '',
          p_locality: draft.locality || '',
          p_area: draft.area || '',
          p_full_address: draft.fullAddress || '',
          p_nearby_landmark: draft.nearbyLandmark || '',
          p_nearby_college: draft.nearbyCollege || '',
          p_lat: Number.isFinite(draft.lat) ? draft.lat : INDIA_CENTER.lat,
          p_lng: Number.isFinite(draft.lng) ? draft.lng : INDIA_CENTER.lng,
          p_gender: draft.gender || 'Co-ed / Any',
          p_room_type: draft.roomType || 'Shared PG',
          p_rent: Number.isFinite(draft.rent) ? draft.rent : 0,
          p_price_unit: draft.priceUnit || 'month',
          p_deposit: Number.isFinite(draft.deposit) ? draft.deposit : 0,
          p_total_units: Number.isFinite(draft.totalUnits) ? draft.totalUnits : 1,
          p_vacant_beds: Number.isFinite(draft.vacantBeds) ? draft.vacantBeds : 1,
          p_available_from: draft.availableFrom || null,
          p_availability_status: draft.availabilityStatus || 'available',
          p_min_stay: draft.minStay || '1 Month',
          p_electricity: draft.electricity || 'Sub-meter ₹7/unit',
          p_gate_rule: draft.gateRule || 'Standard house rules',
          p_amenities: draft.amenities || {},
          p_category_details: draft.categoryDetails || {},
          p_photos: uploadedUrls,
          p_photo_meta: uploadedMeta,
          p_is_off_maps: draft.isOffMaps !== false,
          p_owner_name: draft.ownerName || user.name || '',
          p_owner_phone: draft.ownerPhone || user.phone || '',
          p_whatsapp_number: draft.whatsappNumber || draft.ownerPhone || user.phone || '',
          p_owner_email: draft.ownerEmail || '',
          p_owner_type: draft.ownerType || 'Individual',
          p_state: draft.state || '',
          p_country: draft.country || 'India'
        })
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: out.message || 'Could not save cloud draft.' };
      return { ...out, photos: uploadedUrls, photoMeta: uploadedMeta };
    },

    async updateFullListing(listing, onProgress = null) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Verified mobile login required.' };
      }
      const photoItems = listing.photoMeta && listing.photoMeta.length ? listing.photoMeta : (listing.photos || []);
      const { urls: uploadedUrls, meta: uploadedMeta } = await this.uploadListingPhotos(photoItems, listing.id, onProgress);
      const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_update_full_listing`, {
        method: 'POST',
        headers: this.supabaseHeaders(),
        body: JSON.stringify({
          p_id: listing.id,
          p_phone: user.phone,
          p_session_token: user.sessionToken,
          p_property_category: toStoredCategory(listing.propertyCategory),
          p_title: listing.title,
          p_description: listing.description || '',
          p_district: listing.district || '',
          p_city: listing.city || '',
          p_locality: listing.locality || '',
          p_area: listing.area,
          p_full_address: listing.fullAddress || '',
          p_nearby_landmark: listing.nearbyLandmark || '',
          p_nearby_college: listing.nearbyCollege || '',
          p_lat: listing.lat,
          p_lng: listing.lng,
          p_gender: listing.gender,
          p_room_type: listing.roomType,
          p_rent: listing.rent,
          p_price_unit: listing.priceUnit || 'month',
          p_deposit: listing.deposit,
          p_total_units: listing.totalUnits,
          p_vacant_beds: listing.vacantBeds,
          p_available_from: listing.availableFrom || null,
          p_availability_status: listing.availabilityStatus || 'available',
          p_min_stay: listing.minStay || '1 Month',
          p_electricity: listing.electricity,
          p_gate_rule: listing.gateRule,
          p_amenities: listing.amenities,
          p_category_details: listing.categoryDetails || {},
          p_photos: uploadedUrls,
          p_photo_meta: uploadedMeta,
          p_is_off_maps: listing.isOffMaps,
          p_owner_name: listing.ownerName,
          p_owner_phone: listing.ownerPhone,
          p_whatsapp_number: listing.whatsappNumber || listing.ownerPhone,
          p_owner_email: listing.ownerEmail || '',
          p_owner_type: listing.ownerType || 'Individual',
          p_authorization_confirmed: Boolean(listing.authorizationConfirmed !== false),
          p_state: listing.state || 'Himachal Pradesh',
          p_country: listing.country || 'India'
        })
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: out.message || 'Could not update property.' };
      return { ...out, photos: uploadedUrls, photoMeta: uploadedMeta };
    },

    async fetchOwnerDashboard() {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Sign in with mobile to load dashboard.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_get_my_dashboard`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone: user.phone, p_session_token: user.sessionToken })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Failed to load owner dashboard.' };
        if (Array.isArray(out.listings)) {
          out.listings = out.listings.map((l) => ({ ...l, propertyCategory: fromStoredCategory(l.propertyCategory, l.roomType) }));
        }
        return out;
      } catch {
        return { ok: false, error: 'Network error loading dashboard.' };
      }
    },

    async toggleListingStatus(id, active) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured || !user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Verified mobile login required.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/owner_toggle_listing_status`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_id: id, p_phone: user.phone, p_session_token: user.sessionToken, p_active: Boolean(active) })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Could not change status.' };
        return out;
      } catch {
        return { ok: false, error: 'Network error changing status.' };
      }
    },

    async removeUserListing(id) {
      const user = this.getAuthUser();
      const callerPhone = user ? user.phone : '';
      const sessionToken = user ? (user.sessionToken || '') : '';
      const cloud = this.getCloudConfig();

      if (cloud.configured) {
        let res;
        try {
          res = await fetch(`${cloud.url}/rest/v1/rpc/delete_listing_by_owner`, {
            method: 'POST',
            headers: this.supabaseHeaders(),
            body: JSON.stringify({ p_id: id, p_phone: callerPhone, p_session_token: sessionToken })
          });
        } catch {
          return { deleted: false, error: 'Network error. The property was not deleted.' };
        }
        const out = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { deleted: false, error: 'Could not delete the property. Please try again.' };
        }
        if (!out.deleted) {
          return { deleted: false, error: out.error || 'Only the verified owner can remove this listing.' };
        }
      } else if (this.serverAvailable) {
        fetch(`/api/listings?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      }

      const current = this.getAllListings();
      const updated = current.filter((item) => item.id !== id);
      localStorage.setItem(STORAGE_KEYS.USER_LISTINGS, JSON.stringify(updated));
      return { deleted: true };
    },

    async updateListing(id, { rent, vacantBeds, electricity, gateRule, totalUnits, availableFrom, availabilityStatus, minStay }) {
      const user = this.getAuthUser();
      const callerPhone = user ? user.phone : '';
      const sessionToken = user ? (user.sessionToken || '') : '';
      const cloud = this.getCloudConfig();

      if (cloud.configured) {
        let res;
        try {
          res = await fetch(`${cloud.url}/rest/v1/rpc/update_listing_by_owner`, {
            method: 'POST',
            headers: this.supabaseHeaders(),
            body: JSON.stringify({
              p_id: id,
              p_phone: callerPhone,
              p_session_token: sessionToken,
              p_rent: rent,
              p_vacant_beds: vacantBeds,
              p_electricity: electricity,
              p_gate_rule: gateRule,
              p_total_units: totalUnits ?? null,
              p_available_from: availableFrom || null,
              p_availability_status: availabilityStatus || null,
              p_min_stay: minStay || null
            })
          });
        } catch {
          return { updated: false, error: 'Network error. Your changes were not saved.' };
        }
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
          totalUnits: totalUnits ?? item.totalUnits,
          availableFrom: availableFrom ?? item.availableFrom,
          availabilityStatus: availabilityStatus ?? item.availabilityStatus,
          minStay: minStay ?? item.minStay,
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

    async addCommunityPoi({ name, cat, place, lat, lng, state = '', country = 'India' }) {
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
          p_session_token: user ? (user.sessionToken || '') : '',
          p_state: state || '',
          p_country: country || 'India'
        })
      });
      if (!res.ok) return { ok: false, error: 'Failed to submit location.' };
      return await res.json();
    },

    async reportListing(listingId, reason, details = '') {
      const user = this.getAuthUser();
      const cloud = this.getCloudConfig();
      if (!cloud.configured) {
        return { ok: false, error: 'Cloud backend unavailable.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/report_listing`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_listing_id: listingId,
            p_reason: reason,
            p_details: details || '',
            p_reporter_phone: user && user.phone !== 'guest' ? user.phone : ''
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: out.message || 'Could not submit report.' };
        return out;
      } catch {
        return { ok: false, error: 'Network error submitting report.' };
      }
    },

    getVisitorId() {
      try {
        let vid = localStorage.getItem(STORAGE_KEYS.VISITOR_ID);
        if (!vid) {
          vid = typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          localStorage.setItem(STORAGE_KEYS.VISITOR_ID, vid);
        }
        return vid;
      } catch {
        return `v-${Date.now()}`;
      }
    },

    async callAuthedRpc(fnName, args = {}) {
      const cloud = this.getCloudConfig();
      const user = this.getAuthUser();
      if (!cloud.configured) return { ok: false, error: 'Cloud backend unavailable.' };
      if (!user || user.phone === 'guest' || !user.sessionToken) {
        return { ok: false, error: 'Please sign in with your verified mobile number.' };
      }
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/${fnName}`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({
            p_phone: user.phone,
            p_session_token: user.sessionToken,
            ...args
          })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: out.message || out.error || `Request failed (${fnName}).` };
        }
        return out;
      } catch {
        return { ok: false, error: 'Network error connecting to HimNivas.' };
      }
    },

    async recordPropertyView(listingId, source = 'detail_modal') {
      const cloud = this.getCloudConfig();
      if (!cloud.configured || !listingId) return;
      const user = this.getAuthUser();
      const viewerPhone = user && user.phone !== 'guest' ? user.phone : '';
      try {
        await fetch(`${cloud.url}/rest/v1/rpc/record_property_view`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          keepalive: true,
          body: JSON.stringify({
            p_listing_id: listingId,
            p_visitor_id: this.getVisitorId(),
            p_viewer_phone: viewerPhone,
            p_source: source
          })
        });
      } catch {
        // Non-blocking analytics
      }
    },

    async createBookingRequest(payload) {
      return this.callAuthedRpc('create_booking_request', {
        p_listing_id: payload.listingId,
        p_guest_name: payload.guestName,
        p_guest_mobile: payload.guestMobile,
        p_guest_email: payload.guestEmail,
        p_check_in_date: payload.checkInDate,
        p_duration_of_stay: payload.durationOfStay,
        p_rooms_required: payload.roomsRequired,
        p_guests_count: payload.guestsCount,
        p_additional_requirements: payload.additionalRequirements || ''
      });
    },

    async fetchMyBookings() {
      return this.callAuthedRpc('user_get_my_bookings');
    },

    async cancelMyBooking(bookingId, reason = '') {
      return this.callAuthedRpc('user_cancel_booking', {
        p_booking_id: bookingId,
        p_reason: reason || ''
      });
    },

    async reportBookingIssue(bookingId, reason, details = '') {
      return this.callAuthedRpc('user_report_booking_issue', {
        p_booking_id: bookingId,
        p_reason: reason,
        p_details: details || ''
      });
    },

    async ownerBookingAction(bookingId, action, note = '', visitAt = null) {
      return this.callAuthedRpc('owner_booking_action', {
        p_booking_id: bookingId,
        p_action: action,
        p_note: note || '',
        p_visit_at: visitAt || null
      });
    },

    async ownerVerifyBookingCode(bookingId, code) {
      return this.callAuthedRpc('owner_verify_booking_code', {
        p_booking_id: bookingId,
        p_code: code
      });
    },

    async ownerUpdateProfile({ ownerName, whatsappNumber, email, ownerType }) {
      return this.callAuthedRpc('owner_update_profile', {
        p_owner_name: ownerName,
        p_whatsapp_number: whatsappNumber,
        p_email: email || '',
        p_owner_type: ownerType || 'Individual'
      });
    },

    async markNotificationsRead(notificationId = null, roleScope = null) {
      return this.callAuthedRpc('mark_notifications_read', {
        p_notification_id: notificationId,
        p_role_scope: roleScope
      });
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
    },

    // Ends the session on the server too, so a copied token stops working
    async endServerSession({ phone, sessionToken }) {
      const cloud = this.getCloudConfig();
      if (!cloud.configured) return true;
      try {
        const res = await fetch(`${cloud.url}/rest/v1/rpc/logout_session`, {
          method: 'POST',
          headers: this.supabaseHeaders(),
          body: JSON.stringify({ p_phone: phone, p_session_token: sessionToken }),
          keepalive: true
        });
        return res.ok;
      } catch {
        return false;
      }
    }
  };

  /* =========================================================================
   * 2. GEO HELPERS & PAN-INDIA HINGLISH QUERY PARSER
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
      flatHint: false,
      furnishing: null,
      amenities: [],
      matchedHub: null,
      textTerms: []
    };

    const kMatch = text.match(/(\d+(?:\.\d+)?)\s*k\b/);
    if (kMatch) {
      const val = Math.round(parseFloat(kMatch[1]) * 1000);
      if (val >= 1500 && val <= 150000) intent.maxBudget = val;
    }
    if (!intent.maxBudget) {
      const numMatches = text.match(/\b\d{4,6}\b/g);
      if (numMatches) {
        // Six digits without a price word before them are a PIN code, not a budget
        const amount = numMatches.find((n) =>
          n.length < 6 || new RegExp(`(under|below|max|upto|up to|within|budget|rs\\.?|₹)\\s*${n}\\b`).test(text)
        );
        const candidate = parseInt(amount || '0', 10);
        if (candidate >= 1500 && candidate <= 150000) intent.maxBudget = candidate;
      }
    }

    if (/\b(girls|girl|ladki|ladkiyon|female|women|ladies)\b/.test(text)) {
      intent.gender = 'Girls';
    } else if (/\b(boys|boy|ladko|ladka|male|men|gents)\b/.test(text)) {
      intent.gender = 'Boys';
    } else if (/\b(co-?ed|family|unisex|couple)\b/.test(text)) {
      intent.gender = 'Co-ed / Any';
    }

    if (/\bsemi[\s-]*furnished\b/.test(text)) {
      intent.furnishing = 'Semi-Furnished';
    } else if (/\bunfurnished\b/.test(text)) {
      intent.furnishing = 'Unfurnished';
    } else if (/\bfurnished\b/.test(text)) {
      intent.furnishing = 'Furnished';
    }

    if (/\bhomestay\b|\bguest\s*house\b|\bcottage\b/.test(text)) {
      intent.roomType = 'Homestay';
    } else if (/\bhotels?\b/.test(text) && !/\b(near|nearby|paas)\s+(the\s+)?hotels?\b/.test(text)) {
      intent.roomType = 'Hotel';
    } else if (/\b(independent\s*house|kothi|villa|house)\b/.test(text)) {
      intent.roomType = 'Independent House';
    } else if (/\bhostel\b/.test(text)) {
      intent.roomType = 'Hostel';
    } else if (/\b(2\s*bhk|3\s*bhk|4\s*bhk)\b/.test(text)) {
      intent.roomType = '2BHK+';
    } else if (/\b1\s*bhk\b/.test(text)) {
      intent.roomType = '1BHK';
    } else if (/\b1\s*rk\b|\brk\b|\bstudio\b/.test(text)) {
      intent.roomType = '1RK';
    } else if (/\bflat\b|\bapartment\b|\bbhk\b/.test(text)) {
      intent.flatHint = true;
    } else if (/\bsingle\s*room\b|\bsingle\b|\bprivate\b|\bakela\b/.test(text)) {
      intent.roomType = 'Single Room';
    } else if (/\bshared\s*pg\b|\bsharing\b|\bshared\b/.test(text)) {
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
    if (/\b(heater|sardi|winter)\b/.test(text)) {
      intent.amenities.push('heaterAllowed');
    }

    // Extract leftover location/property words not consumed by structured stop-words
    const stopWords = new Set([
      'ke', 'andar', 'tak', 'mein', 'me', 'under', 'below', 'max', 'near', 'nearby', 'paas',
      'aur', 'and', 'with', 'wala', 'wali', 'chahiye', 'room', 'rooms', 'pg', 'hostel',
      'boys', 'boy', 'girls', 'girl', 'ladko', 'ladkiyon', 'coed', 'single', 'shared',
      'sharing', '1rk', 'rk', '1bhk', '2bhk', '3bhk', '4bhk', 'bhk', 'flat', 'apartment',
      'house', 'independent', 'homestay', 'hotel', 'hotels', 'geyser', 'garam', 'pani', 'hot',
      'water', 'mess', 'khana', 'food', 'tiffin', 'wifi', 'internet', 'heater', 'ac',
      'furnished', 'semifurnished', 'unfurnished', 'semi', 'any', 'cooler', 'college', 'colleges',
      'university', 'universities', 'campus', 'campuses', 'stay', 'stays', 'for', 'the',
      'area', 'city', 'state', 'india', 'best', 'good', 'cheap', 'budget', 'rent', 'rental'
    ]);
    const words = text.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    intent.textTerms = words.filter((w) => !/^\d+k?$/.test(w) && !stopWords.has(w) && w.length >= 3);

    // Detect if the query names a known Indian city/hub, state, or POI (preferring longest specific match)
    const hubPools = Array.isArray(appState.indiaHubs) && appState.indiaHubs.length ? appState.indiaHubs : HP_HUBS;
    let matchedHub = null;
    let bestKeyLen = 0;
    hubPools.forEach((h) => {
      const candidates = [h.city, h.district, ...(h.keys || [])].filter(Boolean).map((k) => k.toLowerCase());
      candidates.forEach((k) => {
        if (k.length >= 3 && k.length > bestKeyLen && new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) {
          bestKeyLen = k.length;
          matchedHub = h;
        }
      });
    });
    if (matchedHub) {
      intent.matchedHub = matchedHub;
    } else if (Array.isArray(appState.indiaStates) && appState.indiaStates.length) {
      const matchedState = appState.indiaStates.find((s) =>
        new RegExp(`\\b${s.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)
      );
      if (matchedState) {
        intent.matchedHub = {
          name: matchedState.name,
          state: matchedState.name,
          lat: matchedState.lat,
          lng: matchedState.lng,
          isStateOnly: true
        };
      } else {
        const padded = ` ${words.join(' ')} `;
        const town = (appState.indiaTowns || [])
          .filter((t) => t.pop >= 50000 && t.cityLow.length >= 4 && !stopWords.has(t.cityLow) && padded.includes(` ${t.cityLow} `))
          .sort((a, b) => b.pop - a.pop)[0];
        if (town) {
          intent.matchedHub = { name: town.name, city: town.city, district: '', state: town.state, lat: town.lat, lng: town.lng, keys: [town.cityLow] };
        }
      }
    }

    return intent;
  }

  /* =========================================================================
   * 3. APPLICATION STATE & DOM REFERENCES
   * ========================================================================= */
  const appState = {
    activeTab: 'discover',
    referencePoint: {
      type: 'none', // 'none' | 'gps' | 'search' | 'pin'
      name: 'India',
      lat: INDIA_CENTER.lat,
      lng: INDIA_CENTER.lng
    },
    autoLocateAttempted: false,
    filters: {
      radiusKm: 25,
      state: 'all',
      gender: 'all',
      roomType: 'all',
      maxRent: 100000,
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
    selectedPhotoUploadCategory: 'Bedrooms',
    wizardStep: 1,
    maxUnlockedStep: 1,
    selectedCategory: null,
    editingFullListingId: null,
    activeDraftId: null,
    ownerDashboard: {
      loaded: false,
      loading: false,
      section: 'overview',
      owner: null,
      stats: {},
      listings: [],
      bookings: [],
      enquiries: [],
      notifications: [],
      payments: [],
      filter: 'all',
      bookingFilter: 'all',
      bookingQuery: ''
    },
    userBookings: {
      loaded: false,
      bookings: [],
      notifications: [],
      unreadCount: 0,
      filter: 'all',
      query: ''
    },
    pendingBookingListingId: null,
    bookingModalListingId: null,
    cancellingBookingId: null,
    issuingBookingId: null,
    activeOwnerBookingId: null,
    favorites: DataService.getFavorites(),
    lightbox: { photos: [], title: '', index: 0 },
    mapInstance: null,
    markersLayer: null,
    poisLayer: null,
    poiCanvasRenderer: null,
    hpPois: [],
    indiaTowns: [],
    indiaStates: [],
    indiaHubs: HP_HUBS.slice(),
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
      oneTimePriceInr: 199,
      monthlyPriceInr: 199,
      upiId: '',
      upiPayeeName: 'HimNivas',
      paymentGateway: 'cashfree',
      cashfreeMode: 'sandbox',
      razorpayKeyId: '',
      defaultCouponCode: 'HIM25',
      couponSlotsLeft: 25,
      couponMaxUses: 25,
      plans: [],
      campaign: null,
      ownerSlotUsage: null,
      freePlanEnabled: true,
      freePlanPropertyLimit: 1
    },
    selectedPlan: 'monthly',
    subscriptionSummary: null,
    performanceOverview: null,
    paymentMode: 'create',
    renewListingTarget: null,
    appliedCoupon: null,
    pendingListingDraft: null,
    pendingAuthCategory: null,
    initialDeepLinkApplied: false,
    deepLinkLocationApplied: false,
    explicitCityQuery: '',
    radiusBeforeState: null,
    geoReadyPromise: null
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
      bookings: document.getElementById('tab-bookings'),
      onboard: document.getElementById('tab-onboard'),
      dashboard: document.getElementById('tab-dashboard')
    };
    dom.navBookingsBadge = document.getElementById('nav-bookings-badge');
    dom.navAdminBadge = document.getElementById('nav-admin-badge');
    dom.navOwnerBadge = document.getElementById('nav-owner-badge');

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
    dom.filterState = document.getElementById('filter-state');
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
    dom.onboardHeading = document.getElementById('onboard-heading');
    dom.onboardSelectedPlanStrip = document.getElementById('onboard-selected-plan-strip');
    dom.draftStatusPill = document.getElementById('draft-status-pill');
    dom.btnStartNewListing = document.getElementById('btn-start-new-listing');
    dom.editingModeBanner = document.getElementById('editing-mode-banner');
    dom.editingModeTitle = document.getElementById('editing-mode-title');
    dom.editingModeDesc = document.getElementById('editing-mode-desc');
    dom.btnCancelEditMode = document.getElementById('btn-cancel-edit-mode');
    dom.wizardStepLabel = document.getElementById('wizard-step-label');
    dom.wizardStepPct = document.getElementById('wizard-step-pct');
    dom.wizardProgressFill = document.getElementById('wizard-progress-fill');
    dom.wizardStepsNav = document.getElementById('wizard-steps-nav');
    dom.propertyCategoryGrid = document.getElementById('property-category-grid');
    dom.categoryEmptyPrompt = document.getElementById('category-empty-prompt');
    dom.dynamicCategoryFormWrap = document.getElementById('dynamic-category-form-wrap');
    dom.selectedCategoryBadge = document.getElementById('selected-category-badge');
    dom.dynamicFormSubtitle = document.getElementById('dynamic-form-subtitle');
    dom.labelOwnerTitle = document.getElementById('label-owner-title');
    dom.ownerPgName = document.getElementById('owner-pg-name');
    dom.categorySpecificFields = document.getElementById('category-specific-fields');
    dom.ownerDescription = document.getElementById('owner-description');
    dom.descriptionCharCount = document.getElementById('description-char-count');

    dom.labelOwnerRent = document.getElementById('label-owner-rent');
    dom.ownerRent = document.getElementById('owner-rent');
    dom.ownerDeposit = document.getElementById('owner-deposit');
    dom.ownerElectricity = document.getElementById('owner-electricity');
    dom.labelOwnerGateRule = document.getElementById('label-owner-gate-rule');
    dom.ownerGateRule = document.getElementById('owner-gate-rule');
    dom.ownerAvailableFrom = document.getElementById('owner-available-from');
    dom.ownerAvailabilityStatus = document.getElementById('owner-availability-status');
    dom.labelTotalUnits = document.getElementById('label-total-units');
    dom.ownerTotalUnits = document.getElementById('owner-total-units');
    dom.labelAvailableUnits = document.getElementById('label-available-units');
    dom.ownerBeds = document.getElementById('owner-beds');
    dom.ownerMinStay = document.getElementById('owner-min-stay');

    dom.ownerCountry = document.getElementById('owner-country');
    dom.ownerState = document.getElementById('owner-state');
    dom.ownerDistrict = document.getElementById('owner-district');
    dom.ownerDistrictCustom = document.getElementById('owner-district-custom');
    dom.ownerCity = document.getElementById('owner-city');
    dom.ownerLocality = document.getElementById('owner-locality');
    dom.ownerLandmark = document.getElementById('owner-landmark');
    dom.ownerCollege = document.getElementById('owner-college');
    dom.ownerCollegeAutocomplete = document.getElementById('owner-college-autocomplete');
    dom.ownerFullAddress = document.getElementById('owner-full-address');
    dom.btnOwnerGeocode = document.getElementById('btn-owner-geocode');
    dom.btnOwnerGps = document.getElementById('btn-owner-gps');
    dom.ownerPinStatus = document.getElementById('owner-pin-status');
    dom.ownerPickerMap = document.getElementById('owner-picker-map');

    dom.photoUploadCategoryPills = document.getElementById('photo-upload-category-pills');
    dom.photoDropzoneTitle = document.getElementById('photo-dropzone-title');
    dom.ownerPhotoDropzone = document.getElementById('owner-photo-dropzone');
    dom.photoCountBadge = document.getElementById('photo-count-badge');
    dom.photoUploadProgress = document.getElementById('photo-upload-progress');
    dom.photoProgressLabel = document.getElementById('photo-progress-label');
    dom.photoProgressPct = document.getElementById('photo-progress-pct');
    dom.photoProgressFill = document.getElementById('photo-progress-fill');
    dom.ownerPhotosInput = document.getElementById('owner-photos');
    dom.ownerPhotoPreviews = document.getElementById('owner-photo-previews');
    dom.amenitiesHeading = document.getElementById('amenities-heading');
    dom.ownerAmenitiesContainer = document.getElementById('owner-amenities-container');

    dom.ownerName = document.getElementById('owner-name');
    dom.ownerType = document.getElementById('owner-type');
    dom.ownerPhone = document.getElementById('owner-phone');
    dom.ownerWhatsapp = document.getElementById('owner-whatsapp');
    dom.ownerWhatsappSame = document.getElementById('owner-whatsapp-same');
    dom.ownerEmail = document.getElementById('owner-email');
    dom.ownerOffmaps = document.getElementById('owner-offmaps');
    dom.ownerAuthConfirm = document.getElementById('owner-auth-confirm');
    dom.listingReviewContainer = document.getElementById('listing-review-container');
    dom.btnWizardPrev = document.getElementById('btn-wizard-prev');
    dom.btnWizardNext = document.getElementById('btn-wizard-next');
    dom.btnSaveDraft = document.getElementById('btn-save-draft');

    dom.ownerFormError = document.getElementById('owner-form-error');
    dom.onboardGuestNotice = document.getElementById('onboard-guest-notice');
    dom.btnOnboardSignin = document.getElementById('btn-onboard-signin');
    dom.ownerPlanSection = document.getElementById('owner-plan-section');
    dom.ownerWizardSlotBanner = document.getElementById('owner-wizard-slot-banner');
    dom.ownerWizardPlanWrap = document.getElementById('owner-wizard-plan-wrap');
    dom.ownerWizardPlanSelect = document.getElementById('owner-wizard-plan-select');
    dom.wizardCouponBox = document.getElementById('wizard-coupon-box');
    dom.ownerCouponInput = document.getElementById('owner-coupon-input');
    dom.btnApplyCoupon = document.getElementById('btn-apply-coupon');
    dom.btnClearCoupon = document.getElementById('btn-clear-coupon');
    dom.couponLiveHint = document.getElementById('coupon-live-hint');
    dom.btnOwnerSubmit = document.getElementById('btn-owner-submit');
    dom.homeLaunchBanner = document.getElementById('home-launch-banner');
    dom.homeFreeBanner = document.getElementById('home-free-banner');
    dom.homeLaunchPill = document.getElementById('home-launch-pill');
    dom.homeLaunchSlotsPill = document.getElementById('home-launch-slots-pill');
    dom.homeLaunchTitle = document.getElementById('home-launch-title');
    dom.homeLaunchDesc = document.getElementById('home-launch-desc');
    dom.homeLaunchCtaGroup = document.getElementById('home-launch-cta-group');
    dom.ownerSubscriptionCard = document.getElementById('owner-subscription-card');

    dom.dashboardGuestNotice = document.getElementById('dashboard-guest-notice');
    dom.btnDashSignin = document.getElementById('btn-dash-signin');
    dom.btnDashAddNew = document.getElementById('btn-dash-add-new');
    dom.ownerProfileStrip = document.getElementById('owner-profile-strip');
    dom.ownerDashboardContent = document.getElementById('owner-dashboard-content');
    dom.ownerDashFilters = document.getElementById('owner-dash-filters');
    dom.btnDashRefresh = document.getElementById('btn-dash-refresh');
    dom.ownerDashList = document.getElementById('owner-dash-list');
    dom.ownerPaymentsSection = document.getElementById('owner-payments-section');
    dom.ownerPaymentsList = document.getElementById('owner-payments-list');
    dom.ownerSidebarNav = document.getElementById('owner-sidebar-nav');
    dom.ownerOverviewKpis = document.getElementById('owner-overview-kpis');
    dom.ownerOverviewRecentBookings = document.getElementById('owner-overview-recent-bookings');
    dom.ownerBookingFilters = document.getElementById('owner-booking-filters');
    dom.ownerBookingSearch = document.getElementById('owner-booking-search');
    dom.ownerBookingsList = document.getElementById('owner-bookings-list');
    dom.ownerEnquiriesList = document.getElementById('owner-enquiries-list');
    dom.ownerAnalyticsKpis = document.getElementById('owner-analytics-kpis');
    dom.ownerAnalyticsTableWrap = document.getElementById('owner-analytics-table-wrap');
    dom.ownerPerformancePanel = document.getElementById('owner-performance-panel');
    dom.ownerNotificationsList = document.getElementById('owner-notifications-list');
    dom.btnOwnerMarkAllRead = document.getElementById('btn-owner-mark-all-read');
    dom.ownerSettingsForm = document.getElementById('owner-settings-form');
    dom.settingsOwnerName = document.getElementById('settings-owner-name');
    dom.settingsOwnerType = document.getElementById('settings-owner-type');
    dom.settingsOwnerMobile = document.getElementById('settings-owner-mobile');
    dom.settingsOwnerWhatsapp = document.getElementById('settings-owner-whatsapp');
    dom.settingsOwnerEmail = document.getElementById('settings-owner-email');
    dom.settingsFormError = document.getElementById('settings-form-error');
    dom.btnSaveOwnerSettings = document.getElementById('btn-save-owner-settings');
    dom.sideCountProperties = document.getElementById('side-count-properties');
    dom.sideCountBookings = document.getElementById('side-count-bookings');
    dom.sideCountEnquiries = document.getElementById('side-count-enquiries');
    dom.sideCountNotifications = document.getElementById('side-count-notifications');

    dom.bookingsGuestNotice = document.getElementById('bookings-guest-notice');
    dom.btnBookingsSignin = document.getElementById('btn-bookings-signin');
    dom.btnBookingsRefresh = document.getElementById('btn-bookings-refresh');
    dom.btnBookingsBrowse = document.getElementById('btn-bookings-browse');
    dom.userBookingsContent = document.getElementById('user-bookings-content');
    dom.userNotificationsPanel = document.getElementById('user-notifications-panel');
    dom.userNotifUnreadPill = document.getElementById('user-notif-unread-pill');
    dom.btnUserMarkAllRead = document.getElementById('btn-user-mark-all-read');
    dom.userNotificationsList = document.getElementById('user-notifications-list');
    dom.userBookingFilters = document.getElementById('user-booking-filters');
    dom.userBookingSearch = document.getElementById('user-booking-search');
    dom.userBookingsList = document.getElementById('user-bookings-list');

    dom.bookingRequestModal = document.getElementById('booking-request-modal');
    dom.bookingModalTitle = document.getElementById('booking-modal-title');
    dom.bookingModalSubtitle = document.getElementById('booking-modal-subtitle');
    dom.btnCloseBookingModal = document.getElementById('btn-close-booking-modal');
    dom.bookingFormWrap = document.getElementById('booking-form-wrap');
    dom.bookingPropertySummary = document.getElementById('booking-property-summary');
    dom.bookingRequestForm = document.getElementById('booking-request-form');
    dom.bookingPropName = document.getElementById('booking-prop-name');
    dom.bookingPropId = document.getElementById('booking-prop-id');
    dom.bookingGuestName = document.getElementById('booking-guest-name');
    dom.bookingGuestMobile = document.getElementById('booking-guest-mobile');
    dom.bookingGuestEmail = document.getElementById('booking-guest-email');
    dom.bookingCheckinDate = document.getElementById('booking-checkin-date');
    dom.bookingDuration = document.getElementById('booking-duration');
    dom.bookingCustomDurationWrap = document.getElementById('booking-custom-duration-wrap');
    dom.bookingCustomDuration = document.getElementById('booking-custom-duration');
    dom.bookingRoomsCount = document.getElementById('booking-rooms-count');
    dom.bookingRoomsHint = document.getElementById('booking-rooms-hint');
    dom.bookingGuestsCount = document.getElementById('booking-guests-count');
    dom.bookingRequirements = document.getElementById('booking-requirements');
    dom.bookingFormError = document.getElementById('booking-form-error');
    dom.btnCancelBookingModal = document.getElementById('btn-cancel-booking-modal');
    dom.btnSubmitBooking = document.getElementById('btn-submit-booking');
    dom.bookingConfirmationView = document.getElementById('booking-confirmation-view');
    dom.confirmBookingCode = document.getElementById('confirm-booking-code');
    dom.btnCopyBookingId = document.getElementById('btn-copy-booking-id');
    dom.confirmBookingSummary = document.getElementById('confirm-booking-summary');
    dom.btnConfirmGoBookings = document.getElementById('btn-confirm-go-bookings');
    dom.btnConfirmClose = document.getElementById('btn-confirm-close');

    dom.bookingDetailModal = document.getElementById('booking-detail-modal');
    dom.bdetailStatusBadge = document.getElementById('bdetail-status-badge');
    dom.bdetailTitle = document.getElementById('bdetail-title');
    dom.bdetailSubtitle = document.getElementById('bdetail-subtitle');
    dom.bdetailBody = document.getElementById('bdetail-body');
    dom.btnCloseBdetailModal = document.getElementById('btn-close-bdetail-modal');

    dom.bookingCancelModal = document.getElementById('booking-cancel-modal');
    dom.bcancelSubtitle = document.getElementById('bcancel-subtitle');
    dom.bookingCancelForm = document.getElementById('booking-cancel-form');
    dom.bcancelReason = document.getElementById('bcancel-reason');
    dom.bcancelError = document.getElementById('bcancel-error');
    dom.btnCloseBcancelModal = document.getElementById('btn-close-bcancel-modal');
    dom.btnCancelBcancel = document.getElementById('btn-cancel-bcancel');
    dom.btnConfirmBcancel = document.getElementById('btn-confirm-bcancel');

    dom.bookingIssueModal = document.getElementById('booking-issue-modal');
    dom.bissueSubtitle = document.getElementById('bissue-subtitle');
    dom.bookingIssueForm = document.getElementById('booking-issue-form');
    dom.bissueReason = document.getElementById('bissue-reason');
    dom.bissueDetails = document.getElementById('bissue-details');
    dom.bissueError = document.getElementById('bissue-error');
    dom.btnCloseBissueModal = document.getElementById('btn-close-bissue-modal');
    dom.btnCancelBissue = document.getElementById('btn-cancel-bissue');
    dom.btnSubmitBissue = document.getElementById('btn-submit-bissue');

    dom.ownerBookingModal = document.getElementById('owner-booking-modal');
    dom.obmStatusBadge = document.getElementById('obm-status-badge');
    dom.obmTitle = document.getElementById('obm-title');
    dom.obmSubtitle = document.getElementById('obm-subtitle');
    dom.obmBody = document.getElementById('obm-body');
    dom.btnCloseObmModal = document.getElementById('btn-close-obm-modal');

    dom.ownerPaymentModal = document.getElementById('owner-payment-modal');
    dom.modalPlanSelectWrap = document.getElementById('modal-plan-select-wrap');
    dom.modalPlanSelect = document.getElementById('modal-plan-select');
    dom.paymentModalSubtitle = document.getElementById('payment-modal-subtitle');
    dom.paymentPlanLabel = document.getElementById('payment-plan-label');
    dom.paymentPlanTitle = document.getElementById('payment-plan-title');
    dom.paymentDiscountBreakdown = document.getElementById('payment-discount-breakdown');
    dom.paymentAmountTag = document.getElementById('payment-amount-tag');
    dom.modalCouponBox = document.getElementById('modal-coupon-box');
    dom.modalCouponInput = document.getElementById('modal-coupon-input');
    dom.btnModalApplyCoupon = document.getElementById('btn-modal-apply-coupon');
    dom.btnModalClearCoupon = document.getElementById('btn-modal-clear-coupon');
    dom.modalCouponStatus = document.getElementById('modal-coupon-status');
    dom.paymentRazorpayPrimary = document.getElementById('payment-razorpay-primary');
    dom.paymentRzpError = document.getElementById('payment-rzp-error');
    dom.paymentManualUpiDetails = document.getElementById('payment-manual-upi-details');
    dom.paymentUpiInstructions = document.getElementById('payment-upi-instructions');
    dom.paymentUpiQrWrap = document.getElementById('payment-upi-qr-wrap');
    dom.paymentUpiQr = document.getElementById('payment-upi-qr');
    dom.btnUpiDeepLink = document.getElementById('btn-upi-deep-link');
    dom.btnCopyUpiId = document.getElementById('btn-copy-upi-id');
    dom.btnRazorpayPay = document.getElementById('btn-razorpay-pay');
    dom.paymentRzpModeHint = document.getElementById('payment-rzp-mode-hint');
    dom.btnFillMyOwnerInfo = document.getElementById('btn-fill-my-owner-info');
    dom.ownerPaymentForm = document.getElementById('owner-payment-form');
    dom.paymentUtrInput = document.getElementById('payment-utr-input');
    dom.paymentFormError = document.getElementById('payment-form-error');
    dom.btnSubmitPaymentUtr = document.getElementById('btn-submit-payment-utr');
    dom.btnClosePaymentModal = document.getElementById('btn-close-payment-modal');
    dom.btnCancelPaymentModal = document.getElementById('btn-cancel-payment-modal');

    dom.ownerEditModal = document.getElementById('owner-edit-modal');
    dom.editModalSubtitle = document.getElementById('edit-modal-subtitle');
    dom.ownerEditForm = document.getElementById('owner-edit-form');
    dom.labelEditRent = document.getElementById('label-edit-rent');
    dom.editRent = document.getElementById('edit-rent');
    dom.editBeds = document.getElementById('edit-beds');
    dom.editTotalUnits = document.getElementById('edit-total-units');
    dom.editAvailabilityStatus = document.getElementById('edit-availability-status');
    dom.editAvailableFrom = document.getElementById('edit-available-from');
    dom.editMinStay = document.getElementById('edit-min-stay');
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
    dom.poiState = document.getElementById('poi-state');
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
    dom.detailModal = document.getElementById('property-detail-modal');
    dom.detailModalBadge = document.getElementById('detail-modal-badge');
    dom.detailModalTitle = document.getElementById('detail-modal-title');
    dom.detailModalSubtitle = document.getElementById('detail-modal-subtitle');
    dom.detailModalBody = document.getElementById('detail-modal-body');
    dom.btnCloseDetailModal = document.getElementById('btn-close-detail-modal');
    dom.reportModal = document.getElementById('report-listing-modal');
    dom.reportModalSubtitle = document.getElementById('report-modal-subtitle');
    dom.reportForm = document.getElementById('report-listing-form');
    dom.reportReason = document.getElementById('report-reason');
    dom.reportDetails = document.getElementById('report-details');
    dom.reportFormError = document.getElementById('report-form-error');
    dom.btnCloseReportModal = document.getElementById('btn-close-report-modal');
    dom.btnCancelReportModal = document.getElementById('btn-cancel-report-modal');
    dom.btnSubmitReport = document.getElementById('btn-submit-report');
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
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeMediaUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return './icon.png';
    if (raw.startsWith('https://') || raw.startsWith('./') || raw.startsWith('/')) return raw;
    if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);/i.test(raw)) return raw;
    if (raw.startsWith('http://localhost') || raw.startsWith('http://127.0.0.1')) return raw;
    return './icon.png';
  }

  function isOwnerAuthenticated() {
    const user = DataService.getAuthUser();
    return Boolean(user && user.phone && user.phone !== 'guest' && user.sessionToken);
  }

  function getPendingAuthCategory() {
    if (appState.pendingAuthCategory && PROPERTY_CATEGORIES[appState.pendingAuthCategory]) {
      return appState.pendingAuthCategory;
    }
    try {
      const saved = sessionStorage.getItem(STORAGE_KEYS.PENDING_CATEGORY);
      if (saved && PROPERTY_CATEGORIES[saved]) {
        appState.pendingAuthCategory = saved;
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  }

  function setPendingAuthCategory(catKey) {
    if (!catKey || !PROPERTY_CATEGORIES[catKey]) return;
    appState.pendingAuthCategory = catKey;
    try {
      sessionStorage.setItem(STORAGE_KEYS.PENDING_CATEGORY, catKey);
    } catch {
      // Ignore storage errors
    }
  }

  function clearPendingAuthCategory() {
    appState.pendingAuthCategory = null;
    try {
      sessionStorage.removeItem(STORAGE_KEYS.PENDING_CATEGORY);
    } catch {
      // Ignore storage errors
    }
  }

  function getPendingBookingId() {
    if (appState.pendingBookingListingId) return appState.pendingBookingListingId;
    try {
      const saved = sessionStorage.getItem(STORAGE_KEYS.PENDING_BOOKING_ID);
      if (saved) {
        appState.pendingBookingListingId = saved;
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  }

  function setPendingBookingId(listingId) {
    if (!listingId) return;
    appState.pendingBookingListingId = listingId;
    try {
      sessionStorage.setItem(STORAGE_KEYS.PENDING_BOOKING_ID, listingId);
    } catch {
      // Ignore storage errors
    }
  }

  function clearPendingBookingId() {
    appState.pendingBookingListingId = null;
    try {
      sessionStorage.removeItem(STORAGE_KEYS.PENDING_BOOKING_ID);
    } catch {
      // Ignore storage errors
    }
  }

  function getBookingStatusMeta(status) {
    const map = {
      'Request Submitted': { cls: 'bstatus-submitted', label: 'Request Submitted' },
      'Pending Owner Approval': { cls: 'bstatus-pending', label: 'Pending Owner Approval' },
      'Visit Scheduled': { cls: 'bstatus-visit', label: 'Visit Scheduled' },
      'Accepted': { cls: 'bstatus-accepted', label: 'Accepted' },
      'Booking Confirmed': { cls: 'bstatus-confirmed', label: 'Booking Confirmed' },
      'Rejected': { cls: 'bstatus-rejected', label: 'Rejected' },
      'Cancelled': { cls: 'bstatus-cancelled', label: 'Cancelled' }
    };
    return map[status] || { cls: 'bstatus-submitted', label: status || 'Request Submitted' };
  }

  function formatBookingDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatBookingDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function renderBookingTimelineHtml(timeline) {
    if (!Array.isArray(timeline) || !timeline.length) {
      return '<p class="muted" style="font-size:0.82rem;">No timeline events yet.</p>';
    }
    return `<div class="booking-timeline">${timeline.map((ev) => `
      <div class="booking-timeline-item">
        <div class="booking-timeline-title">${escapeHtml(ev.action)}</div>
        <div class="booking-timeline-meta">${escapeHtml(formatBookingDateTime(ev.createdAt))} · ${escapeHtml((ev.actorRole || 'system').toUpperCase())}</div>
        ${ev.note ? `<div class="booking-timeline-note">${escapeHtml(ev.note)}</div>` : ''}
      </div>
    `).join('')}</div>`;
  }

  function syncSearchParamsToUrl() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (appState.smartQueryRaw && appState.smartQueryRaw.trim()) {
        params.set('q', appState.smartQueryRaw.trim());
      } else {
        params.delete('q');
      }
      if (appState.explicitCityQuery && appState.explicitCityQuery.trim()) {
        params.set('city', appState.explicitCityQuery.trim());
      } else {
        params.delete('city');
      }
      if (appState.filters.state && appState.filters.state !== 'all') {
        params.set('state', appState.filters.state);
      } else {
        params.delete('state');
      }
      const qs = params.toString();
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore URL update restrictions
    }
  }

  function syncBrowserUrlForTab() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (appState.activeTab === 'onboard') {
        params.delete('pg');
        params.delete('book');
        params.set('tab', 'onboard');
        if (appState.selectedPlan) params.set('plan', appState.selectedPlan);
        if (appState.appliedCoupon?.code) params.set('coupon', appState.appliedCoupon.code);
        else params.delete('coupon');
        if (isOwnerAuthenticated() && appState.selectedCategory && PROPERTY_CATEGORIES[appState.selectedCategory]) {
          params.set('category', appState.selectedCategory);
          params.set('step', String(appState.wizardStep || 1));
        } else {
          params.delete('category');
          params.delete('step');
        }
      } else if (appState.activeTab === 'dashboard') {
        params.delete('pg');
        params.delete('book');
        params.delete('category');
        params.delete('step');
        params.set('tab', 'dashboard');
      } else if (appState.activeTab === 'bookings') {
        params.delete('pg');
        params.delete('book');
        params.delete('category');
        params.delete('step');
        params.set('tab', 'bookings');
      } else {
        params.delete('tab');
        params.delete('category');
        params.delete('step');
      }
      const q = params.toString();
      const nextUrl = q ? `${window.location.pathname}?${q}` : window.location.pathname;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore URL update restrictions
    }
  }

  function lockWizardForUnauthenticated() {
    appState.editingFullListingId = null;
    appState.activeDraftId = null;
    appState.selectedCategory = null;
    appState.wizardStep = 1;
    appState.maxUnlockedStep = 1;
    if (dom.propertyCategoryGrid) {
      dom.propertyCategoryGrid.querySelectorAll('.category-card').forEach((card) => {
        card.classList.remove('selected');
        card.setAttribute('aria-checked', 'false');
      });
    }
    if (dom.categoryEmptyPrompt) dom.categoryEmptyPrompt.classList.remove('hidden');
    if (dom.dynamicCategoryFormWrap) dom.dynamicCategoryFormWrap.classList.add('hidden');
    document.querySelectorAll('.wizard-step-panel').forEach((panel) => {
      const s = Number(panel.dataset.stepPanel);
      panel.classList.toggle('hidden', s !== 1);
      panel.classList.toggle('active', s === 1);
    });
    if (dom.wizardStepsNav) {
      dom.wizardStepsNav.querySelectorAll('.wizard-step-pill').forEach((pill) => {
        const s = Number(pill.dataset.step);
        pill.classList.toggle('active', s === 1);
        pill.classList.remove('done');
      });
    }
    if (dom.wizardStepLabel) dom.wizardStepLabel.textContent = `Step 1 of 6 · ${WIZARD_STEP_TITLES[1]}`;
    if (dom.wizardStepPct) dom.wizardStepPct.textContent = '17%';
    if (dom.wizardProgressFill) dom.wizardProgressFill.style.width = '17%';
    if (dom.btnWizardPrev) dom.btnWizardPrev.classList.add('hidden');
    if (dom.btnWizardNext) dom.btnWizardNext.classList.remove('hidden');
    if (dom.btnOwnerSubmit) dom.btnOwnerSubmit.classList.add('hidden');
    closeOwnerEditModal();
    closeOwnerPaymentModal();
  }

  function requireAuthForListingForm(catKey = null, message = '') {
    if (catKey && PROPERTY_CATEGORIES[catKey]) {
      setPendingAuthCategory(catKey);
    }
    lockWizardForUnauthenticated();
    syncBrowserUrlForTab();
    const catLabel = catKey && PROPERTY_CATEGORIES[catKey] ? PROPERTY_CATEGORIES[catKey].label : 'property';
    showToast(message || `Sign in or register with your mobile to list your ${catLabel}.`, 'info');
    openLoginModal();
  }

  function openCategoryListingForm(catKey, targetStep = 1, details = {}, listing = {}, skipResetAmenities = false) {
    if (!PROPERTY_CATEGORIES[catKey]) return false;
    if (!isOwnerAuthenticated()) {
      requireAuthForListingForm(catKey);
      return false;
    }
    switchTab('onboard');
    if (!selectPropertyCategory(catKey, details, listing, skipResetAmenities)) return false;
    const step = Math.max(1, Math.min(6, Number(targetStep) || 1));
    if (step > 1) {
      appState.maxUnlockedStep = Math.max(appState.maxUnlockedStep, step);
    }
    goToWizardStep(step);
    syncBrowserUrlForTab();
    if (step === 1 && dom.dynamicCategoryFormWrap) {
      setTimeout(() => {
        dom.dynamicCategoryFormWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        dom.ownerPgName?.focus({ preventScroll: true });
      }, 80);
    }
    return true;
  }

  function switchTab(tabName) {
    appState.activeTab = tabName;
    dom.navTabs.forEach((btn) => {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    });
    Object.entries(dom.tabPanels).forEach(([key, panel]) => {
      if (!panel) return;
      const isMatch = key === tabName;
      panel.classList.toggle('active', isMatch);
      panel.hidden = !isMatch;
    });
    if (tabName === 'discover' && appState.mapInstance && appState.showMap) {
      setTimeout(() => appState.mapInstance.invalidateSize(), 120);
    }
    if (tabName === 'onboard') {
      refreshPricingUI();
      if (!isOwnerAuthenticated()) {
        lockWizardForUnauthenticated();
      } else if (appState.wizardStep === 3) {
        initOwnerPickerMap();
      }
    }
    if (tabName === 'dashboard') {
      loadAndRenderOwnerDashboard();
    }
    if (tabName === 'bookings') {
      loadAndRenderUserBookings();
    }
    syncBrowserUrlForTab();
  }

  /* =========================================================================
   * 5. FILTERING, RANKING & RENDERING
   * ========================================================================= */
  // The listing form saves "Fully Furnished", "Semi-Furnished" or "Unfurnished".
  // Properties without that field are matched on their own title and description.
  function matchesFurnishing(item, wanted) {
    const level = (value) => {
      const v = String(value || '').toLowerCase();
      if (/\bun-?\s?furnished\b/.test(v)) return 'Unfurnished';
      if (/\bsemi[\s-]*furnished\b/.test(v)) return 'Semi-Furnished';
      return /\bfurnished\b/.test(v) ? 'Furnished' : '';
    };
    const details = item.categoryDetails || {};
    const saved = level(details.furnishingStatus || details.furnishing);
    return (saved || level(`${item.title || ''} ${item.description || ''} ${item.note || ''}`)) === wanted;
  }

  function getComputedListings() {
    const all = DataService.getAllListings();
    const hasLocation = appState.referencePoint.type !== 'none';
    const { lat: refLat, lng: refLng } = appState.referencePoint;
    const f = appState.filters;
    const intent = appState.parsedIntent;
    const expandTerm = (term) => {
      const alias = typeof CITY_ALIASES !== 'undefined' && CITY_ALIASES[term] ? CITY_ALIASES[term] : null;
      return alias && alias !== term ? [term, alias] : [term];
    };
    const buildSearchHay = (item) => {
      const catStr = item.categoryDetails ? JSON.stringify(item.categoryDetails) : '';
      return `${item.title || ''} ${item.area || ''} ${item.locality || ''} ${item.city || ''} ${item.district || ''} ${item.state || ''} ${item.country || ''} ${item.roomType || ''} ${item.description || ''} ${item.note || ''} ${item.nearbyLandmark || ''} ${item.nearbyCollege || ''} ${item.propertyCategory || ''} ${catStr}`.toLowerCase();
    };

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
        if (intent.roomType) {
          const isMatch = intent.roomType === '2BHK+'
            ? ['2BHK', '3BHK', '4BHK+'].includes(item.roomType)
            : item.roomType === intent.roomType;
          if (isMatch) {
            score += 25;
            matchReasons.push(item.roomType);
          }
        } else if (intent.flatHint && (item.propertyCategory === 'flat' || ['1RK', '1BHK', '2BHK', '3BHK', '4BHK+'].includes(item.roomType))) {
          score += 18;
          matchReasons.push(item.roomType || 'Flat');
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
        if (intent.furnishing) {
          if (matchesFurnishing(item, intent.furnishing)) {
            score += 18;
            matchReasons.push(intent.furnishing);
          }
        }
        if (intent.textTerms.length > 0) {
          const hay = buildSearchHay(item);
          intent.textTerms.forEach((term) => {
            const variants = expandTerm(term);
            if (variants.some((v) => hay.includes(v))) {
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
      // Only show stays within chosen radius of the user's own location when a location is active (unless searching an entire state)
      const isStateWideIntent = Boolean(intent && intent.matchedHub && intent.matchedHub.isStateOnly);
      if (hasLocation && !isStateWideIntent && f.radiusKm !== 'all' && item.distKm > Number(f.radiusKm)) {
        return false;
      }

      if (f.state && f.state !== 'all') {
        const itemState = (item.state || 'Himachal Pradesh').toLowerCase();
        if (itemState !== f.state.toLowerCase()) return false;
      }
      if (f.gender !== 'all' && item.gender !== f.gender) return false;
      if (f.roomType !== 'all') {
        if (f.roomType === '2BHK+') {
          if (!['2BHK', '3BHK', '4BHK+'].includes(item.roomType)) return false;
        } else if (item.roomType !== f.roomType) {
          return false;
        }
      }
      if (f.maxRent < 100000 && item.rent > f.maxRent) return false;
      if (f.geyser && !item.amenities.geyser) return false;
      if (f.mess && !item.amenities.mess) return false;
      if (f.wifi && !item.amenities.wifi) return false;
      if (f.availableOnly && item.vacantBeds <= 0) return false;
      if (f.verifiedOnly && !item.verifiedVacantToday) return false;
      if (f.offMapsOnly && !item.isOffMaps) return false;
      if (f.savedOnly && !appState.favorites.includes(item.id)) return false;
      if (f.myListingsOnly && !DataService.isOwnedByViewer(item)) return false;

      if (intent) {
        if (intent.maxBudget !== null && item.rent > intent.maxBudget) return false;
        if (intent.gender && item.gender !== intent.gender && item.gender !== 'Co-ed / Any') return false;
        if (intent.roomType) {
          if (intent.roomType === '2BHK+') {
            if (!['2BHK', '3BHK', '4BHK+'].includes(item.roomType)) return false;
          } else if (item.roomType !== intent.roomType) {
            return false;
          }
        }
        if (intent.flatHint && item.propertyCategory !== 'flat' && !['1RK', '1BHK', '2BHK', '3BHK', '4BHK+'].includes(item.roomType)) return false;
        if (intent.pgHint && item.roomType !== 'Shared PG' && item.roomType !== 'Single Room') return false;
        for (const am of intent.amenities) {
          if (!item.amenities[am]) return false;
        }
        if (intent.furnishing && !matchesFurnishing(item, intent.furnishing)) return false;
        if (intent.textTerms.length > 0) {
          const hay = buildSearchHay(item);
          const anyMatched = intent.textTerms.some((t) => expandTerm(t).some((v) => hay.includes(v)));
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
    else if (intent.flatHint) chips.push('Type: Flat / Apartment');
    else if (intent.pgHint) chips.push('Type: PG Stay');
    const amenityLabels = { geyser: 'Geyser', mess: 'Mess / Food', wifi: 'Wi-Fi', heaterAllowed: 'Heater / Heating OK' };
    if (intent.furnishing) chips.push(intent.furnishing);
    intent.amenities.forEach((a) => chips.push(amenityLabels[a]));
    if (intent.matchedHub && intent.matchedHub.name) chips.push(`Area: ${intent.matchedHub.name}`);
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
      'Shared PG': { bg1: '#D8F3DC', bg2: '#B7E4C7', icon: '#1B4332' },
      'Single Room': { bg1: '#FEF3C7', bg2: '#FDE68A', icon: '#B45309' },
      'Hostel': { bg1: '#E0F2FE', bg2: '#BAE6FD', icon: '#0369A1' },
      '1RK': { bg1: '#A7F3D0', bg2: '#99F6E4', icon: '#047857' },
      '1BHK': { bg1: '#E9F5EE', bg2: '#D8F3DC', icon: '#2D6A4F' },
      'Independent House': { bg1: '#ECFDF5', bg2: '#D1FAE5', icon: '#1B4332' },
      'Homestay': { bg1: '#FFFBEB', bg2: '#FED7AA', icon: '#C25E28' },
      'Hotel': { bg1: '#EDE9FE', bg2: '#DDD6FE', icon: '#5B21B6' }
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
        <path d="M320 140 L215 215 L240 215 L240 315 L298 315 L298 255 L342 255 L342 315 L400 315 L400 215 L425 215 Z" fill="#FFFFFF" opacity="0.82"/>
        <rect x="298" y="255" width="44" height="60" rx="4" fill="${p.icon}" opacity="0.28"/>
      </svg>
    `.trim();
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function getListingPhotos(item) {
    if (Array.isArray(item.photos) && item.photos.length > 0) return item.photos;
    return [createPlaceholderRoomVisual(item)];
  }

  const MAX_PHOTO_FILES = 10;
  const MAX_RAW_PHOTO_BYTES = 12 * 1024 * 1024;
  const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
  const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp)$/i;

  function validatePhotoFile(file) {
    if (!file) return 'Invalid file.';
    if (/\.heic$|\.heif$/i.test(file.name || '') || /heic|heif/i.test(file.type || '')) {
      return `"${file.name}" is HEIC format — please choose a JPG, PNG, or WebP photo.`;
    }
    const isMimeOk = file.type && ALLOWED_IMAGE_MIME_RE.test(file.type);
    const isExtOk = ALLOWED_IMAGE_EXT_RE.test(file.name || '');
    if (!isMimeOk && !isExtOk) {
      return `"${file.name}" is not a supported image (use JPG, PNG, or WebP).`;
    }
    if (file.size > MAX_RAW_PHOTO_BYTES) {
      return `"${file.name}" exceeds 12 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
    }
    if (file.size === 0) {
      return `"${file.name}" is empty.`;
    }
    return null;
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Could not read "${file.name}"`));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error(`Invalid or unsupported image "${file.name}"`));
        img.onload = () => {
          const maxDim = 1280;
          const longest = Math.max(img.width, img.height);
          const scale = longest > maxDim ? maxDim / longest : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          resolve({
            url: dataUrl,
            category: appState.selectedPhotoUploadCategory || 'Bedrooms',
            sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
            name: file.name || 'photo.jpg'
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function showPhotoProgress(label, pct) {
    if (!dom.photoUploadProgress) return;
    dom.photoUploadProgress.classList.remove('hidden');
    if (dom.photoProgressLabel) dom.photoProgressLabel.textContent = label;
    if (dom.photoProgressPct) dom.photoProgressPct.textContent = `${Math.round(pct)}%`;
    if (dom.photoProgressFill) dom.photoProgressFill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  function hidePhotoProgress() {
    if (dom.photoUploadProgress) dom.photoUploadProgress.classList.add('hidden');
  }

  function renderOwnerPhotoPreviews() {
    if (dom.photoCountBadge) {
      dom.photoCountBadge.textContent = `${appState.ownerDraftPhotos.length} / ${MAX_PHOTO_FILES} photos`;
    }
    if (!dom.ownerPhotoPreviews) return;
    if (appState.ownerDraftPhotos.length === 0) {
      dom.ownerPhotoPreviews.classList.add('hidden');
      dom.ownerPhotoPreviews.innerHTML = '';
      return;
    }
    dom.ownerPhotoPreviews.classList.remove('hidden');
    dom.ownerPhotoPreviews.innerHTML = appState.ownerDraftPhotos
      .map((item, idx) => {
        const photo = typeof item === 'string' ? { url: item, category: 'Bedrooms', sizeKb: null } : item;
        const catOpts = PHOTO_CATEGORIES.map(
          (c) => `<option value="${escapeHtml(c)}" ${photo.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`
        ).join('');
        return `
          <div class="photo-preview-card" draggable="true" data-idx="${idx}">
            <div class="photo-preview-thumb-wrap">
              <img src="${escapeHtml(photo.url)}" alt="Property photo ${idx + 1} (${escapeHtml(photo.category || 'Room')})" />
              ${idx === 0 ? '<span class="photo-cover-badge">Cover</span>' : ''}
              ${photo.sizeKb ? `<span class="photo-size-badge">${photo.sizeKb} KB</span>` : ''}
              <button type="button" class="btn-remove-photo" data-idx="${idx}" aria-label="Remove photo">&times;</button>
            </div>
            <div class="photo-preview-controls">
              <select class="photo-cat-select" data-idx="${idx}" aria-label="Photo category">${catOpts}</select>
              <div class="photo-reorder-row">
                <button type="button" class="btn-photo-move" data-move="left" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move Left">←</button>
                <button type="button" class="btn-photo-move" data-move="right" data-idx="${idx}" ${idx === appState.ownerDraftPhotos.length - 1 ? 'disabled' : ''} title="Move Right">→</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function openLightbox(photos, title, index = 0, photoMeta = []) {
    appState.lightbox = { photos, title, index, photoMeta: Array.isArray(photoMeta) ? photoMeta : [] };
    updateLightboxUI();
    dom.photoLightbox.classList.remove('hidden');
  }

  function updateLightboxUI() {
    const { photos, title, index, photoMeta } = appState.lightbox;
    if (!photos.length) return;
    dom.lightboxImg.src = sanitizeMediaUrl(photos[index]);
    const meta = photoMeta && photoMeta[index] && photoMeta[index].category ? ` · ${photoMeta[index].category}` : '';
    dom.lightboxCaption.textContent = `${title}${meta} · Photo ${index + 1} of ${photos.length}`;
    const multi = photos.length > 1;
    dom.btnLightboxPrev.classList.toggle('hidden', !multi);
    dom.btnLightboxNext.classList.toggle('hidden', !multi);
  }

  function closeLightbox() {
    dom.photoLightbox.classList.add('hidden');
  }

  function renderListings(items) {
    const hasLocation = appState.referencePoint.type !== 'none';
    const stateScopeLabel = appState.filters.state && appState.filters.state !== 'all'
      ? `in ${appState.filters.state}`
      : 'across India';
    dom.resultsCount.textContent = `${items.length} Stay${items.length === 1 ? '' : 's'} ${hasLocation ? 'near you' : stateScopeLabel}`;
    dom.resultsSubtitle.textContent = hasLocation
      ? `Sorted from ${appState.referencePoint.name} · 100% free direct owner contact`
      : '100% free for students, professionals & families across India · Direct owner calls & transparent rules';

    if (items.length === 0) {
      dom.listingsGrid.innerHTML = '';
      const totalCount = DataService.getAllListings().length;
      const titleEl = dom.emptyState.querySelector('h3');
      const descEl = dom.emptyState.querySelector('p');
      if (totalCount === 0 && DataService.lastListingsLoadFailed) {
        if (titleEl) titleEl.textContent = 'Could not load stays';
        if (descEl) descEl.textContent = 'Please check your internet connection and try again.';
        dom.btnEmptyReset.textContent = 'Try Again';
        dom.btnEmptyReset.dataset.mode = 'retry';
        dom.btnEmptyAllIndia.classList.add('hidden');
      } else if (totalCount === 0) {
        if (titleEl) titleEl.textContent = 'No stays listed yet';
        if (descEl) descEl.textContent = 'Be the first property owner in your city to list a room, PG, hostel, flat, or homestay on HimNivas.';
        dom.btnEmptyReset.textContent = 'List Your Property';
        dom.btnEmptyReset.dataset.mode = 'onboard';
        dom.btnEmptyAllIndia.classList.add('hidden');
      } else {
        if (titleEl) titleEl.textContent = 'No stays found within this area or filter';
        if (descEl) descEl.textContent = 'Try expanding your radius to All India, clearing the state filter, raising your budget, or listing a property here.';
        dom.btnEmptyReset.textContent = 'Reset Filters';
        dom.btnEmptyReset.dataset.mode = 'reset';
        dom.btnEmptyAllIndia.classList.toggle('hidden', appState.filters.radiusKm === 'all');
      }
      dom.emptyState.classList.remove('hidden');
      return;
    }

    dom.emptyState.classList.add('hidden');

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
                .map((src, i) => `<img src="${escapeHtml(sanitizeMediaUrl(src))}" alt="Room thumbnail ${i + 2}" class="pg-thumb-mini" />`)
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
        const cleanWa = ((item.whatsappNumber || item.ownerPhone) || '').replace(/\D/g, '') || cleanPhone;
        const formattedPhone = cleanPhone.length === 10 ? `+91 ${cleanPhone.slice(0, 5)} ${cleanPhone.slice(5)}` : cleanPhone;
        const priceSuffix = item.priceUnit === 'night' ? '/night' : '/month';
        const waText = encodeURIComponent(
          `Namaste ${item.ownerName.split(' ')[0]}, I found "${item.title}" in ${item.area} on HimNivas (${formatINR(item.rent)}${priceSuffix}). Is it available?`
        );
        const catMeta = PROPERTY_CATEGORIES[item.propertyCategory] || null;
        const catChip = catMeta && catMeta.badge !== item.roomType ? catMeta.badge : item.roomType;
        const extraAmTags = AMENITIES_CATALOG.filter((a) => item.amenities && item.amenities[a.key] && !['geyser', 'mess', 'wifi', 'heaterAllowed'].includes(a.key))
          .slice(0, 4)
          .map((a) => `<span class="amenity-tag is-included">${escapeHtml(a.label)}</span>`)
          .join('');
        const cd = item.categoryDetails || {};
        const cardSpecs = [];
        if (cd.furnishingStatus) cardSpecs.push(cd.furnishingStatus);
        if (cd.builtUpArea) cardSpecs.push(`${cd.builtUpArea} sq.ft`);
        if (cd.parkingAvailability && cd.parkingAvailability !== 'None') cardSpecs.push(cd.parkingAvailability);
        if (Array.isArray(cd.roomSharingOptions) && cd.roomSharingOptions.length) cardSpecs.push(cd.roomSharingOptions.join('/'));
        if (cd.foodAvailability) cardSpecs.push(`Food: ${cd.foodAvailability}`);
        if (cd.accommodationMode) cardSpecs.push(cd.accommodationMode);
        if (cd.hotelClass) cardSpecs.push(cd.hotelClass);
        if (cd.mealPlan) cardSpecs.push(cd.mealPlan);
        if (item.nearbyLandmark) cardSpecs.push(`Near ${item.nearbyLandmark}`);
        if (item.nearbyCollege) cardSpecs.push(item.nearbyCollege);
        if (item.availableFrom) cardSpecs.push(`From ${item.availableFrom}`);
        const specsHtml = cardSpecs.length
          ? `<div class="pg-specs-chips">${cardSpecs.slice(0, 4).map((s) => `<span class="pg-spec-chip">${escapeHtml(s)}</span>`).join('')}</div>`
          : '';
        const descSnippet = item.description
          ? `<p class="pg-location-sub" style="margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(item.description)}</p>`
          : '';

        const canManage = DataService.isOwnedByViewer(item);

        const clicks = Number(item.contactClicks || 0);
        const leadBadgeHtml =
          canManage || clicks > 0
            ? `<span class="lead-pill">${clicks} inquir${clicks === 1 ? 'y' : 'ies'}</span>`
            : '';

        const showRenew =
          canManage &&
          appState.pricing?.listingFeeEnabled !== false &&
          !appState.pricing?.isFounderBypass;

        const ownerActionsHtml = canManage
          ? `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
               <button type="button" class="btn-link btn-edit-listing" data-id="${escapeHtml(item.id)}">Edit / Beds</button>
               ${showRenew ? `<button type="button" class="btn-link btn-renew-listing" data-id="${escapeHtml(item.id)}">Renew Plan</button>` : ''}
               <button type="button" class="btn-link btn-remove-listing" data-id="${escapeHtml(item.id)}" style="color:#dc2626;">Remove</button>
             </div>`
          : `<span>${escapeHtml(item.area)}</span>`;

        return `
          <article class="pg-card ${item.isFeatured ? 'is-featured' : ''} ${appState.highlightedId === item.id ? 'is-highlighted' : ''}" id="card-${escapeHtml(item.id)}">
            <div class="pg-photo-wrap" data-id="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="View photos of ${escapeHtml(item.title)}">
              <img src="${escapeHtml(sanitizeMediaUrl(photos[0]))}" alt="${escapeHtml(item.title)}" class="pg-photo-img" loading="lazy" />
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
                  <h3 class="pg-title"><button type="button" class="btn-title-link btn-view-details" data-id="${escapeHtml(item.id)}">${escapeHtml(item.title)}</button></h3>
                  <p class="pg-location-sub">${escapeHtml(distText)}</p>
                </div>
                ${bedsBadge}
              </div>

              <div class="pg-pill-row">
                <span class="pg-chip-indigo">${escapeHtml(catChip)}</span>
                ${catChip !== item.roomType ? `<span class="pg-chip-outline">${escapeHtml(item.roomType)}</span>` : ''}
                <span class="pg-chip-outline">${escapeHtml(item.gender)}</span>
                ${item.isOffMaps ? `<span class="pg-chip-outline">Off-Maps</span>` : ''}
              </div>

              ${specsHtml}
              ${descSnippet}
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
                  <span class="cost-label">Rules &amp; Minimum Stay</span>
                  <span class="cost-val">${escapeHtml(item.gateRule)}${item.minStay ? ` · Min ${escapeHtml(item.minStay)}` : ''}</span>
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
                ${extraAmTags}
              </div>

              <div class="pg-price-row">
                <p class="pg-rent">${formatINR(item.rent)} <span class="pg-rent-unit">${priceSuffix}</span></p>
                <div style="display:flex;align-items:center;gap:8px;">
                  ${leadBadgeHtml}
                  <button type="button" class="btn btn-secondary btn-sm btn-view-details" data-id="${escapeHtml(item.id)}">Details</button>
                </div>
              </div>

              <div class="pg-card-footer">
                <div class="pg-dual-cta-row">
                  <button type="button" class="btn btn-secondary btn-sm btn-contact-owner-focus" data-id="${escapeHtml(item.id)}">Contact Owner</button>
                  <button type="button" class="btn btn-primary btn-sm btn-book-himnivas" data-id="${escapeHtml(item.id)}" ${item.vacantBeds <= 0 ? 'title="Currently full / waitlist"' : ''}>Book Through HimNivas</button>
                </div>
                <div class="contact-revealed-box" id="contact-box-${escapeHtml(item.id)}">
                  <div class="contact-owner-info">
                    <strong>${escapeHtml(item.ownerName)}</strong>
                    <span class="contact-phone-text">${escapeHtml(formattedPhone)}</span>
                  </div>
                  <div class="contact-actions">
                    <a href="tel:+91${escapeHtml(cleanPhone)}" class="btn btn-secondary btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="call">Call</a>
                    <a href="https://wa.me/91${escapeHtml(cleanWa)}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="whatsapp">WhatsApp</a>
                  </div>
                </div>
                <div class="card-extra-actions">
                  ${ownerActionsHtml}
                  <div class="card-extra-right">
                    <button type="button" class="btn-link btn-share-listing" data-id="${escapeHtml(item.id)}">Share</button>
                    <button type="button" class="btn-link btn-focus-map" data-id="${escapeHtml(item.id)}">Map</button>
                    <button type="button" class="btn-link btn-report-listing" data-id="${escapeHtml(item.id)}">Report</button>
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function openPropertyDetailModal(item) {
    if (!dom.detailModal || !dom.detailModalBody) return;
    DataService.recordPropertyView(item.id, 'detail_modal');
    const catCfg = PROPERTY_CATEGORIES[item.propertyCategory] || null;
    const priceSuffix = item.priceUnit === 'night' ? '/night' : '/month';
    const photos = getListingPhotos(item);
    const photoMeta = Array.isArray(item.photoMeta) && item.photoMeta.length ? item.photoMeta : [];
    const includedAmenities = AMENITIES_CATALOG.filter((a) => item.amenities && item.amenities[a.key]).map((a) => a.label);
    const detailEntries = Object.entries(item.categoryDetails || {}).map(([k, v]) => {
      const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      const valText = Array.isArray(v) ? v.join(', ') || 'None' : String(v ?? '—');
      return `<div class="review-kv-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(valText)}</strong></div>`;
    });
    const cleanPhone = (item.ownerPhone || '').replace(/\D/g, '');
    const cleanWa = ((item.whatsappNumber || item.ownerPhone) || '').replace(/\D/g, '') || cleanPhone;
    const waText = encodeURIComponent(
      `Namaste ${item.ownerName.split(' ')[0]}, I found "${item.title}" in ${item.area} on HimNivas (${formatINR(item.rent)}${priceSuffix}). Is it available?`
    );

    if (dom.detailModalBadge) dom.detailModalBadge.textContent = catCfg ? catCfg.label : item.roomType;
    if (dom.detailModalTitle) dom.detailModalTitle.textContent = item.title;
    if (dom.detailModalSubtitle) {
      dom.detailModalSubtitle.textContent = `${item.area}${item.propertyCode ? ` · ${item.propertyCode}` : ''} · ${formatINR(item.rent)}${priceSuffix}`;
    }

    dom.detailModalBody.innerHTML = `
      <div class="detail-photo-strip">
        ${photos.map((src, idx) => `
          <button type="button" class="detail-photo-thumb" data-photo-idx="${idx}" data-listing-id="${escapeHtml(item.id)}" aria-label="View photo ${idx + 1}">
            <img src="${escapeHtml(sanitizeMediaUrl(src))}" alt="${escapeHtml(item.title)} photo ${idx + 1}" />
            ${photoMeta[idx]?.category ? `<span>${escapeHtml(photoMeta[idx].category)}</span>` : ''}
          </button>
        `).join('')}
      </div>
      ${item.description ? `<div class="review-section-card"><h4>About This Property</h4><p style="margin-top:6px;font-size:0.88rem;line-height:1.55;">${escapeHtml(item.description)}</p></div>` : ''}
      <div class="review-section-card">
        <h4>Key Specifications &amp; Availability</h4>
        <div class="review-kv-grid" style="margin-top:8px;">
          <div class="review-kv-item"><span>Price</span><strong>${formatINR(item.rent)}${priceSuffix}</strong></div>
          <div class="review-kv-item"><span>Deposit</span><strong>${formatINR(item.deposit)}</strong></div>
          <div class="review-kv-item"><span>Available / Total Units</span><strong>${Number(item.vacantBeds)} / ${Number(item.totalUnits || item.vacantBeds)}</strong></div>
          <div class="review-kv-item"><span>Available From</span><strong>${escapeHtml(item.availableFrom || 'Immediate')}</strong></div>
          <div class="review-kv-item"><span>Minimum Stay</span><strong>${escapeHtml(item.minStay || '1 Month')}</strong></div>
          <div class="review-kv-item"><span>Electricity</span><strong>${escapeHtml(item.electricity)}</strong></div>
          <div class="review-kv-item"><span>Rules / Timing</span><strong>${escapeHtml(item.gateRule)}</strong></div>
          <div class="review-kv-item"><span>Nearby Landmark</span><strong>${escapeHtml(item.nearbyLandmark || '—')}</strong></div>
          ${item.nearbyCollege ? `<div class="review-kv-item"><span>Nearby College / Hub</span><strong>${escapeHtml(item.nearbyCollege)}</strong></div>` : ''}
          ${detailEntries.join('')}
        </div>
      </div>
      <div class="review-section-card">
        <h4>Included Amenities (${includedAmenities.length})</h4>
        <div class="pg-amenities" style="margin-top:8px;">
          ${includedAmenities.length ? includedAmenities.map((lbl) => `<span class="amenity-tag is-included">${escapeHtml(lbl)}</span>`).join('') : '<span class="muted">Not specified</span>'}
        </div>
      </div>
      <div class="pg-dual-cta-row" style="margin-top:4px;margin-bottom:4px;">
        <button type="button" class="btn btn-secondary btn-contact-owner-modal" data-id="${escapeHtml(item.id)}">Contact Owner</button>
        <button type="button" class="btn btn-primary btn-book-himnivas" data-id="${escapeHtml(item.id)}">Book Through HimNivas</button>
      </div>
      <div class="contact-revealed-box" id="detail-contact-box" style="margin-top:4px;">
        <div class="contact-owner-info">
          <strong>${escapeHtml(item.ownerName)} (${escapeHtml(item.ownerType || 'Owner')})</strong>
          <span class="contact-phone-text">+91 ${escapeHtml(cleanPhone)}</span>
        </div>
        <div class="contact-actions">
          <a href="tel:+91${escapeHtml(cleanPhone)}" class="btn btn-secondary btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="call">Call Owner</a>
          <a href="https://wa.me/91${escapeHtml(cleanWa)}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-contact-track" data-contact-id="${escapeHtml(item.id)}" data-channel="whatsapp">WhatsApp</a>
        </div>
      </div>
    `;
    dom.detailModal.classList.remove('hidden');
  }

  function closePropertyDetailModal() {
    if (dom.detailModal) dom.detailModal.classList.add('hidden');
  }

  function openReportModal(listing) {
    if (!dom.reportModal || !listing) return;
    appState.reportingListingId = listing.id;
    if (dom.reportModalSubtitle) dom.reportModalSubtitle.textContent = `${listing.title} · ${listing.area}`;
    if (dom.reportForm) dom.reportForm.reset();
    if (dom.reportFormError) dom.reportFormError.classList.add('hidden');
    dom.reportModal.classList.remove('hidden');
  }

  function closeReportModal() {
    appState.reportingListingId = null;
    if (dom.reportModal) dom.reportModal.classList.add('hidden');
  }

  /* =========================================================================
   * 6. ALL-INDIA LEAFLET MAP & INSTITUTES LAYER
   * ========================================================================= */
  const POI_META = {
    university: { label: 'University', color: '#C25E28', radius: 6.5 },
    college: { label: 'College / ITI', color: '#D97706', radius: 5.2 },
    coaching: { label: 'Coaching', color: '#0284C7', radius: 5.8 },
    library: { label: 'Library', color: '#7C3AED', radius: 5.5 },
    organisation: { label: 'Organisation', color: '#475569', radius: 4.8 }
  };

  // OpenFreeMap "liberty" style without its heavy relief images, and with India's
  // official border (DataMeet, per Survey of India) in place of the disputed lines
  const VECTOR_STYLE_URL = './map-style.json?v=2';
  const VECTOR_ATTRIBUTION =
    '&copy; OpenFreeMap &copy; OpenStreetMap contributors &middot; India border: <a href="https://github.com/datameet/maps/tree/master/Country" target="_blank" rel="noopener">DataMeet</a>';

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

  function addPageAsset(tag, attrs) {
    return new Promise((resolve, reject) => {
      const el = Object.assign(document.createElement(tag), { crossOrigin: 'anonymous', ...attrs });
      el.onload = resolve;
      el.onerror = () => reject(new Error(`Could not load ${attrs.src || attrs.href}`));
      document.head.appendChild(el);
    });
  }

  // After a zoom or resize the plugin (0.0.22) updates its layer one frame later, and throws if the
  // layer was removed in between. This is its own _transitionEnd with a check for that.
  function guardRemovedVectorLayers() {
    L.MaplibreGL.include({
      _transitionEnd() {
        L.Util.requestAnimFrame(() => {
          if (!this._map || !this._glMap) return;
          const zoom = this._map.getZoom();
          const center = this._map.getCenter();
          const offset = this._map.latLngToContainerPoint(this._map.getBounds().getNorthWest());
          L.DomUtil.setTransform(this._glMap._actualCanvas, offset, 1);
          this._glMap.once('moveend', () => {
            if (this._map && this._glMap) this._zoomEnd();
          });
          this._glMap.jumpTo({ center, zoom: zoom - 1 });
        });
      }
    });
  }

  // The detailed street map is large, so its library loads only when a map is about to be seen.
  // If it cannot load, the maps use plain image tiles and the next map tries again.
  let vectorMapLibrary = null;
  function loadVectorMapLibrary() {
    if (!vectorMapLibrary) {
      vectorMapLibrary = (async () => {
        if (!hasWebGLSupport()) return;
        await Promise.all([
          addPageAsset('link', { rel: 'stylesheet', href: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css' }),
          addPageAsset('script', { src: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js' })
        ]);
        await addPageAsset('script', { src: 'https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js' });
        guardRemovedVectorLayers();
      })().catch((err) => {
        vectorMapLibrary = null;
        console.warn('Detailed map unavailable, using image tiles:', err);
      });
    }
    return vectorMapLibrary;
  }

  function whenNearScreen(el, callback) {
    if (typeof IntersectionObserver !== 'function') {
      callback();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      callback();
    }, { rootMargin: '300px 0px' });
    observer.observe(el);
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

  // Place names and borders drawn over satellite photos, from the same style as the street map
  async function loadLabelStyle() {
    const style = await (await fetch(VECTOR_STYLE_URL)).json();
    style.layers = style.layers
      .filter((l) => l['source-layer'] === 'place' || l.id === 'boundary_2_near' || l.id === 'india_border')
      .map((l) => ({
        ...l,
        ...(l.id === 'boundary_2_near' ? { minzoom: 0 } : {}),
        paint: l.type === 'line'
          ? { ...l.paint, 'line-color': '#ffffff', 'line-opacity': 0.85 }
          : { ...l.paint, 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.75)', 'text-halo-width': 1.4 }
      }));
    return style;
  }

  function createSatelliteLabelsLayer() {
    const labels = L.maplibreGL({
      style: { version: 8, sources: {}, layers: [] },
      interactive: false,
      pane: 'tilePane',
      attribution: VECTOR_ATTRIBUTION
    });
    let labelStyle = null;
    labels.on('add', async () => {
      labels.getContainer().style.zIndex = '4';
      try {
        // The layer builds a new map each time it is switched on, so apply the style every time
        if (!labelStyle) labelStyle = await loadLabelStyle();
        const glMap = labels.getMaplibreMap();
        if (glMap && labels._map) glMap.setStyle(labelStyle);
      } catch {
        // Satellite photos still work without names
      }
    });
    return labels;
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
    const canUseVector = typeof L.maplibreGL === 'function' && hasWebGLSupport();
    const overlays = canUseVector ? [transport, createSatelliteLabelsLayer()] : [transport];
    if (typeof onTileError === 'function') imagery.on('tileerror', onTileError);
    return L.layerGroup([imagery, ...overlays]);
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
      zoomSnap: 0.25,
      minZoom: 3.5,
      maxZoom: 21,
      maxBounds: [[3.0, 62.0], [40.0, 102.0]],
      maxBoundsViscosity: 0.65,
      worldCopyJump: false
    }).fitBounds(INDIA_VIEW);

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

    whenNearScreen(dom.mapBox, async () => {
      await loadVectorMapLibrary();
      appState.streetLayer = createHighDetailStreetLayer(fallbackToOsm, onTileError);
      appState.satelliteLayer = createSatelliteHybridLayer(onTileError);
      if (appState.activeMapLayer === 'satellite') setMapLayer('satellite');
      else appState.streetLayer = addStreetLayerSafely(map, appState.streetLayer, onTileError);
    });
    L.control.scale({ imperial: false, maxWidth: 110 }).addTo(map);

    appState.mapInstance = map;
    appState.poiCanvasRenderer = L.canvas({ padding: 0.5 });
    appState.poisLayer = L.layerGroup().addTo(map);
    appState.markersLayer = L.layerGroup().addTo(map);

    map.on('moveend', renderHpPois);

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
      if (!isInsideIndia(lat, lng)) {
        showToast('HimNivas currently serves India — please tap inside India.', 'error');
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

  const POI_CLUSTER_PX = 62;
  const POI_CLUSTER_MAX_ZOOM = 15;

  function openPoiPopup(poi) {
    const meta = POI_META[poi.cat] || POI_META.organisation;
    const nearbyCount = DataService.getAllListings().filter((item) => haversineKm(poi.lat, poi.lng, item.lat, item.lng) <= 5).length;
    const nearbyText =
      nearbyCount > 0
        ? `${nearbyCount} stay${nearbyCount > 1 ? 's' : ''} listed within 5 km`
        : 'See nearby & Pan-India stays';
    // Opened on the map itself, so redrawing the pins while panning does not close it
    const popup = L.popup({ maxWidth: 260 })
      .setLatLng([poi.lat, poi.lng])
      .setContent(`
        <div style="min-width:195px;font-family:var(--font-ui, sans-serif);">
          <span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;text-transform:uppercase;background:${meta.color};color:#fff;margin-bottom:4px;">${escapeHtml(meta.label)}</span><br/>
          <strong style="font-size:13px;color:#14201A;">${escapeHtml(poi.name)}</strong><br/>
          <span style="font-size:11.5px;color:#4B5B53;">${escapeHtml(poi.place || poi.state || 'India')} · ${escapeHtml(nearbyText)}</span><br/>
          <button type="button" class="popup-select-poi-btn" style="margin-top:8px;padding:6px 12px;border:none;border-radius:999px;background:#1B4332;color:#fff;cursor:pointer;font-size:12px;font-weight:600;width:100%;">
            Find Stays Near Here
          </button>
        </div>
      `)
      .openOn(appState.mapInstance);
    const btn = popup.getElement()?.querySelector('.popup-select-poi-btn');
    if (btn) btn.addEventListener('click', () => selectHpPoi(poi), { once: true });
  }

  // Draws only what is in view. Crowded areas become one numbered circle that zooms in on click.
  function renderHpPois() {
    const map = appState.mapInstance;
    if (!map || !appState.poisLayer || typeof L === 'undefined') return;
    appState.poisLayer.clearLayers();
    if (appState.poiCategoryFilter === 'none' || !appState.hpPois.length) return;
    const size = map.getSize();
    if (!size.x || !size.y) return;

    const zoom = map.getZoom();
    const zoomScale = zoom >= 12 ? 1.35 : zoom >= 10 ? 1.15 : 0.95;
    const view = map.getBounds().pad(0.15);
    const south = view.getSouth();
    const north = view.getNorth();
    const west = view.getWest();
    const east = view.getEast();
    const grouped = zoom < POI_CLUSTER_MAX_ZOOM;
    const cells = new Map();

    appState.hpPois.forEach((poi) => {
      if (poi.lat < south || poi.lat > north || poi.lng < west || poi.lng > east) return;
      if (appState.poiCategoryFilter !== 'all' && poi.cat !== appState.poiCategoryFilter) return;
      let key = poi.id;
      if (grouped) {
        const pt = map.project([poi.lat, poi.lng], zoom);
        key = `${Math.floor(pt.x / POI_CLUSTER_PX)}:${Math.floor(pt.y / POI_CLUSTER_PX)}`;
      }
      const cell = cells.get(key);
      if (cell) cell.push(poi);
      else cells.set(key, [poi]);
    });

    cells.forEach((group) => {
      if (group.length > 3) {
        const lat = group.reduce((t, p) => t + p.lat, 0) / group.length;
        const lng = group.reduce((t, p) => t + p.lng, 0) / group.length;
        const px = group.length >= 500 ? 46 : group.length >= 100 ? 40 : group.length >= 20 ? 34 : 28;
        const label = group.length >= 1000 ? `${(group.length / 1000).toFixed(1)}k` : String(group.length);
        L.marker([lat, lng], {
          icon: L.divIcon({ className: 'poi-cluster', html: `<span>${label}</span>`, iconSize: [px, px] }),
          title: `${group.length} places — click to zoom in`,
          zIndexOffset: -500
        })
          .on('click', () => {
            map.fitBounds(L.latLngBounds(group.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 });
          })
          .addTo(appState.poisLayer);
        return;
      }
      group.forEach((poi) => {
        const meta = POI_META[poi.cat] || POI_META.organisation;
        L.circleMarker([poi.lat, poi.lng], {
          renderer: appState.poiCanvasRenderer,
          radius: Math.max(3.5, Math.round(meta.radius * zoomScale * 10) / 10),
          fillColor: meta.color,
          color: '#ffffff',
          weight: zoom >= 11 ? 1.8 : 1.1,
          opacity: 0.95,
          fillOpacity: 0.9
        })
          .bindTooltip(escapeHtml(poi.name), { direction: 'top', offset: [0, -4] })
          .on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            openPoiPopup(poi);
          })
          .addTo(appState.poisLayer);
      });
    });
  }

  // People search "IIT Bombay", the map data says "Indian Institute of Technology Bombay"
  const INSTITUTE_SHORT_NAMES = [
    [/^indian institutes? of technology\b/, 'iit'],
    [/^national institute of technology\b/, 'nit'],
    [/^indian institute of management\b/, 'iim'],
    [/^(indian|international) institute of information technology\b/, 'iiit'],
    [/^all india institute of medical sciences\b/, 'aiims'],
    [/^indian institute of science education (and|&) research\b/, 'iiser'],
    [/^national institute of fashion technology\b/, 'nift'],
    [/^banaras hindu university\b/, 'bhu'],
    [/^jawaharlal nehru university\b/, 'jnu'],
    [/^aligarh muslim university$/, 'amu'],
    [/^university of delhi$/, 'delhi university du']
  ];

  function indexPoi(p) {
    p.nameLow = (p.name || '').toLowerCase();
    const short = INSTITUTE_SHORT_NAMES.find(([re]) => re.test(p.nameLow));
    p.alias = short
      ? p.nameLow.replace(short[0], short[1]).replace(/\((iit|nit|iim|iiit|aiims|iiser|nift)\)/, '').replace(/[^a-z0-9]+/g, ' ').trim()
      : '';
    p.hay = `${p.nameLow} ${p.alias} ${(p.place || '').toLowerCase()} ${(p.state || '').toLowerCase()} ${p.cat}`;
    return p;
  }

  function selectHpPoi(poi) {
    if (!poi) return;
    const isStateOnly = poi.cat === 'state';
    const isCity = poi.cat === 'town';
    appState.referencePoint = isStateOnly
      ? { type: 'none', name: poi.name, lat: poi.lat, lng: poi.lng }
      : { type: 'poi', name: poi.name, lat: poi.lat, lng: poi.lng };
    if (isStateOnly && poi.state) {
      appState.filters.state = poi.state;
      if (dom.filterState) dom.filterState.value = poi.state;
      appState.filters.radiusKm = 'all';
      appState.explicitCityQuery = '';
    } else {
      appState.explicitCityQuery = poi.name || '';
      if (poi.state && appState.filters.state && appState.filters.state !== 'all' && appState.filters.state !== poi.state) {
        appState.filters.state = 'all';
        if (dom.filterState) dom.filterState.value = 'all';
      }
    }
    syncSearchParamsToUrl();
    dom.citySearchInput.value = poi.name;
    dom.worldSearchInput.value = poi.name;
    if (dom.poiAutocomplete) dom.poiAutocomplete.classList.add('hidden');
    if (dom.mapPoiAutocomplete) dom.mapPoiAutocomplete.classList.add('hidden');
    dom.btnLiveGps.classList.remove('gps-active');
    dom.gpsBtnLabel.textContent = 'Detect My Location';
    dom.locationStatus.classList.remove('is-error');
    dom.locationStatus.innerHTML = isStateOnly
      ? `Showing stays across <strong>${escapeHtml(poi.name)}</strong>`
      : `Showing stays near <strong>${escapeHtml(poi.name)}</strong> (${escapeHtml(poi.place || poi.state || 'India')})`;
    if (appState.mapInstance) {
      appState.mapInstance.closePopup();
      const targetZoom = isStateOnly ? 7 : isCity ? 12 : poi.cat === 'place' ? 13 : 16;
      appState.mapInstance.setView([poi.lat, poi.lng], targetZoom, { animate: true });
    }
    refreshView();
    showToast(`Focused near ${poi.name}`, 'success');
  }

  window.__selectHpPoi = function (id) {
    const poi = appState.hpPois.find((p) => p.id === id);
    if (poi) selectHpPoi(poi);
  };

  function populateIndiaStateSelects() {
    const states = (appState.indiaStates || [])
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!states.length) return;

    if (dom.filterState) {
      const prev = dom.filterState.value || appState.filters.state || 'all';
      dom.filterState.innerHTML = '<option value="all">All States</option>' +
        states.map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join('');
      if (states.some((s) => s.name === prev)) dom.filterState.value = prev;
    }

    if (dom.ownerState) {
      const prevOwnerState = dom.ownerState.value || 'Himachal Pradesh';
      dom.ownerState.innerHTML = '<option value="">Select State / UT</option>' +
        states.map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)} (${escapeHtml(s.type || 'State')})</option>`).join('');
      if (states.some((s) => s.name === prevOwnerState)) {
        dom.ownerState.value = prevOwnerState;
      }
    }

    if (dom.poiState) {
      const prevPoiState = dom.poiState.value || 'Himachal Pradesh';
      dom.poiState.innerHTML = states
        .map((s) => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`)
        .join('');
      if (states.some((s) => s.name === prevPoiState)) {
        dom.poiState.value = prevPoiState;
      }
    }

    if (typeof populateDistrictOptions === 'function' && dom.ownerState) {
      populateDistrictOptions(dom.ownerState.value);
    }
  }

  async function loadGeoData() {
    try {
      try {
        const indRes = await fetch('./india-locations.json');
        if (indRes.ok) {
          const indData = await indRes.json();
          if (Array.isArray(indData.states)) {
            appState.indiaStates = indData.states;
          }
          if (Array.isArray(indData.hubs)) {
            const seenHubs = new Set();
            const merged = [];
            [...indData.hubs, ...HP_HUBS].forEach((h) => {
              const key = `${(h.name || '').toLowerCase()}|${Number(h.lat).toFixed(2)}`;
              if (!seenHubs.has(key)) {
                seenHubs.add(key);
                merged.push(h);
              }
            });
            appState.indiaHubs = merged;
          }
        }
      } catch {
        // Fallback to built-in HP hubs if offline without india-locations cache
      }

      const poiRes = await fetch('./india-institutes.json');
      if (poiRes.ok) {
        const data = await poiRes.json();
        appState.hpPois = data.pois.map(([name, cat, place, state, lat, lng], i) =>
          indexPoi({
            id: `in-${i}`,
            name,
            cat: data.cats[cat],
            place: [data.places[place], data.states[state]].filter(Boolean).join(', '),
            state: data.states[state],
            country: 'India',
            lat,
            lng
          })
        );
        const population = new Map();
        appState.indiaTowns = data.towns.map(([city, state, lat, lng, pop]) => {
          population.set(`${city}|${data.states[state]}`.toLowerCase(), pop);
          return { name: `${city}, ${data.states[state]}`, city, cityLow: city.toLowerCase(), state: data.states[state], lat, lng, pop };
        });
        appState.indiaHubs.forEach((h) => {
          h.pop = population.get(`${h.city}|${h.state}`.toLowerCase()) || 0;
        });
      }

      renderHpPois();

      const cloud = DataService.getCloudConfig();
      if (cloud.configured) {
        try {
          const [commRes, locRes] = await Promise.all([
            fetch(`${cloud.url}/rest/v1/hp_community_pois?select=id,name,cat,place,state,country,lat,lng&order=created_at.desc`, {
              headers: DataService.supabaseHeaders()
            }),
            fetch(`${cloud.url}/rest/v1/india_locations?select=id,state_name,state_type,state_code,center_lat,center_lng,districts&is_active=eq.true&order=state_name.asc`, {
              headers: DataService.supabaseHeaders()
            })
          ]);
          if (commRes.ok) {
            const commRows = await commRes.json();
            if (Array.isArray(commRows)) {
              const seen = new Set(appState.hpPois.map((p) => p.id));
              commRows.forEach((c) => {
                if (!seen.has(c.id)) {
                  appState.hpPois.push(indexPoi({
                    id: c.id,
                    name: c.name,
                    cat: c.cat,
                    place: c.place,
                    state: c.state || 'Himachal Pradesh',
                    country: c.country || 'India',
                    lat: Number(c.lat),
                    lng: Number(c.lng)
                  }));
                }
              });
            }
          }
          if (locRes.ok) {
            const locRows = await locRes.json();
            if (Array.isArray(locRows) && locRows.length) {
              locRows.forEach((r) => {
                const sName = (r.state_name || '').trim();
                if (!sName) return;
                const existing = appState.indiaStates.find((s) => s.name.toLowerCase() === sName.toLowerCase());
                const mappedState = {
                  name: sName,
                  type: r.state_type || 'State',
                  code: r.state_code || '',
                  lat: Number(r.center_lat),
                  lng: Number(r.center_lng),
                  districts: Array.isArray(r.districts) ? r.districts : []
                };
                if (existing) {
                  existing.type = mappedState.type;
                  existing.code = mappedState.code || existing.code;
                  if (Number.isFinite(mappedState.lat)) existing.lat = mappedState.lat;
                  if (Number.isFinite(mappedState.lng)) existing.lng = mappedState.lng;
                  if (mappedState.districts.length) existing.districts = mappedState.districts;
                } else if (Number.isFinite(mappedState.lat) && Number.isFinite(mappedState.lng)) {
                  appState.indiaStates.push(mappedState);
                }
              });
            }
          }
        } catch {
          // Community POIs & remote locations optional offline
        }
      }

      populateIndiaStateSelects();

      if (dom.poiCountAll && appState.hpPois.length) {
        dom.poiCountAll.textContent = `(${appState.hpPois.length.toLocaleString('en-IN')})`;
      }
      renderHpPois();
    } catch {
      // Silent fallback if offline without cache
    }
  }
  const loadHpGeoData = loadGeoData;

  function findPoiMatches(query, limit = 8) {
    const rawQ = (query || '').trim().toLowerCase();
    if (!rawQ || rawQ.length < 2) return [];
    const q = CITY_ALIASES[rawQ] || rawQ;
    const rawTokens = rawQ.split(/[\s,]+/).filter(Boolean);
    const tokens = rawTokens.map((t) => CITY_ALIASES[t] || t);
    const scored = [];
    // Bigger cities first when several places share a name
    const sizeBonus = (pop) => Math.min(14, 2 * Math.log10(Number(pop || 0) + 1));
    const cityScore = (city, pop) => {
      const c = (city || '').toLowerCase();
      if (c === q || c === rawQ) return 70 + sizeBonus(pop);
      return c.startsWith(q) || c.startsWith(rawQ) ? 30 + sizeBonus(pop) : 0;
    };
    const hubPool = appState.indiaHubs || HP_HUBS;
    const hubKeys = new Set(hubPool.map((h) => `${h.city}|${h.state}`.toLowerCase()));

    appState.hpPois.forEach((p) => {
      const { nameLow, hay, alias } = p;
      if (!tokens.every((t) => hay.includes(t)) && !rawTokens.every((t) => hay.includes(t))) return;
      let score = 10;
      if (nameLow === q || nameLow === rawQ || alias === q) score += 50;
      else if (alias && alias.startsWith(q)) score += 34;
      else if (nameLow.startsWith(q) || nameLow.startsWith(rawQ)) score += 30;
      else if (nameLow.includes(q) || nameLow.includes(rawQ)) score += 15;
      if (p.cat === 'university') score += 6;
      else if (p.cat === 'coaching') score += 5;
      else if (p.cat === 'library') score += 4;
      scored.push({ kind: 'poi', score, item: p });
    });

    hubPool.forEach((h) => {
      const nameLow = (h.name || '').toLowerCase();
      const hay = `${nameLow} ${(h.city || '').toLowerCase()} ${(h.district || '').toLowerCase()} ${(h.state || '').toLowerCase()} ${(h.keys || []).join(' ')}`;
      if (!tokens.every((t) => hay.includes(t)) && !rawTokens.every((t) => hay.includes(t))) return;
      scored.push({
        kind: 'hub',
        score: Math.max(cityScore(h.city, h.pop), nameLow.startsWith(q) || nameLow.startsWith(rawQ) ? 38 : 22),
        item: {
          name: h.name,
          cat: 'town',
          place: h.state ? `${h.district || h.city || ''}, ${h.state}`.replace(/^,\s*/, '') : 'India City / Hub',
          state: h.state || '',
          lat: h.lat,
          lng: h.lng
        }
      });
    });

    (appState.indiaTowns || []).forEach((t) => {
      const score = cityScore(t.cityLow, t.pop) || (t.name.toLowerCase().replace(/,/g, '') === rawTokens.join(' ') ? 70 : 0);
      if (!score || hubKeys.has(`${t.city}|${t.state}`.toLowerCase())) return;
      scored.push({
        kind: 'town',
        score,
        item: { name: t.name, cat: 'town', place: t.state, state: t.state, lat: t.lat, lng: t.lng }
      });
    });

    (appState.indiaStates || []).forEach((s) => {
      const nameLow = (s.name || '').toLowerCase();
      if (!tokens.every((t) => nameLow.includes(t)) && !rawTokens.every((t) => nameLow.includes(t))) return;
      scored.push({
        kind: 'state',
        score: nameLow === q ? 90 : nameLow.startsWith(q) ? 45 : 16,
        item: {
          name: s.name,
          cat: 'state',
          place: `${s.type || 'State'} · All Districts`,
          state: s.name,
          lat: s.lat,
          lng: s.lng
        }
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
        let badgeLabel = m.cat;
        if (m.cat === 'town') badgeLabel = 'City / Hub';
        else if (m.cat === 'state') badgeLabel = 'State / UT';
        else if (m.cat === 'place') badgeLabel = 'Area / Place';
        else if (POI_META[m.cat]) badgeLabel = POI_META[m.cat].label;
        return `
          <button type="button" class="poi-ac-item" data-ac-idx="${idx}" role="option">
            <span>
              <span class="poi-ac-title">${escapeHtml(m.name)}</span>
              <span class="poi-ac-sub">${escapeHtml(m.place || m.state || 'India')}</span>
            </span>
            <span class="poi-cat-badge poi-cat-${escapeHtml(m.cat)}">${escapeHtml(badgeLabel)}</span>
          </button>
        `;
      })
      .join('');
    listEl.classList.remove('hidden');
  }

  function setMapLayer(mode) {
    appState.activeMapLayer = mode;
    dom.btnLayerStreet.classList.toggle('active', mode === 'street');
    dom.btnLayerSatellite.classList.toggle('active', mode === 'satellite');
    // Not loaded yet: the chosen layer is shown as soon as the map is
    if (!appState.mapInstance || !appState.streetLayer || !appState.satelliteLayer) return;
    if (mode === 'satellite') {
      if (appState.mapInstance.hasLayer(appState.streetLayer)) appState.mapInstance.removeLayer(appState.streetLayer);
      if (!appState.mapInstance.hasLayer(appState.satelliteLayer)) appState.satelliteLayer.addTo(appState.mapInstance);
    } else {
      if (appState.mapInstance.hasLayer(appState.satelliteLayer)) appState.mapInstance.removeLayer(appState.satelliteLayer);
      if (!appState.mapInstance.hasLayer(appState.streetLayer)) {
        appState.streetLayer = addStreetLayerSafely(appState.mapInstance, appState.streetLayer);
      }
    }
  }

  const geocodeCache = new Map();
  let lastNominatimCallAt = 0;

  async function fetchNominatimIndia(query, { limit = 5, signal = null } = {}) {
    const clean = (query || '').trim();
    if (!clean) return [];
    const cacheKey = `${clean.toLowerCase()}|${limit}`;
    if (geocodeCache.has(cacheKey)) {
      return geocodeCache.get(cacheKey);
    }

    // Respect Nominatim 1 req/sec policy with non-blocking throttle spacing
    const elapsed = Date.now() - lastNominatimCallAt;
    if (elapsed < 1050) {
      await new Promise((resolve) => setTimeout(resolve, 1050 - elapsed));
    }
    lastNominatimCallAt = Date.now();

    const indiaQuery = /\bindia\b/i.test(clean) ? clean : `${clean}, India`;
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=${encodeURIComponent(limit)}&countrycodes=in&q=${encodeURIComponent(indiaQuery)}`,
      { headers: { Accept: 'application/json' }, signal }
    );
    if (!res.ok) throw new Error('Geocoder unavailable');
    const rawResults = await res.json();
    const mapped = (Array.isArray(rawResults) ? rawResults : [])
      .filter((r) => isInsideIndia(parseFloat(r.lat), parseFloat(r.lon)))
      .map((r) => {
        const addr = r.address || {};
        const stateName = addr.state || addr.state_district || '';
        const cityName = addr.city || addr.town || addr.village || addr.suburb || '';
        const shortName = r.display_name.split(',').slice(0, 2).map((t) => t.trim()).join(', ');
        return {
          name: shortName,
          cat: 'place',
          isArea: ['place', 'boundary', 'highway'].includes(r.class),
          place: [cityName, stateName].filter(Boolean).join(', ') || 'India',
          state: stateName,
          lat: parseFloat(r.lat),
          lng: parseFloat(r.lon)
        };
      });

    if (geocodeCache.size > 100) geocodeCache.clear();
    geocodeCache.set(cacheKey, mapped);
    return mapped;
  }

  async function geocodePlace(query) {
    const q = (query || '').trim();
    if (!q) return null;
    const lower = q.toLowerCase();
    const normalizedLower = CITY_ALIASES[lower] || lower;

    const asHit = (m) => ({
      lat: m.lat,
      lng: m.lng,
      name: m.name,
      state: m.state || '',
      isState: m.cat === 'state',
      isPoi: Boolean(POI_META[m.cat])
    });

    // 1. Exact name of a state, city or institute (instant + offline safe)
    const matches = findPoiMatches(q, 12);
    const isExact = (m) => {
      const full = m.name.toLowerCase();
      const city = POI_META[m.cat] ? full : full.split(',')[0];
      return [full, city, m.alias].some((n) => n && (n === lower || n === normalizedLower));
    };
    const activeState = appState.filters.state;
    const exact = matches.filter(isExact);
    const best = exact.find((m) => m.state === activeState) || exact[0];
    if (best) return asHit(best);

    // 2. The text clearly names an institute
    const poiMatch = matches.find((m) => POI_META[m.cat]);
    if (poiMatch && /\b(universit|college|institut|librar|coaching|academy|campus|iit|nit|iiit|iim|aiims|iiser|nift|polytechnic|iti)/i.test(q)) {
      return asHit(poiMatch);
    }

    // 3. Localities, roads and landmarks: look up the exact spot, near its city when we know it
    const hubPool = appState.indiaHubs && appState.indiaHubs.length ? appState.indiaHubs : HP_HUBS;
    const words = ` ${normalizedLower.replace(/[^a-z0-9]+/g, ' ').trim()} `;
    const hubMatch = hubPool.find((h) =>
      [h.city, h.district, ...(h.keys || [])].filter(Boolean).some((k) => words.includes(` ${k.toLowerCase()} `))
    );
    let remoteHits = [];
    try {
      const nearCity = hubMatch && !words.includes(` ${hubMatch.city.toLowerCase()} `) ? `${q}, ${hubMatch.city}` : q;
      remoteHits = await fetchNominatimIndia(nearCity, { limit: 5 });
    } catch (err) {
      if (!hubMatch && !matches.length) throw err;
    }
    const area = remoteHits.find((h) => h.isArea);
    if (area) return area;
    // A shop or stop on the searched road: use its position but keep the searched name
    if (remoteHits.length) return { ...remoteHits[0], name: q };

    // 4. Offline or unknown spelling: fall back to the nearest known city or suggestion
    if (hubMatch) return { lat: hubMatch.lat, lng: hubMatch.lng, name: hubMatch.name, state: hubMatch.state || '' };
    return matches.length ? asHit(matches[0]) : null;
  }

  async function searchCityOrPlace(query, sourceBtn = null) {
    const q = (query || '').trim();
    if (!q) {
      showToast('Enter a city, locality, college, or state in India.', 'error');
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
        showToast(`"${q}" not found in India. Try Delhi, Bengaluru, Pune, Shimla, Chandigarh, Hyderabad, etc.`, 'error');
        return;
      }
      if (hit.isState) {
        appState.referencePoint = { type: 'none', name: hit.name, lat: hit.lat, lng: hit.lng };
        appState.filters.state = hit.name;
        if (dom.filterState) dom.filterState.value = hit.name;
        widenRadiusForState();
        appState.explicitCityQuery = '';
      } else {
        appState.referencePoint = { type: 'search', name: hit.name, lat: hit.lat, lng: hit.lng };
        appState.explicitCityQuery = hit.name;
        restoreRadiusAfterState();
        if (appState.filters.state && appState.filters.state !== 'all' && hit.state && hit.state.toLowerCase() !== appState.filters.state.toLowerCase()) {
          appState.filters.state = 'all';
          if (dom.filterState) dom.filterState.value = 'all';
        }
      }
      syncSearchParamsToUrl();
      dom.citySearchInput.value = hit.name;
      dom.worldSearchInput.value = hit.name;
      dom.btnLiveGps.classList.remove('gps-active');
      dom.gpsBtnLabel.textContent = 'Detect My Location';
      dom.locationStatus.classList.remove('is-error');
      dom.locationStatus.innerHTML = hit.isState
        ? `Showing stays across <strong>${escapeHtml(hit.name)}</strong>`
        : `Showing stays near <strong>${escapeHtml(hit.name)}</strong>`;
      if (appState.mapInstance) {
        appState.mapInstance.setView([hit.lat, hit.lng], hit.isState ? 7 : hit.isPoi ? 16 : 13, { animate: true });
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
      const startLat = appState.referencePoint.type !== 'none' ? appState.referencePoint.lat : INDIA_CENTER.lat;
      const startLng = appState.referencePoint.type !== 'none' ? appState.referencePoint.lng : INDIA_CENTER.lng;
      const startZoom = appState.referencePoint.type !== 'none' ? 12 : INDIA_CENTER.zoom;

      const picker = L.map(dom.ownerPickerMap, {
        zoomControl: true,
        minZoom: 4,
        maxZoom: 21,
        worldCopyJump: false
      }).setView([startLat, startLng], startZoom);

      loadVectorMapLibrary().then(() => addStreetLayerSafely(picker, createHighDetailStreetLayer()));

      picker.on('click', (e) => {
        if (!isInsideIndia(e.latlng.lat, e.latlng.lng)) {
          showToast('Please pin a location inside India.', 'error');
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
      const unitLabel = item.priceUnit === 'night' ? '/night' : '/mo';
      const popupHtml = `
        <div style="min-width:170px;font-family:sans-serif;">
          <strong>${escapeHtml(item.title)}</strong><br/>
          <span>${formatINR(item.rent)}${unitLabel} · ${escapeHtml(item.gender)} · ${escapeHtml(item.roomType)}</span><br/>
          <span style="color:#2D6A4F;font-weight:600;">${escapeHtml(distLabel)}</span><br/>
          <button type="button" class="popup-focus-card-btn" data-card-id="${escapeHtml(item.id)}" style="margin-top:6px;padding:4px 10px;border:none;border-radius:999px;background:#1B4332;color:#fff;cursor:pointer;font-size:12px;font-weight:600;">
            View Card Details
          </button>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.on('popupopen', (ev) => {
        const el = ev.popup?.getElement()?.querySelector('.popup-focus-card-btn');
        if (el) {
          el.addEventListener('click', () => {
            appState.highlightedId = item.id;
            refreshView();
            const cardEl = document.getElementById(`card-${item.id}`);
            if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, { once: true });
        }
      });
      marker.addTo(appState.markersLayer);
    });
  }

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
        const insideIndia = isInsideIndia(latitude, longitude);

        if (!insideIndia) {
          setMapGpsBtnBusy(false, false);
          dom.gpsBtnLabel.textContent = 'Detect My Location';
          dom.btnLiveGps.classList.remove('gps-active');
          if (silent) {
            dom.locationStatus.textContent = 'Search your city, locality, or campus above to explore stays across India';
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
          dom.locationStatus.innerHTML = `Detected GPS outside India (<code>${latitude.toFixed(3)}, ${longitude.toFixed(3)}</code>) · Showing all India stays`;
          showToast('Location detected outside India — showing all India stays.', 'info');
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
        dom.locationStatus.innerHTML = `Showing stays near your live GPS (<code>${latitude.toFixed(4)}, ${longitude.toFixed(4)}</code>)`;
        if (appState.mapInstance) {
          appState.mapInstance.setView([latitude, longitude], 14, { animate: true });
        }
        refreshView();
        if (!silent) showToast('Showing stays near your live location!', 'success');
      },
      (err) => {
        setMapGpsBtnBusy(false, false);
        dom.gpsBtnLabel.textContent = 'Detect My Location';
        dom.btnLiveGps.classList.remove('gps-active');
        if (!silent) {
          const reason = err.code === 1 ? 'Location permission denied.' : 'Could not detect GPS.';
          dom.locationStatus.textContent = `${reason} Search any Indian city, locality, or college above or tap the map.`;
          dom.locationStatus.classList.add('is-error');
          showToast(`${reason} Search any Indian city above.`, 'error');
        } else if (appState.referencePoint.type === 'none') {
          dom.locationStatus.textContent = 'Search any city, locality or campus across India, or tap Detect My Location';
        }
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }

  /* =========================================================================
   * 8. SEARCH, FILTERS, OWNER SUBMIT & AUTH FLOWS
   * ========================================================================= */
  function clearSmartSearch(options = {}) {
    appState.smartQueryRaw = '';
    appState.parsedIntent = null;
    dom.smartSearchInput.value = '';
    dom.btnClearSearch.classList.add('hidden');
    if (options.syncUrl !== false) syncSearchParamsToUrl();
    refreshView();
  }

  function applySmartSearch(queryText, options = {}) {
    const trimmed = (queryText || '').trim();
    appState.smartQueryRaw = trimmed;
    dom.smartSearchInput.value = trimmed;
    dom.btnClearSearch.classList.toggle('hidden', !trimmed);
    appState.parsedIntent = parseHinglishQuery(trimmed);

    const hub = appState.parsedIntent && appState.parsedIntent.matchedHub;
    if (hub && hub.lat && hub.lng) {
      if (hub.isStateOnly) {
        appState.filters.state = hub.state;
        if (dom.filterState) dom.filterState.value = hub.state;
        widenRadiusForState();
      } else {
        restoreRadiusAfterState();
        appState.referencePoint = {
          type: 'search',
          name: hub.name || hub.city || hub.state,
          lat: hub.lat,
          lng: hub.lng
        };
        if (appState.filters.state !== 'all' && hub.state && appState.filters.state.toLowerCase() !== hub.state.toLowerCase()) {
          appState.filters.state = 'all';
          if (dom.filterState) dom.filterState.value = 'all';
        }
        dom.locationStatus.classList.remove('is-error');
        dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(hub.name || hub.city)}</strong>`;
      }
      if (appState.mapInstance) {
        appState.mapInstance.setView([hub.lat, hub.lng], hub.isStateOnly ? 7 : 12, { animate: true });
      }
    }

    if (options.syncUrl !== false) syncSearchParamsToUrl();
    refreshView();
  }

  function applyRadiusValue(val) {
    appState.filters.radiusKm = val === 'all' ? 'all' : Number(val);
    dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === String(val));
    });
  }

  function setRadiusFilter(val) {
    appState.radiusBeforeState = null;
    applyRadiusValue(val);
    refreshView();
  }

  // A state search needs every distance. The chosen radius comes back with the next city search.
  function widenRadiusForState() {
    if (appState.filters.radiusKm !== 'all') appState.radiusBeforeState = appState.filters.radiusKm;
    applyRadiusValue('all');
  }

  function restoreRadiusAfterState() {
    if (!appState.radiusBeforeState) return;
    applyRadiusValue(appState.radiusBeforeState);
    appState.radiusBeforeState = null;
  }

  function resetAllFilters() {
    appState.radiusBeforeState = null;
    appState.filters = {
      radiusKm: appState.referencePoint.type !== 'none' ? 25 : 'all',
      state: 'all',
      gender: 'all',
      roomType: 'all',
      maxRent: 100000,
      geyser: false,
      mess: false,
      wifi: false,
      availableOnly: false,
      verifiedOnly: false,
      offMapsOnly: false,
      savedOnly: false,
      myListingsOnly: false
    };

    if (dom.filterState) dom.filterState.value = 'all';
    dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.value === String(appState.filters.radiusKm));
    });
    dom.genderFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    dom.genderFilterGroup.querySelector('[data-value="all"]').classList.add('active');
    dom.roomTypeFilterGroup.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
    dom.roomTypeFilterGroup.querySelector('[data-value="all"]').classList.add('active');
    dom.maxRentSlider.value = '100000';
    dom.maxRentDisplay.textContent = 'Any Budget';
    dom.toggleGeyser.checked = false;
    dom.toggleMess.checked = false;
    dom.toggleWifi.checked = false;
    dom.toggleAvailable.checked = false;
    dom.toggleVerified.checked = false;
    dom.toggleOffMaps.checked = false;
    if (dom.toggleSaved) dom.toggleSaved.checked = false;
    if (dom.toggleMyListings) dom.toggleMyListings.checked = false;
    appState.explicitCityQuery = '';
    if (dom.citySearchInput) dom.citySearchInput.value = '';
    if (dom.worldSearchInput) dom.worldSearchInput.value = '';
    if (appState.referencePoint.type === 'none') {
      appState.referencePoint.name = 'India';
      if (dom.locationStatus) {
        dom.locationStatus.classList.remove('is-error');
        dom.locationStatus.textContent = 'Search any city, locality or campus across India, or tap Detect My Location';
      }
    }

    clearSmartSearch({ syncUrl: true });
  }

  function updateSavedChipLabel() {
    if (!dom.labelSavedChip) return;
    const n = appState.favorites.length;
    dom.labelSavedChip.textContent = n > 0 ? `Saved PGs (${n})` : 'Saved PGs';
  }

  async function applyDeepLinkListing() {
    if (appState.initialDeepLinkApplied) return false;
    const params = new URLSearchParams(window.location.search);
    // Older payment return links use ?tab=owner
    const tabParam = params.get('tab') === 'owner' ? 'dashboard' : params.get('tab');
    const catParam = (params.get('category') || '').trim();
    const validCat = PROPERTY_CATEGORIES[catParam] ? catParam : null;
    const reqStep = parseInt(params.get('step') || '1', 10);

    if (tabParam === 'onboard') {
      appState.initialDeepLinkApplied = true;
      if (!isOwnerAuthenticated()) {
        switchTab('onboard');
        if (validCat || (Number.isFinite(reqStep) && reqStep > 1)) {
          requireAuthForListingForm(
            validCat,
            'Please sign in with your mobile number before opening the property listing form.'
          );
        }
        return true;
      }

      const pendingCat = getPendingAuthCategory();
      const targetCat = validCat || pendingCat;
      if (targetCat) {
        clearPendingAuthCategory();
        openCategoryListingForm(targetCat, Number.isFinite(reqStep) ? reqStep : 1);
      } else {
        switchTab('onboard');
        goToWizardStep(1);
      }
      return true;
    }

    if (tabParam === 'dashboard') {
      appState.initialDeepLinkApplied = true;
      switchTab('dashboard');
      return true;
    }

    if (tabParam === 'bookings') {
      appState.initialDeepLinkApplied = true;
      switchTab('bookings');
      return true;
    }

    const bookId = params.get('book');
    if (bookId) {
      const bookMatch = DataService.getAllListings().find((l) => l.id === bookId);
      if (bookMatch) {
        appState.initialDeepLinkApplied = true;
        appState.highlightedId = bookMatch.id;
        refreshView();
        startHimNivasBooking(bookMatch.id);
        return true;
      }
    }

    const pgId = params.get('pg');
    if (pgId) {
      const match = DataService.getAllListings().find((l) => l.id === pgId);
      if (match) {
        appState.initialDeepLinkApplied = true;
        DataService.recordPropertyView(match.id, 'deep_link');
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
        return true;
      }
    }

    const qParam = (params.get('q') || '').trim();
    const cityParam = (params.get('city') || '').trim();
    const stateParam = (params.get('state') || '').trim();
    if (!qParam && !cityParam && !stateParam) return false;

    appState.initialDeepLinkApplied = true;
    appState.deepLinkLocationApplied = true;

    if (appState.geoReadyPromise) {
      try {
        await appState.geoReadyPromise;
      } catch {
        // Proceed with built-in hubs fallback if geo loader failed
      }
    }

    let needsRefresh = false;

    if (stateParam && stateParam.toLowerCase() !== 'all') {
      const rawSt = stateParam.toLowerCase();
      const aliasMap = {
        hp: 'Himachal Pradesh', dl: 'Delhi', ka: 'Karnataka', mh: 'Maharashtra',
        pb: 'Punjab', hr: 'Haryana', up: 'Uttar Pradesh', uk: 'Uttarakhand',
        ts: 'Telangana', tg: 'Telangana', tn: 'Tamil Nadu', wb: 'West Bengal',
        rj: 'Rajasthan', gj: 'Gujarat', mp: 'Madhya Pradesh', br: 'Bihar',
        kl: 'Kerala', ga: 'Goa', ch: 'Chandigarh', jk: 'Jammu and Kashmir'
      };
      const targetLower = (aliasMap[rawSt] || stateParam).toLowerCase();
      const stObj = (appState.indiaStates || []).find(
        (s) => s.name.toLowerCase() === targetLower || (s.code || '').toLowerCase() === rawSt
      );
      const resolvedState = stObj ? stObj.name : stateParam;
      appState.filters.state = resolvedState;
      if (dom.filterState) {
        if (!Array.from(dom.filterState.options).some((o) => o.value === resolvedState)) {
          const opt = document.createElement('option');
          opt.value = resolvedState;
          opt.textContent = resolvedState;
          dom.filterState.appendChild(opt);
        }
        dom.filterState.value = resolvedState;
      }
      if (!cityParam) {
        appState.filters.radiusKm = 'all';
        dom.radiusFilterGroup?.querySelectorAll('.filter-pill').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.value === 'all');
        });
        if (stObj && appState.mapInstance) {
          appState.mapInstance.setView([stObj.lat, stObj.lng], 7, { animate: true });
        }
        appState.referencePoint = {
          type: 'none',
          name: resolvedState,
          lat: stObj ? stObj.lat : INDIA_CENTER.lat,
          lng: stObj ? stObj.lng : INDIA_CENTER.lng
        };
        if (dom.locationStatus) {
          dom.locationStatus.classList.remove('is-error');
          dom.locationStatus.innerHTML = `Showing stays in <strong>${escapeHtml(resolvedState)}</strong>`;
        }
      }
      needsRefresh = true;
    }

    if (cityParam) {
      let hit = null;
      const normalizedCity = CITY_ALIASES[cityParam.toLowerCase()] || cityParam.toLowerCase();
      const localHub = (appState.indiaHubs || HP_HUBS).find((h) => {
        const candidates = [h.name, h.city, h.district, ...(h.keys || [])].filter(Boolean).map((k) => k.toLowerCase());
        return candidates.some((k) => k === cityParam.toLowerCase() || k === normalizedCity || k.startsWith(`${normalizedCity},`));
      });
      if (localHub) {
        hit = { lat: localHub.lat, lng: localHub.lng, name: localHub.name, state: localHub.state || '' };
      } else {
        try {
          hit = await geocodePlace(cityParam);
        } catch {
          hit = null;
        }
      }

      if (hit && hit.lat && hit.lng) {
        appState.referencePoint = { type: 'search', name: hit.name, lat: hit.lat, lng: hit.lng };
        appState.explicitCityQuery = cityParam;
        if (dom.citySearchInput) dom.citySearchInput.value = hit.name;
        if (dom.worldSearchInput) dom.worldSearchInput.value = hit.name;
        if (!stateParam && appState.filters.state !== 'all' && hit.state && hit.state.toLowerCase() !== appState.filters.state.toLowerCase()) {
          appState.filters.state = 'all';
          if (dom.filterState) dom.filterState.value = 'all';
        }
        if (dom.locationStatus) {
          dom.locationStatus.classList.remove('is-error');
          dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(hit.name)}</strong>`;
        }
        if (appState.mapInstance) {
          appState.mapInstance.setView([hit.lat, hit.lng], hit.isPoi ? 16 : 12, { animate: true });
        }
        needsRefresh = true;
      }
    }

    if (qParam) {
      applySmartSearch(qParam, { syncUrl: false });
      needsRefresh = false;
    }

    if (needsRefresh) {
      refreshView();
    }
    return true;
  }

  function formatPaiseInr(paise) {
    const val = Number(paise || 0) / 100;
    if (Number.isInteger(val)) return `₹${val.toLocaleString('en-IN')}`;
    return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function getPlanObject(code) {
    const c = String(code || appState.selectedPlan || 'monthly').toLowerCase();
    const list = Array.isArray(appState.pricing?.plans) ? appState.pricing.plans : [];
    const found = list.find((p) => p.planCode === c || p.id === c);
    if (found) return found;
    const defaults = {
      monthly: { planCode: 'monthly', name: 'Monthly', category: 'individual', originalPricePaise: 19900, sellingPricePaise: 19900, him25PricePaise: 9950, durationDays: 30, propertyLimit: 1, couponEligible: true },
      six_months: { planCode: 'six_months', name: '6 Months', category: 'individual', originalPricePaise: 119400, sellingPricePaise: 89900, him25PricePaise: 44950, durationDays: 180, propertyLimit: 1, couponEligible: true },
      annual: { planCode: 'annual', name: 'Annual', category: 'individual', originalPricePaise: 238800, sellingPricePaise: 149900, him25PricePaise: 74950, durationDays: 365, propertyLimit: 1, couponEligible: true },
      basic_business: { planCode: 'basic_business', name: 'Basic Business', category: 'professional', originalPricePaise: 749500, sellingPricePaise: 249900, him25PricePaise: 124950, durationDays: 365, propertyLimit: 5, couponEligible: true },
      professional: { planCode: 'professional', name: 'Professional', category: 'professional', originalPricePaise: 2248500, sellingPricePaise: 499900, him25PricePaise: 249950, durationDays: 365, propertyLimit: 15, couponEligible: true },
      business_plus: { planCode: 'business_plus', name: 'Business Plus', category: 'professional', originalPricePaise: 5996000, sellingPricePaise: 899900, him25PricePaise: 449950, durationDays: 365, propertyLimit: 40, couponEligible: true },
      free: { planCode: 'free', name: 'Free Listing', category: 'free', originalPricePaise: 0, sellingPricePaise: 0, him25PricePaise: 0, durationDays: 30, propertyLimit: Number(appState.pricing?.freePlanPropertyLimit ?? 1), couponEligible: false }
    };
    return defaults[c] || defaults.monthly;
  }

  function renderHomeLaunchBanner() {
    if (!dom.homeLaunchBanner) return;
    const c = appState.pricing?.campaign;
    if (!c || (c.bannerEnabled === false && !c.offerEnded)) {
      dom.homeLaunchBanner.classList.add('hidden');
      return;
    }
    dom.homeLaunchBanner.classList.remove('hidden');
    if (c.offerEnded) {
      dom.homeLaunchBanner.classList.add('is-ended');
      if (dom.homeLaunchPill) dom.homeLaunchPill.textContent = 'OFFER ENDED';
      if (dom.homeLaunchSlotsPill) {
        dom.homeLaunchSlotsPill.textContent = '25 / 25 launch offers claimed';
        dom.homeLaunchSlotsPill.classList.remove('hidden');
      }
      if (dom.homeLaunchTitle) dom.homeLaunchTitle.textContent = '🎉 HIMNIVAS LAUNCH OFFER FULLY CLAIMED!';
      if (dom.homeLaunchDesc) dom.homeLaunchDesc.textContent = 'Thank you to our first 25 property owners. Our regular pricing plans are now available.';
      if (dom.homeLaunchCtaGroup) {
        dom.homeLaunchCtaGroup.innerHTML = `<a href="./pricing.html" class="btn btn-secondary" style="text-decoration:none;">View Regular Plans</a>`;
      }
      return;
    }

    dom.homeLaunchBanner.classList.remove('is-ended');
    if (dom.homeLaunchPill) dom.homeLaunchPill.textContent = '🚀 HIMNIVAS LAUNCH OFFER · FIRST 25 PROPERTY OWNERS ONLY!';
    if (dom.homeLaunchSlotsPill) {
      dom.homeLaunchSlotsPill.textContent = c.manualPaused
        ? 'Offer currently paused'
        : `Only ${Number(c.remainingSlots)} of ${Number(c.maxUses)} launch offers remaining!`;
      dom.homeLaunchSlotsPill.classList.remove('hidden');
    }
    if (dom.homeLaunchTitle) dom.homeLaunchTitle.textContent = `Get EXTRA ${Number(c.discountPercent || 50)}% OFF on ANY paid listing package.`;
    if (dom.homeLaunchDesc) dom.homeLaunchDesc.textContent = 'List your PG, room, flat, hostel or rental property on HimNivas and get started with our exclusive launch offer.';
    if (dom.homeLaunchCtaGroup) {
      dom.homeLaunchCtaGroup.innerHTML = `
        <div class="launch-code-chip">
          <span>Use Coupon Code</span>
          <strong># ${escapeHtml(c.code || 'HIM25')}</strong>
        </div>
        <a href="./pricing.html?coupon=${encodeURIComponent(c.code || 'HIM25')}" class="btn-amber-pill" style="text-decoration:none;">CLAIM YOUR OFFER</a>
      `;
    }
  }

  // Shown beside the discount offer while the free plan is on and this owner still has a free slot
  function renderHomeFreeBanner() {
    if (!dom.homeFreeBanner) return;
    const p = appState.pricing || {};
    const plan = (p.plans || []).find((x) => x.planCode === 'free');
    const usage = p.ownerSlotUsage;
    const slotUsed = Boolean(usage && (usage.hasActiveSubscription || Number(usage.remainingSlots) <= 0));
    const show = Boolean(plan) && p.freePlanEnabled && Number(p.freePlanPropertyLimit) > 0 && !slotUsed;
    dom.homeFreeBanner.classList.toggle('hidden', !show);
  }

  function refreshPricingUI() {
    const p = appState.pricing || {};
    const c = p.campaign || null;
    const usage = p.ownerSlotUsage || null;

    renderHomeLaunchBanner();
    renderHomeFreeBanner();

    if (dom.btnGoAdmin) {
      dom.btnGoAdmin.classList.toggle('hidden', p.isFounderBypass !== true);
    }

    const hasUsableSubSlot = Boolean(
      usage &&
      (usage.hasActiveSubscription || usage.subscriptionStatus === 'paid_pending_approval') &&
      Number(usage.remainingSlots || 0) > 0
    );

    if (dom.ownerPlanSection) {
      dom.ownerPlanSection.classList.toggle('hidden', Boolean(appState.editingFullListingId) || p.listingFeeEnabled === false || p.isFounderBypass === true);
    }

    if (dom.ownerWizardSlotBanner) {
      if (hasUsableSubSlot) {
        dom.ownerWizardSlotBanner.classList.remove('hidden');
        dom.ownerWizardSlotBanner.innerHTML = `
          <strong>Active Plan Ready (${escapeHtml(usage.planName)}):</strong>
          ${Number(usage.usedSlots)} / ${Number(usage.propertyLimit)} properties used &middot;
          <strong>${Number(usage.remainingSlots)} remaining</strong>. Submitting this listing uses 1 slot (₹0 extra charge).
        `;
      } else {
        dom.ownerWizardSlotBanner.classList.add('hidden');
      }
    }

    if (dom.ownerWizardPlanWrap) {
      dom.ownerWizardPlanWrap.classList.toggle('hidden', hasUsableSubSlot);
    }
    if (dom.wizardCouponBox) {
      dom.wizardCouponBox.classList.toggle('hidden', hasUsableSubSlot || appState.selectedPlan === 'free' || Boolean(c?.offerEnded));
    }

    if (dom.ownerWizardPlanSelect) {
      if (!p.freePlanEnabled) {
        const freeOpt = dom.ownerWizardPlanSelect.querySelector('option[value="free"]');
        if (freeOpt) freeOpt.disabled = true;
      }
      if (dom.ownerWizardPlanSelect.value !== appState.selectedPlan) {
        dom.ownerWizardPlanSelect.value = appState.selectedPlan || 'monthly';
      }
    }

    const plan = getPlanObject(appState.selectedPlan);
    const couponValidForPlan = Boolean(appState.appliedCoupon && appState.appliedCoupon.valid && plan.couponEligible);
    const finalPaise = couponValidForPlan ? Number(plan.him25PricePaise) : Number(plan.sellingPricePaise);

    if (dom.onboardSelectedPlanStrip) {
      const hideStrip = Boolean(appState.editingFullListingId) || p.listingFeeEnabled === false || p.isFounderBypass === true;
      if (hideStrip) {
        dom.onboardSelectedPlanStrip.classList.add('hidden');
      } else if (hasUsableSubSlot) {
        dom.onboardSelectedPlanStrip.classList.remove('hidden');
        dom.onboardSelectedPlanStrip.innerHTML = `
          <div>
            <strong>Active Plan Ready (${escapeHtml(usage.planName)}):</strong>
            ${Number(usage.usedSlots)} / ${Number(usage.propertyLimit)} properties used &middot;
            <strong>${Number(usage.remainingSlots)} remaining</strong> (this listing uses 1 slot with ₹0 extra charge).
          </div>
          <a href="./pricing.html" style="font-weight:700;color:var(--pine-800);text-decoration:underline;white-space:nowrap;">View Plans</a>
        `;
      } else {
        dom.onboardSelectedPlanStrip.classList.remove('hidden');
        const multiNote = Number(plan.propertyLimit) > 1
          ? ` <span style="display:block;margin-top:4px;font-size:0.8rem;color:var(--pine-800);">Multi-property pack: pay <strong>once</strong> after Property #1 to unlock all <strong>${Number(plan.propertyLimit)}</strong> slots, then add your remaining <strong>${Number(plan.propertyLimit) - 1}</strong> properties at ₹0 from Owner Dashboard.</span>`
          : '';
        dom.onboardSelectedPlanStrip.innerHTML = `
          <div>
            <strong>Selected Package: ${escapeHtml(plan.name)}</strong>
            (${plan.planCode === 'free' ? `${Number(plan.propertyLimit)} property · Unlimited days · Admin approval` : `${Number(plan.durationDays)} days · Up to ${Number(plan.propertyLimit)} ${Number(plan.propertyLimit) === 1 ? 'property' : 'properties'}`}) &middot;
            Checkout at end: <strong>${plan.planCode === 'free' ? '₹0 (Free Listing)' : formatPaiseInr(finalPaise)}</strong>
            ${couponValidForPlan ? ` <span class="tag-pill" style="margin-left:4px;">${escapeHtml(appState.appliedCoupon.code)} -50% Applied</span>` : ''}${multiNote}
          </div>
          <a href="./pricing.html" style="font-weight:700;color:var(--pine-800);text-decoration:underline;white-space:nowrap;">Change Plan</a>
        `;
      }
    }

    if (dom.couponLiveHint) {
      if (c && c.offerEnded) {
        dom.couponLiveHint.textContent = 'All 25 launch offers have been claimed. Regular package pricing applies.';
      } else if (couponValidForPlan) {
        dom.couponLiveHint.innerHTML = `<strong style="color:#166534;">✓ ${escapeHtml(appState.appliedCoupon.code)} applied!</strong> Extra ${Number(appState.appliedCoupon.discountPercent || 50)}% OFF — Payable: <strong>${formatPaiseInr(finalPaise)}</strong> (${Number(c?.remainingSlots ?? 25)} of ${Number(c?.maxUses ?? 25)} left).`;
      } else if (c && c.isActive && Number(c.remainingSlots) > 0) {
        dom.couponLiveHint.innerHTML = `Launch Offer: Apply <strong>${escapeHtml(c.code || 'HIM25')}</strong> for EXTRA 50% OFF (${Number(c.remainingSlots)} of ${Number(c.maxUses)} launch offers remaining).`;
      } else if (c && c.manualPaused) {
        dom.couponLiveHint.textContent = 'This promotional offer is currently unavailable.';
      }
    }

    if (dom.btnClearCoupon) {
      dom.btnClearCoupon.classList.toggle('hidden', !appState.appliedCoupon);
    }

    if (dom.btnOwnerSubmit) {
      if (appState.editingFullListingId) {
        dom.btnOwnerSubmit.textContent = 'Save Property Changes';
      } else if (p.isFounderBypass === true) {
        dom.btnOwnerSubmit.textContent = 'Publish Starter Listing (Founder Free)';
      } else if (p.listingFeeEnabled === false) {
        dom.btnOwnerSubmit.textContent = 'Publish Listing Now';
      } else if (hasUsableSubSlot) {
        dom.btnOwnerSubmit.textContent = `Publish Property (Use ${usage.planName} Slot)`;
      } else if (plan.planCode === 'free') {
        dom.btnOwnerSubmit.textContent = 'Submit Free Listing (Admin Approval)';
      } else {
        dom.btnOwnerSubmit.textContent = `Proceed to Pay ${formatPaiseInr(finalPaise)} & Publish`;
      }
    }
  }

  async function refreshPricingConfig() {
    const cfg = await DataService.loadPricingConfig();
    if (cfg) {
      appState.pricing = { ...appState.pricing, ...cfg };
      if (cfg.sessionValid === false && isOwnerAuthenticated()) {
        const params = new URLSearchParams(window.location.search);
        const rawCat = (params.get('category') || '').trim();
        if (PROPERTY_CATEGORIES[rawCat]) setPendingAuthCategory(rawCat);
        else if (appState.selectedCategory) setPendingAuthCategory(appState.selectedCategory);

        const wasProtected =
          appState.activeTab === 'dashboard' ||
          appState.activeTab === 'onboard' ||
          params.get('tab') === 'onboard';

        DataService.logoutUser();
        DataService.loginUser({ name: 'HimNivas Guest', phone: 'guest' });
        lockWizardForUnauthenticated();
        syncBrowserUrlForTab();

        if (wasProtected) {
          showToast('Your mobile session expired. Please sign in again.', 'info');
          openLoginModal();
        }
      }
      refreshPricingUI();
    }
    return cfg;
  }

  function closeOwnerPaymentModal() {
    appState.pendingListingDraft = null;
    appState.renewListingTarget = null;
    appState.paymentMode = 'create';
    if (dom.ownerPaymentModal) dom.ownerPaymentModal.classList.add('hidden');
  }

  // A property renews on the package it is already on; free and older listings renew monthly.
  function getRenewPlan(item) {
    const known = (appState.ownerDashboard.listings || []).find((l) => l.id === item?.id) || item;
    const code = String(known?.listingPlan || '');
    const paid = ['monthly', 'six_months', 'annual', 'basic_business', 'professional', 'business_plus'];
    return getPlanObject(paid.includes(code) ? code : 'monthly');
  }

  const PAYMENT_PENDING_MESSAGE = 'We have not received confirmation of this payment yet. If you have paid, please do not pay again: your plan starts automatically once the bank confirms it.';

  function refreshPaymentModalSummary() {
    const isRenew = appState.paymentMode === 'renew' && appState.renewListingTarget;
    const p = appState.pricing || {};
    const c = p.campaign || null;
    const plan = isRenew
      ? getRenewPlan(appState.renewListingTarget)
      : getPlanObject(dom.modalPlanSelect?.value || appState.selectedPlan || 'monthly');
    const couponValid = Boolean(appState.appliedCoupon && appState.appliedCoupon.valid && plan.couponEligible && !isRenew);
    const regularPaise = Number(plan.sellingPricePaise);
    const finalPaise = couponValid ? Number(plan.him25PricePaise) : regularPaise;
    const discountPaise = regularPaise - finalPaise;

    if (dom.paymentPlanLabel) {
      dom.paymentPlanLabel.textContent = isRenew
        ? `${plan.name} Renewal · ${plan.durationDays} Days${Number(plan.propertyLimit) > 1 ? ' · Renews every property on this package' : ''}`
        : `${plan.name} Package · ${plan.durationDays} Days · Up to ${plan.propertyLimit} ${plan.propertyLimit === 1 ? 'property' : 'properties'}`;
    }
    if (dom.paymentPlanTitle) {
      dom.paymentPlanTitle.textContent = couponValid
        ? `${plan.name} (${appState.appliedCoupon.code} Applied: -50%)`
        : `${plan.name} (${formatPaiseInr(regularPaise)})`;
    }
    if (dom.paymentDiscountBreakdown) {
      dom.paymentDiscountBreakdown.textContent = couponValid
        ? `Regular ${formatPaiseInr(regularPaise)} − Discount ${formatPaiseInr(discountPaise)} = ${formatPaiseInr(finalPaise)}`
        : (Number(plan.originalPricePaise) > regularPaise ? `Reference ₹${(plan.originalPricePaise / 100).toLocaleString('en-IN')} · ${plan.discountBadgeText || ''}` : '');
    }
    if (dom.paymentAmountTag) {
      dom.paymentAmountTag.textContent = formatPaiseInr(finalPaise);
    }
    if (dom.btnRazorpayPay) {
      const rzpLabel = `Pay ${formatPaiseInr(finalPaise)} Instantly (UPI / QR / Card)`;
      dom.btnRazorpayPay.textContent = rzpLabel;
      dom.btnRazorpayPay.dataset.defaultLabel = rzpLabel;
    }
    if (dom.btnModalClearCoupon) {
      dom.btnModalClearCoupon.classList.toggle('hidden', !appState.appliedCoupon);
    }
    if (dom.modalCouponBox) {
      dom.modalCouponBox.classList.toggle('hidden', isRenew || Boolean(c?.offerEnded));
    }
    if (dom.modalCouponStatus && !isRenew) {
      if (couponValid) {
        dom.modalCouponStatus.innerHTML = `<strong style="color:#166534;">HIM25 applied! Extra 50% OFF — Payable ${formatPaiseInr(finalPaise)}.</strong>`;
      } else if (c && c.isActive && Number(c.remainingSlots) > 0) {
        dom.modalCouponStatus.textContent = `Enter HIM25 for extra 50% OFF (${c.remainingSlots} of ${c.maxUses} launch offers remaining).`;
      }
    }
    refreshPaymentUpiDetails(finalPaise);
  }

  // The UPI link, QR code and instructions must always ask for the amount shown above them
  function refreshPaymentUpiDetails(finalPaise) {
    const p = appState.pricing || {};
    const isRenew = appState.paymentMode === 'renew' && appState.renewListingTarget;
    const draft = isRenew ? appState.renewListingTarget : appState.pendingListingDraft;
    const amountInr = (finalPaise / 100).toFixed(2);
    const upiId = (p.upiId || '').trim();
    const payee = (p.upiPayeeName || 'HimNivas').trim();
    if (upiId) {
      const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee)}&am=${amountInr}&cu=INR&tn=${encodeURIComponent((isRenew ? 'HimNivas Renew ' : 'HimNivas Plan ') + String(draft?.title || '').slice(0, 22))}`;
      dom.paymentUpiInstructions.innerHTML = `Pay <strong>${formatPaiseInr(finalPaise)}</strong> to UPI ID: <code>${escapeHtml(upiId)}</code> (${escapeHtml(payee)}), then enter your 12-digit UTR number below.`;
      if (dom.btnUpiDeepLink) {
        dom.btnUpiDeepLink.href = upiUrl;
        dom.btnUpiDeepLink.classList.remove('hidden');
      }
      if (dom.btnCopyUpiId) dom.btnCopyUpiId.classList.remove('hidden');
      if (dom.paymentUpiQrWrap && dom.paymentUpiQr && typeof window.qrcode === 'function') {
        try {
          const qr = window.qrcode(0, 'M');
          qr.addData(upiUrl);
          qr.make();
          dom.paymentUpiQr.innerHTML = qr.createSvgTag(4, 2);
          dom.paymentUpiQrWrap.classList.remove('hidden');
        } catch {
          dom.paymentUpiQrWrap.classList.add('hidden');
        }
      } else if (dom.paymentUpiQrWrap) {
        dom.paymentUpiQrWrap.classList.add('hidden');
      }
    } else {
      dom.paymentUpiInstructions.innerHTML = `Complete instant payment above via Cashfree or contact <code>himnivas@gmail.com</code>.`;
      if (dom.btnUpiDeepLink) dom.btnUpiDeepLink.classList.add('hidden');
      if (dom.btnCopyUpiId) dom.btnCopyUpiId.classList.add('hidden');
      if (dom.paymentUpiQrWrap) dom.paymentUpiQrWrap.classList.add('hidden');
    }
  }

  function openOwnerPaymentModal(mode = 'create', renewListing = null) {
    const isRenew = mode === 'renew' && renewListing;
    const draft = isRenew ? renewListing : appState.pendingListingDraft;
    if (!draft || !dom.ownerPaymentModal) return;

    appState.paymentMode = isRenew ? 'renew' : 'create';
    appState.renewListingTarget = isRenew ? renewListing : null;

    const p = appState.pricing || {};
    if (appState.selectedPlan === 'free') appState.selectedPlan = 'monthly';
    if (dom.modalPlanSelectWrap) dom.modalPlanSelectWrap.classList.toggle('hidden', isRenew);
    if (dom.modalPlanSelect && !isRenew) {
      dom.modalPlanSelect.value = appState.selectedPlan || 'monthly';
    }

    dom.paymentModalSubtitle.textContent = `${draft.title} · ${draft.area}`;
    if (dom.modalCouponInput) dom.modalCouponInput.value = appState.appliedCoupon?.code || '';
    if (dom.paymentUtrInput) dom.paymentUtrInput.value = '';
    if (dom.paymentFormError) dom.paymentFormError.classList.add('hidden');
    if (dom.paymentRzpError) dom.paymentRzpError.classList.add('hidden');

    refreshPaymentModalSummary();
    if (dom.btnSubmitPaymentUtr) {
      dom.btnSubmitPaymentUtr.textContent = isRenew ? 'Submit Renewal UTR' : 'Submit UTR & Send Request';
    }

    const hasCashfree = (p.paymentGateway || 'cashfree') === 'cashfree' || Boolean(p.razorpayKeyId);
    if (dom.paymentRazorpayPrimary) {
      dom.paymentRazorpayPrimary.classList.toggle('hidden', !hasCashfree);
    }
    if (dom.paymentManualUpiDetails) {
      dom.paymentManualUpiDetails.open = !hasCashfree;
    }
    if (dom.btnRazorpayPay) {
      dom.btnRazorpayPay.classList.toggle('hidden', !hasCashfree);
      dom.btnRazorpayPay.disabled = false;
    }
    if (dom.paymentRzpModeHint) {
      const isSandboxMode = (p.cashfreeMode || 'sandbox') === 'sandbox';
      if (isSandboxMode) {
        dom.paymentRzpModeHint.innerHTML = '<strong>Sandbox Test Mode:</strong> Cashfree test checkout is active — no real payment will be debited.';
        dom.paymentRzpModeHint.classList.remove('hidden');
      } else {
        dom.paymentRzpModeHint.classList.add('hidden');
      }
    }

    dom.ownerPaymentModal.classList.remove('hidden');
  }

  const WIZARD_STEP_TITLES = {
    1: 'Category & Details',
    2: 'Pricing & Availability',
    3: 'Location & Map',
    4: 'Photos & Amenities',
    5: 'Owner Details & Plan',
    6: 'Review & Publish'
  };

  function getTodayIsoDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function clearStepFieldErrors(stepEl) {
    if (!stepEl) return;
    stepEl.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
      el.classList.add('hidden');
    });
    stepEl.querySelectorAll('.is-invalid-input').forEach((el) => {
      el.classList.remove('is-invalid-input');
    });
  }

  function setFieldError(errId, inputEl, msg) {
    const errEl = document.getElementById(errId);
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }
    if (inputEl) {
      inputEl.classList.add('is-invalid-input');
    }
  }

  function updateDescriptionCounter() {
    if (!dom.ownerDescription || !dom.descriptionCharCount) return;
    const len = dom.ownerDescription.value.length;
    dom.descriptionCharCount.textContent = `${len} / 1000`;
    dom.descriptionCharCount.classList.toggle('is-good', len >= 20 && len <= 900);
    dom.descriptionCharCount.classList.toggle('is-warn', len > 900);
  }

  function renderOwnerAmenitiesGrid(catKey, existingAmenities = null) {
    if (!dom.ownerAmenitiesContainer) return;
    const prevChecked = existingAmenities || readOwnerAmenities();
    const cfg = PROPERTY_CATEGORIES[catKey] || PROPERTY_CATEGORIES.pg;
    const recSet = new Set(cfg.recommendedAmenities || []);
    const recommended = AMENITIES_CATALOG.filter((a) => recSet.has(a.key));
    const additional = AMENITIES_CATALOG.filter((a) => !recSet.has(a.key));

    const defaultChecked = new Set(['wifi', 'geyser', 'heaterAllowed', 'electricity', 'waterSupply']);
    const isChecked = (key) => {
      if (prevChecked && typeof prevChecked[key] === 'boolean') return prevChecked[key];
      return defaultChecked.has(key);
    };

    const renderGroup = (list) =>
      `<div class="amenities-icon-grid">${list
        .map(
          (a) => `
          <label class="amenity-icon-card">
            <span class="am-svg" aria-hidden="true">${a.icon}</span>
            <span>${escapeHtml(a.label)}</span>
            <input type="checkbox" data-amenity-key="${escapeHtml(a.key)}" ${isChecked(a.key) ? 'checked' : ''} />
          </label>
        `
        )
        .join('')}</div>`;

    if (dom.amenitiesHeading) {
      dom.amenitiesHeading.textContent = `Amenities & Facilities for ${cfg.label}`;
    }

    dom.ownerAmenitiesContainer.innerHTML = `
      <div class="amenities-group-label">Recommended for ${escapeHtml(cfg.label)}</div>
      ${renderGroup(recommended)}
      ${additional.length ? `<div class="amenities-group-label" style="margin-top:16px;">Additional Amenities</div>${renderGroup(additional)}` : ''}
    `;
  }

  function readOwnerAmenities() {
    const out = { geyser: true, mess: false, wifi: true, heaterAllowed: true };
    if (!dom.ownerAmenitiesContainer) return out;
    const boxes = dom.ownerAmenitiesContainer.querySelectorAll('input[data-amenity-key]');
    if (!boxes.length) return null;
    boxes.forEach((box) => {
      out[box.dataset.amenityKey] = box.checked;
    });
    return out;
  }

  function renderCategorySpecificFields(catKey, details = {}, listing = {}) {
    if (!dom.categorySpecificFields) return;
    const d = details || {};
    const genderVal = listing.gender || d.gender || (catKey === 'homestay' || catKey === 'hotel' || catKey === 'flat' || catKey === 'independent_house' ? 'Co-ed / Any' : 'Boys');
    const genderOptions = (labels) =>
      labels
        .map(([val, lbl]) => `<option value="${escapeHtml(val)}" ${genderVal === val ? 'selected' : ''}>${escapeHtml(lbl)}</option>`)
        .join('');

    const selectOpts = (opts, cur) =>
      opts
        .map(([val, lbl]) => `<option value="${escapeHtml(val)}" ${String(cur) === String(val) ? 'selected' : ''}>${escapeHtml(lbl)}</option>`)
        .join('');

    let html = '';
    if (catKey === 'individual_room') {
      html = `
        <div class="form-field">
          <label for="cat-room-sharing" class="field-label">Room Type *</label>
          <select id="cat-room-sharing" class="select-input" required>
            ${selectOpts([['Single', 'Single Room'], ['Double', 'Double Sharing'], ['Triple Sharing', 'Triple Sharing']], d.roomSharingType || 'Single')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-furnishing" class="field-label">Furnishing Status *</label>
          <select id="cat-furnishing" class="select-input" required>
            ${selectOpts([['Fully Furnished', 'Fully Furnished'], ['Semi-Furnished', 'Semi-Furnished'], ['Unfurnished', 'Unfurnished']], d.furnishingStatus || 'Semi-Furnished')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-attached-bath" class="field-label">Attached Bathroom *</label>
          <select id="cat-attached-bath" class="select-input" required>
            ${selectOpts([['Yes', 'Yes — Attached Bathroom'], ['No', 'No — Shared / Common Bathroom']], d.attachedBathroom || 'Yes')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-avail-rooms" class="field-label">Available Rooms *</label>
          <input type="number" id="cat-avail-rooms" class="text-input" min="0" max="100" value="${escapeHtml(d.availableRooms ?? listing.vacantBeds ?? 1)}" required />
        </div>
        <div class="form-field">
          <label for="cat-kitchen-access" class="field-label">Kitchen Access *</label>
          <select id="cat-kitchen-access" class="select-input" required>
            ${selectOpts([['Shared Kitchen', 'Shared Kitchen'], ['Private Kitchen', 'Private Kitchen'], ['No Kitchen', 'No Kitchen Access']], d.kitchenAccess || 'Shared Kitchen')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-gender" class="field-label">Allowed For *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Boys', 'Boys'], ['Girls', 'Girls'], ['Co-ed / Any', 'Co-ed / Any']])}
          </select>
        </div>
      `;
    } else if (catKey === 'pg') {
      const selectedSharing = Array.isArray(d.roomSharingOptions) ? d.roomSharingOptions : ['Single', 'Double'];
      html = `
        <div class="form-field">
          <label for="cat-gender" class="field-label">PG Category (Boys / Girls / Co-ed) *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Boys', 'Boys PG'], ['Girls', 'Girls PG'], ['Co-ed / Any', 'Co-ed PG']])}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-food-avail" class="field-label">Food Availability *</label>
          <select id="cat-food-avail" class="select-input" required>
            ${selectOpts([['Included in Rent', 'Included in Rent'], ['Optional Extra', 'Optional (Extra Charge)'], ['Not Available', 'Not Available']], d.foodAvailability || 'Included in Rent')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-total-capacity" class="field-label">Total Capacity (Total Beds) *</label>
          <input type="number" id="cat-total-capacity" class="text-input" min="1" max="500" value="${escapeHtml(d.totalCapacity ?? listing.totalUnits ?? 10)}" required />
        </div>
        <div class="form-field">
          <label for="cat-avail-beds" class="field-label">Currently Available Beds *</label>
          <input type="number" id="cat-avail-beds" class="text-input" min="0" max="500" value="${escapeHtml(d.availableBeds ?? listing.vacantBeds ?? 2)}" required />
        </div>
        <div class="form-field">
          <label for="cat-mess-facilities" class="field-label">Mess Facilities *</label>
          <select id="cat-mess-facilities" class="select-input" required>
            ${selectOpts([['Veg Only', 'Veg Mess Only'], ['Veg & Non-Veg', 'Veg & Non-Veg'], ['Home-Cooked', 'Home-Cooked Meals'], ['Tiffin Service', 'Tiffin Service'], ['None', 'No Mess']], d.messFacilities || 'Veg Only')}
          </select>
        </div>
        <div class="form-field">
          <span class="field-label">Room Sharing Options *</span>
          <div class="multi-chip-grid" id="cat-sharing-options">
            ${['Single', 'Double', 'Triple', '4-Sharing']
              .map(
                (opt) => `
              <label class="multi-chip">
                <input type="checkbox" value="${escapeHtml(opt)}" ${selectedSharing.includes(opt) ? 'checked' : ''} />
                <span>${escapeHtml(opt)}</span>
              </label>
            `
              )
              .join('')}
          </div>
        </div>
        <div class="form-field form-field-full">
          <label for="cat-pg-rules" class="field-label">PG Rules &amp; Gate Timing *</label>
          <input type="text" id="cat-pg-rules" class="text-input" maxlength="140" placeholder="e.g. 9:30 PM gate closing, visitors in lobby only, room heater allowed" value="${escapeHtml(d.pgRules || listing.gateRule || '9:30 PM Gate · Room heater allowed')}" required />
        </div>
      `;
    } else if (catKey === 'hostel') {
      html = `
        <div class="form-field">
          <label for="cat-gender" class="field-label">Hostel For (Boys / Girls / Co-ed) *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Boys', 'Boys Hostel'], ['Girls', 'Girls Hostel'], ['Co-ed / Any', 'Co-ed Hostel']])}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-resident-type" class="field-label">Resident Type *</label>
          <select id="cat-resident-type" class="select-input" required>
            ${selectOpts([['Students & Working Professionals', 'Both Students & Working Professionals'], ['Students Only', 'Students Only'], ['Working Professionals', 'Working Professionals']], d.residentType || 'Students & Working Professionals')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-total-capacity" class="field-label">Total Beds *</label>
          <input type="number" id="cat-total-capacity" class="text-input" min="1" max="500" value="${escapeHtml(d.totalBeds ?? listing.totalUnits ?? 20)}" required />
        </div>
        <div class="form-field">
          <label for="cat-avail-beds" class="field-label">Available Beds *</label>
          <input type="number" id="cat-avail-beds" class="text-input" min="0" max="500" value="${escapeHtml(d.availableBeds ?? listing.vacantBeds ?? 4)}" required />
        </div>
        <div class="form-field">
          <label for="cat-dorm-capacity" class="field-label">Dormitory Capacity *</label>
          <input type="text" id="cat-dorm-capacity" class="text-input" maxlength="40" placeholder="e.g. 6 beds per dorm / 4 dorms" value="${escapeHtml(d.dormitoryCapacity || '6 beds per dorm')}" required />
        </div>
        <div class="form-field">
          <label for="cat-stay-options" class="field-label">Accommodation Options *</label>
          <select id="cat-stay-options" class="select-input" required>
            ${selectOpts([['Monthly & Daily', 'Both Daily & Monthly'], ['Monthly Only', 'Monthly Only'], ['Daily Only', 'Daily Only']], d.stayOptions || 'Monthly & Daily')}
          </select>
        </div>
      `;
    } else if (catKey === 'flat') {
      html = `
        <div class="form-field">
          <label for="cat-bhk" class="field-label">BHK Configuration *</label>
          <select id="cat-bhk" class="select-input" required>
            ${selectOpts([['1RK', '1RK / Studio'], ['1BHK', '1BHK'], ['2BHK', '2BHK'], ['3BHK', '3BHK'], ['4BHK+', '4BHK+']], d.bhkConfig || '1BHK')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-builtup-area" class="field-label">Built-up Area (sq. ft.) *</label>
          <input type="number" id="cat-builtup-area" class="text-input" min="100" max="20000" value="${escapeHtml(d.builtUpArea || 650)}" required />
        </div>
        <div class="form-field">
          <label for="cat-bedrooms" class="field-label">Bedrooms *</label>
          <input type="number" id="cat-bedrooms" class="text-input" min="0" max="15" value="${escapeHtml(d.bedrooms ?? 1)}" required />
        </div>
        <div class="form-field">
          <label for="cat-bathrooms" class="field-label">Bathrooms *</label>
          <input type="number" id="cat-bathrooms" class="text-input" min="1" max="15" value="${escapeHtml(d.bathrooms ?? 1)}" required />
        </div>
        <div class="form-field">
          <label for="cat-balconies" class="field-label">Balconies *</label>
          <input type="number" id="cat-balconies" class="text-input" min="0" max="10" value="${escapeHtml(d.balconies ?? 1)}" required />
        </div>
        <div class="form-field">
          <label for="cat-floor-number" class="field-label">Floor Number *</label>
          <input type="text" id="cat-floor-number" class="text-input" maxlength="20" placeholder="e.g. 2 or Ground" value="${escapeHtml(d.floorNumber ?? '1')}" required />
        </div>
        <div class="form-field">
          <label for="cat-total-floors" class="field-label">Total Floors *</label>
          <input type="number" id="cat-total-floors" class="text-input" min="1" max="40" value="${escapeHtml(d.totalFloors ?? 3)}" required />
        </div>
        <div class="form-field">
          <label for="cat-furnishing" class="field-label">Furnishing Status *</label>
          <select id="cat-furnishing" class="select-input" required>
            ${selectOpts([['Semi-Furnished', 'Semi-Furnished'], ['Fully Furnished', 'Fully Furnished'], ['Unfurnished', 'Unfurnished']], d.furnishingStatus || 'Semi-Furnished')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-parking" class="field-label">Parking Availability *</label>
          <select id="cat-parking" class="select-input" required>
            ${selectOpts([['Two-Wheeler & Car', 'Two-Wheeler & Car'], ['Two-Wheeler Only', 'Two-Wheeler Only'], ['Car Parking', 'Car Parking'], ['None', 'No Parking']], d.parkingAvailability || 'Two-Wheeler Only')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-gender" class="field-label">Suitable For *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Co-ed / Any', 'Family / Students / Any'], ['Boys', 'Boys Only'], ['Girls', 'Girls Only']])}
          </select>
        </div>
      `;
    } else if (catKey === 'independent_house') {
      html = `
        <div class="form-field">
          <label for="cat-bhk" class="field-label">BHK Configuration *</label>
          <select id="cat-bhk" class="select-input" required>
            ${selectOpts([['1BHK', '1BHK'], ['2BHK', '2BHK'], ['3BHK', '3BHK'], ['4BHK+', '4BHK+']], d.bhkConfig || '2BHK')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-builtup-area" class="field-label">Built-up Area (sq. ft.) *</label>
          <input type="number" id="cat-builtup-area" class="text-input" min="150" max="50000" value="${escapeHtml(d.builtUpArea || 1200)}" required />
        </div>
        <div class="form-field">
          <label for="cat-bedrooms" class="field-label">Bedrooms *</label>
          <input type="number" id="cat-bedrooms" class="text-input" min="1" max="20" value="${escapeHtml(d.bedrooms ?? 2)}" required />
        </div>
        <div class="form-field">
          <label for="cat-bathrooms" class="field-label">Bathrooms *</label>
          <input type="number" id="cat-bathrooms" class="text-input" min="1" max="20" value="${escapeHtml(d.bathrooms ?? 2)}" required />
        </div>
        <div class="form-field">
          <label for="cat-total-floors" class="field-label">Total Floors *</label>
          <input type="number" id="cat-total-floors" class="text-input" min="1" max="15" value="${escapeHtml(d.totalFloors ?? 2)}" required />
        </div>
        <div class="form-field">
          <label for="cat-furnishing" class="field-label">Furnishing Status *</label>
          <select id="cat-furnishing" class="select-input" required>
            ${selectOpts([['Semi-Furnished', 'Semi-Furnished'], ['Fully Furnished', 'Fully Furnished'], ['Unfurnished', 'Unfurnished']], d.furnishingStatus || 'Semi-Furnished')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-garden-terrace" class="field-label">Garden / Terrace *</label>
          <select id="cat-garden-terrace" class="select-input" required>
            ${selectOpts([['Both Garden & Terrace', 'Both Garden & Terrace'], ['Private Garden', 'Private Garden'], ['Terrace Access', 'Terrace Access'], ['None', 'None']], d.gardenTerrace || 'Terrace Access')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-parking" class="field-label">Parking *</label>
          <select id="cat-parking" class="select-input" required>
            ${selectOpts([['Two-Wheeler & Car', 'Two-Wheeler & Car'], ['Car Parking', 'Car Parking'], ['Two-Wheeler Only', 'Two-Wheeler Only'], ['None', 'No Parking']], d.parkingAvailability || 'Two-Wheeler & Car')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-gender" class="field-label">Suitable For *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Co-ed / Any', 'Family / Students / Any'], ['Boys', 'Boys Only'], ['Girls', 'Girls Only']])}
          </select>
        </div>
      `;
    } else if (catKey === 'homestay') {
      const selectedFacilities = Array.isArray(d.availableFacilities)
        ? d.availableFacilities
        : ['Mountain View', 'Home-Cooked Meals', 'Room Heater'];
      html = `
        <div class="form-field">
          <label for="cat-num-rooms" class="field-label">Number of Rooms *</label>
          <input type="number" id="cat-num-rooms" class="text-input" min="1" max="100" value="${escapeHtml(d.numberOfRooms ?? listing.totalUnits ?? 4)}" required />
        </div>
        <div class="form-field">
          <label for="cat-guest-capacity" class="field-label">Total Guest Capacity *</label>
          <input type="number" id="cat-guest-capacity" class="text-input" min="1" max="200" value="${escapeHtml(d.guestCapacity ?? 8)}" required />
        </div>
        <div class="form-field">
          <label for="cat-accomm-mode" class="field-label">Private / Shared Accommodation *</label>
          <select id="cat-accomm-mode" class="select-input" required>
            ${selectOpts([['Private Rooms', 'Private Rooms'], ['Entire Private Stay', 'Entire Private Stay'], ['Shared & Private Rooms', 'Shared & Private Rooms']], d.accommodationMode || 'Private Rooms')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-gender" class="field-label">Guests Allowed *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Co-ed / Any', 'Families / Couples / Solo / Any'], ['Girls', 'Women / Girls Only'], ['Boys', 'Men / Boys Only']])}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-checkin" class="field-label">Check-in Timing *</label>
          <input type="text" id="cat-checkin" class="text-input" maxlength="30" placeholder="e.g. 12:00 PM" value="${escapeHtml(d.checkInTime || '12:00 PM')}" required />
        </div>
        <div class="form-field">
          <label for="cat-checkout" class="field-label">Check-out Timing *</label>
          <input type="text" id="cat-checkout" class="text-input" maxlength="30" placeholder="e.g. 11:00 AM" value="${escapeHtml(d.checkOutTime || '11:00 AM')}" required />
        </div>
        <div class="form-field form-field-full">
          <span class="field-label">Available Homestay Facilities</span>
          <div class="multi-chip-grid" id="cat-homestay-facilities">
            ${['Mountain View', 'Home-Cooked Meals', 'Bonfire', 'Room Heater', 'Kitchenette', 'Workation Desk', 'Caretaker on Site']
              .map(
                (opt) => `
              <label class="multi-chip">
                <input type="checkbox" value="${escapeHtml(opt)}" ${selectedFacilities.includes(opt) ? 'checked' : ''} />
                <span>${escapeHtml(opt)}</span>
              </label>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (catKey === 'hotel') {
      const chips = (id, options, chosen) => `
          <div class="multi-chip-grid" id="${id}">
            ${options
              .map(
                (opt) => `
              <label class="multi-chip">
                <input type="checkbox" value="${escapeHtml(opt)}" ${Array.isArray(chosen) && chosen.includes(opt) ? 'checked' : ''} />
                <span>${escapeHtml(opt)}</span>
              </label>
            `
              )
              .join('')}
          </div>`;
      html = `
        <div class="form-field">
          <label for="cat-num-rooms" class="field-label">Number of Rooms *</label>
          <input type="number" id="cat-num-rooms" class="text-input" min="1" max="500" value="${escapeHtml(d.numberOfRooms ?? listing.totalUnits ?? 10)}" required />
        </div>
        <div class="form-field">
          <label for="cat-guest-capacity" class="field-label">Total Guest Capacity *</label>
          <input type="number" id="cat-guest-capacity" class="text-input" min="1" max="1500" value="${escapeHtml(d.guestCapacity ?? 20)}" required />
        </div>
        <div class="form-field">
          <label for="cat-hotel-class" class="field-label">Hotel Category *</label>
          <select id="cat-hotel-class" class="select-input" required>
            ${selectOpts([['Not Star Rated', 'Not Star Rated'], ['1 Star', '1 Star'], ['2 Star', '2 Star'], ['3 Star', '3 Star'], ['4 Star', '4 Star'], ['5 Star', '5 Star']], d.hotelClass || 'Not Star Rated')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-meal-plan" class="field-label">Meal Plan *</label>
          <select id="cat-meal-plan" class="select-input" required>
            ${selectOpts([['Room Only', 'Room Only'], ['Breakfast Included', 'Breakfast Included'], ['Breakfast & Dinner Included', 'Breakfast & Dinner Included'], ['All Meals Included', 'All Meals Included']], d.mealPlan || 'Room Only')}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-gender" class="field-label">Guests Allowed *</label>
          <select id="cat-gender" class="select-input" required>
            ${genderOptions([['Co-ed / Any', 'Families / Couples / Solo / Any'], ['Girls', 'Women / Girls Only'], ['Boys', 'Men / Boys Only']])}
          </select>
        </div>
        <div class="form-field">
          <label for="cat-checkin" class="field-label">Check-in Timing *</label>
          <input type="text" id="cat-checkin" class="text-input" maxlength="30" placeholder="e.g. 12:00 PM" value="${escapeHtml(d.checkInTime || '12:00 PM')}" required />
        </div>
        <div class="form-field">
          <label for="cat-checkout" class="field-label">Check-out Timing *</label>
          <input type="text" id="cat-checkout" class="text-input" maxlength="30" placeholder="e.g. 11:00 AM" value="${escapeHtml(d.checkOutTime || '11:00 AM')}" required />
        </div>
        <div class="form-field form-field-full">
          <span class="field-label">Room Types Available</span>
          ${chips('cat-hotel-room-types', ['Standard Room', 'Deluxe Room', 'Super Deluxe Room', 'Family Room', 'Suite', 'Dormitory'], d.hotelRoomTypes || ['Standard Room'])}
        </div>
        <div class="form-field form-field-full">
          <span class="field-label">Available Hotel Facilities</span>
          ${chips('cat-hotel-facilities', ['Restaurant', 'Room Service', '24x7 Front Desk', 'AC Rooms', 'Mountain View', 'Swimming Pool', 'Banquet / Conference Hall', 'Travel Desk'], d.availableFacilities)}
        </div>
      `;
    }

    dom.categorySpecificFields.innerHTML = html;

    // Live sync capacity/beds/rules from Step 1 into Step 2 defaults
    const syncCap = (id, targetEl, syncInitial = false) => {
      const el = document.getElementById(id);
      if (el && targetEl) {
        if (syncInitial && el.value !== '') targetEl.value = el.value;
        el.addEventListener('input', () => {
          if (el.value !== '') targetEl.value = el.value;
        });
      }
    };
    const isFreshSelect = !appState.editingFullListingId && !listing.id;
    syncCap('cat-total-capacity', dom.ownerTotalUnits, isFreshSelect);
    syncCap('cat-avail-beds', dom.ownerBeds, isFreshSelect);
    syncCap('cat-avail-rooms', dom.ownerBeds, isFreshSelect);
    syncCap('cat-num-rooms', dom.ownerTotalUnits, isFreshSelect);

    const pgRulesEl = document.getElementById('cat-pg-rules');
    if (pgRulesEl && dom.ownerGateRule) {
      pgRulesEl.addEventListener('input', () => {
        if (pgRulesEl.value.trim()) dom.ownerGateRule.value = pgRulesEl.value.trim();
      });
    }
    const checkInEl = document.getElementById('cat-checkin');
    const checkOutEl = document.getElementById('cat-checkout');
    const syncTimings = () => {
      if (checkInEl && checkOutEl && dom.ownerGateRule) {
        dom.ownerGateRule.value = `Check-in ${checkInEl.value.trim() || '12:00 PM'} · Check-out ${checkOutEl.value.trim() || '11:00 AM'}`;
      }
    };
    if (checkInEl) checkInEl.addEventListener('input', syncTimings);
    if (checkOutEl) checkOutEl.addEventListener('input', syncTimings);
  }

  function selectPropertyCategory(catKey, details = {}, listing = {}, skipResetAmenities = false) {
    const cfg = PROPERTY_CATEGORIES[catKey];
    if (!cfg) return false;
    if (!isOwnerAuthenticated()) {
      requireAuthForListingForm(catKey);
      return false;
    }
    appState.selectedCategory = catKey;

    if (dom.propertyCategoryGrid) {
      dom.propertyCategoryGrid.querySelectorAll('.category-card').forEach((card) => {
        const active = card.dataset.category === catKey;
        card.classList.toggle('selected', active);
        card.setAttribute('aria-checked', String(active));
      });
    }
    if (dom.categoryEmptyPrompt) dom.categoryEmptyPrompt.classList.add('hidden');
    if (dom.dynamicCategoryFormWrap) dom.dynamicCategoryFormWrap.classList.remove('hidden');
    if (dom.selectedCategoryBadge) dom.selectedCategoryBadge.textContent = cfg.badge;
    if (dom.dynamicFormSubtitle) dom.dynamicFormSubtitle.textContent = `${cfg.label} Details`;
    if (dom.labelOwnerTitle) dom.labelOwnerTitle.textContent = cfg.titleLabel;
    if (dom.ownerPgName) dom.ownerPgName.placeholder = cfg.titlePlaceholder;
    if (dom.ownerDescription) dom.ownerDescription.placeholder = cfg.descPlaceholder;
    if (dom.labelOwnerRent) dom.labelOwnerRent.textContent = cfg.priceLabel;
    if (dom.labelTotalUnits) dom.labelTotalUnits.textContent = cfg.totalUnitsLabel;
    if (dom.labelAvailableUnits) dom.labelAvailableUnits.textContent = cfg.availUnitsLabel;

    if (!appState.editingFullListingId && !listing.id) {
      if (dom.ownerGateRule) dom.ownerGateRule.value = cfg.defaultGateRule;
      if ((catKey === 'homestay' || catKey === 'hotel') && dom.ownerMinStay) dom.ownerMinStay.value = '1 Night';
      else if ((catKey === 'flat' || catKey === 'independent_house') && dom.ownerMinStay) dom.ownerMinStay.value = '6 Months';
      else if (dom.ownerMinStay) dom.ownerMinStay.value = '1 Month';
    }

    renderCategorySpecificFields(catKey, details, listing);
    renderOwnerAmenitiesGrid(catKey, skipResetAmenities ? listing.amenities : null);
    const errCat = document.getElementById('err-category');
    if (errCat) errCat.classList.add('hidden');
    return true;
  }

  function readCategorySpecificFields(catKey) {
    const val = (id, fallback = '') => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : fallback;
    };
    const num = (id, fallback = 0) => {
      const el = document.getElementById(id);
      const n = el ? parseInt(el.value, 10) : NaN;
      return Number.isNaN(n) ? fallback : n;
    };
    const gender = val('cat-gender', 'Co-ed / Any');

    if (catKey === 'individual_room') {
      return {
        gender,
        roomType: 'Single Room',
        categoryDetails: {
          roomSharingType: val('cat-room-sharing', 'Single'),
          furnishingStatus: val('cat-furnishing', 'Semi-Furnished'),
          attachedBathroom: val('cat-attached-bath', 'Yes'),
          availableRooms: num('cat-avail-rooms', 1),
          kitchenAccess: val('cat-kitchen-access', 'Shared Kitchen')
        }
      };
    }
    if (catKey === 'pg') {
      const sharing = Array.from(document.querySelectorAll('#cat-sharing-options input:checked')).map((c) => c.value);
      return {
        gender,
        roomType: 'Shared PG',
        categoryDetails: {
          totalCapacity: num('cat-total-capacity', 10),
          availableBeds: num('cat-avail-beds', 2),
          roomSharingOptions: sharing,
          foodAvailability: val('cat-food-avail', 'Included in Rent'),
          messFacilities: val('cat-mess-facilities', 'Veg Only'),
          pgRules: val('cat-pg-rules', '')
        }
      };
    }
    if (catKey === 'hostel') {
      return {
        gender,
        roomType: 'Hostel',
        categoryDetails: {
          totalBeds: num('cat-total-capacity', 20),
          availableBeds: num('cat-avail-beds', 4),
          dormitoryCapacity: val('cat-dorm-capacity', '6 beds per dorm'),
          stayOptions: val('cat-stay-options', 'Monthly & Daily'),
          residentType: val('cat-resident-type', 'Students & Working Professionals')
        }
      };
    }
    if (catKey === 'flat') {
      const bhk = val('cat-bhk', '1BHK');
      return {
        gender,
        roomType: bhk,
        categoryDetails: {
          bhkConfig: bhk,
          builtUpArea: num('cat-builtup-area', 650),
          bedrooms: num('cat-bedrooms', 1),
          bathrooms: num('cat-bathrooms', 1),
          balconies: num('cat-balconies', 1),
          floorNumber: val('cat-floor-number', '1'),
          totalFloors: num('cat-total-floors', 3),
          furnishingStatus: val('cat-furnishing', 'Semi-Furnished'),
          parkingAvailability: val('cat-parking', 'Two-Wheeler Only')
        }
      };
    }
    if (catKey === 'independent_house') {
      return {
        gender,
        roomType: 'Independent House',
        categoryDetails: {
          bhkConfig: val('cat-bhk', '2BHK'),
          bedrooms: num('cat-bedrooms', 2),
          bathrooms: num('cat-bathrooms', 2),
          totalFloors: num('cat-total-floors', 2),
          builtUpArea: num('cat-builtup-area', 1200),
          furnishingStatus: val('cat-furnishing', 'Semi-Furnished'),
          gardenTerrace: val('cat-garden-terrace', 'Terrace Access'),
          parkingAvailability: val('cat-parking', 'Two-Wheeler & Car')
        }
      };
    }
    if (catKey === 'homestay') {
      const facs = Array.from(document.querySelectorAll('#cat-homestay-facilities input:checked')).map((c) => c.value);
      return {
        gender,
        roomType: 'Homestay',
        categoryDetails: {
          numberOfRooms: num('cat-num-rooms', 4),
          guestCapacity: num('cat-guest-capacity', 8),
          accommodationMode: val('cat-accomm-mode', 'Private Rooms'),
          perNightPricing: dom.ownerRent ? parseInt(dom.ownerRent.value, 10) || 0 : 0,
          availableFacilities: facs,
          checkInTime: val('cat-checkin', '12:00 PM'),
          checkOutTime: val('cat-checkout', '11:00 AM')
        }
      };
    }
    if (catKey === 'hotel') {
      const picked = (id) => Array.from(document.querySelectorAll(`#${id} input:checked`)).map((c) => c.value);
      return {
        gender,
        roomType: 'Hotel',
        categoryDetails: {
          numberOfRooms: num('cat-num-rooms', 10),
          guestCapacity: num('cat-guest-capacity', 20),
          hotelClass: val('cat-hotel-class', 'Not Star Rated'),
          mealPlan: val('cat-meal-plan', 'Room Only'),
          hotelRoomTypes: picked('cat-hotel-room-types'),
          perNightPricing: dom.ownerRent ? parseInt(dom.ownerRent.value, 10) || 0 : 0,
          availableFacilities: picked('cat-hotel-facilities'),
          checkInTime: val('cat-checkin', '12:00 PM'),
          checkOutTime: val('cat-checkout', '11:00 AM')
        }
      };
    }
    return { gender: 'Co-ed / Any', roomType: 'Shared PG', categoryDetails: {} };
  }

  function getSelectedDistrictValue() {
    if (!dom.ownerDistrict) return '';
    if (dom.ownerDistrict.value === '__other__') {
      return (dom.ownerDistrictCustom?.value || '').trim();
    }
    return (dom.ownerDistrict.value || '').trim();
  }

  function populateDistrictOptions(stateName, preselectDistrict = '') {
    if (!dom.ownerDistrict) return;
    const states = appState.indiaStates || [];
    const match = states.find((s) => s.name.toLowerCase() === (stateName || '').toLowerCase());
    const districts = match && Array.isArray(match.districts) ? match.districts : [];

    let html = `<option value="">${match ? 'Select District' : 'Select State First'}</option>`;
    districts.forEach((d) => {
      html += `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`;
    });
    html += '<option value="__other__">Other / Enter Manually</option>';
    dom.ownerDistrict.innerHTML = html;

    if (preselectDistrict) {
      const exact = districts.find((d) => d.toLowerCase() === preselectDistrict.toLowerCase());
      if (exact) {
        dom.ownerDistrict.value = exact;
        if (dom.ownerDistrictCustom) {
          dom.ownerDistrictCustom.value = '';
          dom.ownerDistrictCustom.classList.add('hidden');
        }
      } else {
        dom.ownerDistrict.value = '__other__';
        if (dom.ownerDistrictCustom) {
          dom.ownerDistrictCustom.value = preselectDistrict;
          dom.ownerDistrictCustom.classList.remove('hidden');
        }
      }
    } else if (dom.ownerDistrictCustom) {
      dom.ownerDistrictCustom.value = '';
      dom.ownerDistrictCustom.classList.add('hidden');
    }
  }

  function buildWizardPayload() {
    const catKey = appState.selectedCategory || 'pg';
    const catCfg = PROPERTY_CATEGORIES[catKey] || PROPERTY_CATEGORIES.pg;
    const catData = readCategorySpecificFields(catKey);
    const title = (dom.ownerPgName?.value || '').trim();
    const description = (dom.ownerDescription?.value || '').trim();
    const country = (dom.ownerCountry?.value || 'India').trim() || 'India';
    const state = (dom.ownerState?.value || 'Himachal Pradesh').trim() || 'Himachal Pradesh';
    const district = getSelectedDistrictValue();
    const city = (dom.ownerCity?.value || '').trim();
    const locality = (dom.ownerLocality?.value || '').trim();
    const fullAddress = (dom.ownerFullAddress?.value || '').trim();
    const nearbyLandmark = (dom.ownerLandmark?.value || '').trim();
    const nearbyCollege = (dom.ownerCollege?.value || '').trim();
    const areaParts = [locality, city, state].filter(Boolean);
    const area = areaParts.length ? areaParts.join(', ') : city || district || state || 'India';

    const rent = parseInt(dom.ownerRent?.value || '0', 10) || 0;
    const deposit = parseInt(dom.ownerDeposit?.value || '0', 10) || 0;
    const totalUnits = Math.max(1, parseInt(dom.ownerTotalUnits?.value || '1', 10) || 1);
    const vacantBeds = Math.max(0, parseInt(dom.ownerBeds?.value || '0', 10) || 0);
    const availableFrom = (dom.ownerAvailableFrom?.value || '') || getTodayIsoDate();
    const availabilityStatus = dom.ownerAvailabilityStatus?.value || (vacantBeds > 0 ? 'available' : 'full');
    const minStay = dom.ownerMinStay?.value || '1 Month';
    const electricity = (dom.ownerElectricity?.value || '').trim();
    const gateRule = (dom.ownerGateRule?.value || '').trim();
    const amenities = readOwnerAmenities() || { geyser: true, mess: false, wifi: true, heaterAllowed: true };

    const ownerName = (dom.ownerName?.value || '').trim();
    const ownerType = dom.ownerType?.value || 'Individual';
    const ownerPhone = (dom.ownerPhone?.value || '').replace(/\D/g, '');
    const whatsappNumber = dom.ownerWhatsappSame?.checked
      ? ownerPhone
      : (dom.ownerWhatsapp?.value || '').replace(/\D/g, '') || ownerPhone;
    const ownerEmail = (dom.ownerEmail?.value || '').trim();
    const isOffMaps = Boolean(dom.ownerOffmaps?.checked);
    const authorizationConfirmed = Boolean(dom.ownerAuthConfirm?.checked);

    const photoMeta = appState.ownerDraftPhotos.map((p) =>
      typeof p === 'string' ? { url: p, category: 'Bedrooms' } : { url: p.url, category: p.category || 'Bedrooms' }
    );
    const photos = photoMeta.map((p) => p.url);

    const authUser = DataService.getAuthUser();
    const id = appState.editingFullListingId || appState.activeDraftId || `owner-${Date.now()}`;
    appState.activeDraftId = id;

    return {
      id,
      propertyCategory: catKey,
      title,
      description,
      country,
      state,
      district,
      city,
      locality,
      area,
      fullAddress,
      nearbyLandmark,
      nearbyCollege,
      lat: appState.ownerCustomCoords ? Number(appState.ownerCustomCoords.lat.toFixed(5)) : INDIA_CENTER.lat,
      lng: appState.ownerCustomCoords ? Number(appState.ownerCustomCoords.lng.toFixed(5)) : INDIA_CENTER.lng,
      gender: catData.gender,
      roomType: catData.roomType,
      rent,
      priceUnit: catCfg.priceUnit || 'month',
      deposit,
      totalUnits: Math.max(totalUnits, vacantBeds),
      vacantBeds,
      availableFrom,
      availabilityStatus,
      minStay,
      electricity,
      gateRule,
      amenities,
      categoryDetails: catData.categoryDetails,
      photos,
      photoMeta,
      isOffMaps,
      isFeatured: false,
      verifiedVacantToday: vacantBeds > 0,
      lastVerifiedText: vacantBeds > 0 ? 'Verified Just Now · Live' : 'Waitlist Only · Just Listed',
      ownerName,
      ownerPhone,
      whatsappNumber,
      ownerEmail,
      ownerType,
      authorizationConfirmed,
      createdByPhone: authUser && authUser.phone !== 'guest' ? authUser.phone : ownerPhone,
      note: description,
      contactClicks: 0
    };
  }

  function validateWizardStep(step) {
    const panel = document.querySelector(`.wizard-step-panel[data-step-panel="${step}"]`);
    clearStepFieldErrors(panel);
    if (dom.ownerFormError) dom.ownerFormError.classList.add('hidden');

    let firstInvalid = null;
    const fail = (errId, inputEl, msg) => {
      setFieldError(errId, inputEl, msg);
      if (!firstInvalid && inputEl) firstInvalid = inputEl;
    };

    if (step === 1) {
      if (!appState.selectedCategory) {
        fail('err-category', null, 'Please select a property category to continue.');
      } else {
        const title = (dom.ownerPgName?.value || '').trim();
        if (title.length < 3) {
          fail('err-title', dom.ownerPgName, 'Please enter a property name (minimum 3 characters).');
        }
        const desc = (dom.ownerDescription?.value || '').trim();
        if (desc.length < 20) {
          fail('err-description', dom.ownerDescription, 'Please write at least 20 characters describing your property.');
        }
        if (appState.selectedCategory === 'pg') {
          const sharingChecked = document.querySelectorAll('#cat-sharing-options input:checked').length;
          if (!sharingChecked) {
            showToast('Select at least one Room Sharing Option for your PG.', 'error');
            return false;
          }
        }
      }
    } else if (step === 2) {
      const rent = parseInt(dom.ownerRent?.value || '', 10);
      const minPrice = ['homestay', 'hotel'].includes(appState.selectedCategory) ? 300 : 1000;
      if (Number.isNaN(rent) || rent < minPrice || rent > 200000) {
        fail('err-rent', dom.ownerRent, `Enter a valid amount between ₹${minPrice} and ₹2,00,000.`);
      }
      const deposit = parseInt(dom.ownerDeposit?.value || '', 10);
      if (Number.isNaN(deposit) || deposit < 0) {
        fail('err-deposit', dom.ownerDeposit, 'Enter a valid security deposit (0 or higher).');
      }
      if (!(dom.ownerElectricity?.value || '').trim()) {
        fail('err-electricity', dom.ownerElectricity, 'Specify electricity & heater terms.');
      }
      if (!(dom.ownerGateRule?.value || '').trim()) {
        fail('err-gate-rule', dom.ownerGateRule, 'Specify gate timing & house rules.');
      }
      if (!(dom.ownerAvailableFrom?.value || '').trim()) {
        fail('err-available-from', dom.ownerAvailableFrom, 'Select Available From date.');
      }
      const totalUnits = parseInt(dom.ownerTotalUnits?.value || '', 10);
      const availUnits = parseInt(dom.ownerBeds?.value || '', 10);
      if (Number.isNaN(totalUnits) || totalUnits < 1 || totalUnits > 500) {
        fail('err-total-units', dom.ownerTotalUnits, 'Total units/beds must be between 1 and 500.');
      }
      if (Number.isNaN(availUnits) || availUnits < 0 || availUnits > 500) {
        fail('err-beds', dom.ownerBeds, 'Available units/beds must be 0 or higher.');
      } else if (!Number.isNaN(totalUnits) && availUnits > totalUnits) {
        fail('err-beds', dom.ownerBeds, 'Available units/beds cannot exceed Total units/beds.');
      }
    } else if (step === 3) {
      if (!(dom.ownerState?.value || '').trim()) {
        fail('err-state', dom.ownerState, 'Select your State / Union Territory.');
      }
      if (!getSelectedDistrictValue()) {
        const targetDistEl = dom.ownerDistrict?.value === '__other__' ? dom.ownerDistrictCustom : dom.ownerDistrict;
        fail('err-district', targetDistEl, 'Select or enter your district.');
      }
      if ((dom.ownerCity?.value || '').trim().length < 2) {
        fail('err-city', dom.ownerCity, 'Enter your city or town.');
      }
      if ((dom.ownerLocality?.value || '').trim().length < 2) {
        fail('err-locality', dom.ownerLocality, 'Enter locality / sector / area.');
      }
      if ((dom.ownerLandmark?.value || '').trim().length < 2) {
        fail('err-landmark', dom.ownerLandmark, 'Enter a nearby landmark.');
      }
      if ((dom.ownerFullAddress?.value || '').trim().length < 6) {
        fail('err-full-address', dom.ownerFullAddress, 'Enter complete address (kept private for verification only).');
      }
      if (!appState.ownerCustomCoords || !isInsideIndia(appState.ownerCustomCoords.lat, appState.ownerCustomCoords.lng)) {
        fail('err-map-pin', dom.ownerPickerMap, 'Pin your property inside India on the map (use Find on Map, Use My GPS, or click the map).');
      }
    } else if (step === 4) {
      // Photos are strongly recommended; allow proceeding if user has photos or confirms (all uploaded photos already validated on selection)
      if (appState.ownerDraftPhotos.length > MAX_PHOTO_FILES) {
        fail('err-photos', null, `Maximum ${MAX_PHOTO_FILES} photos allowed.`);
      }
    } else if (step === 5) {
      if ((dom.ownerName?.value || '').trim().length < 2) {
        fail('err-owner-name', dom.ownerName, 'Enter owner or caretaker name.');
      }
      const mobCheck = validateIndianMobile(dom.ownerPhone?.value || '');
      if (!mobCheck.valid) {
        fail('err-owner-phone', dom.ownerPhone, mobCheck.reason);
      }
      const waRaw = dom.ownerWhatsappSame?.checked ? (dom.ownerPhone?.value || '') : (dom.ownerWhatsapp?.value || '');
      const waCheck = validateIndianMobile(waRaw);
      if (!waCheck.valid) {
        fail('err-owner-whatsapp', dom.ownerWhatsapp, waCheck.reason);
      }
      const email = (dom.ownerEmail?.value || '').trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        fail('err-owner-email', dom.ownerEmail, 'Enter a valid email address or leave blank.');
      }
      if (!dom.ownerAuthConfirm?.checked) {
        fail('err-auth-confirm', dom.ownerAuthConfirm, 'Please confirm owner authorization before continuing.');
      }
    }

    const hasErrors = panel ? panel.querySelectorAll('.field-error:not(.hidden)').length > 0 : false;
    if (hasErrors) {
      if (firstInvalid && typeof firstInvalid.focus === 'function') {
        firstInvalid.focus({ preventScroll: false });
      }
      return false;
    }
    return true;
  }

  function renderListingReviewSummary() {
    if (!dom.listingReviewContainer) return;
    const data = buildWizardPayload();
    const catCfg = PROPERTY_CATEGORIES[data.propertyCategory] || PROPERTY_CATEGORIES.pg;
    const priceSuffix = data.priceUnit === 'night' ? '/night' : '/month';
    const includedAmenities = AMENITIES_CATALOG.filter((a) => data.amenities && data.amenities[a.key]).map((a) => a.label);
    const detailEntries = Object.entries(data.categoryDetails || {}).map(([k, v]) => {
      const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      const valText = Array.isArray(v) ? v.join(', ') || 'None' : String(v ?? '—');
      return `<div class="review-kv-item"><span>${escapeHtml(label)}</span><strong>${escapeHtml(valText)}</strong></div>`;
    });

    const p = appState.pricing || {};
    const usage = p.ownerSlotUsage || null;
    const hasUsableSubSlot = Boolean(
      usage &&
      (usage.hasActiveSubscription || usage.subscriptionStatus === 'paid_pending_approval') &&
      Number(usage.remainingSlots || 0) > 0
    );
    const revPlan = getPlanObject(appState.selectedPlan);
    const revCouponOk = Boolean(appState.appliedCoupon && appState.appliedCoupon.valid && revPlan.couponEligible);
    const revFinalPaise = revCouponOk ? Number(revPlan.him25PricePaise) : Number(revPlan.sellingPricePaise);
    const planText = appState.editingFullListingId
      ? 'Updating Existing Listing (No Extra Charge)'
      : p.isFounderBypass
        ? 'Founder Free Listing'
        : p.listingFeeEnabled === false
          ? 'Free Listing'
          : hasUsableSubSlot
            ? `Covered by ${usage.planName} (Slot ${Number(usage.usedSlots || 0) + 1} of ${Number(usage.propertyLimit || 1)} · ₹0 extra charge)`
            : revPlan.planCode === 'free'
              ? `Free Listing (₹0 · Up to ${Number(revPlan.propertyLimit)} property · Admin Approval)`
              : `${revPlan.name} (${Number(revPlan.propertyLimit)} ${Number(revPlan.propertyLimit) === 1 ? 'property' : 'properties'} · ${Number(revPlan.durationDays)} days) · ${formatPaiseInr(revFinalPaise)}${revCouponOk ? ` [${appState.appliedCoupon.code} -50%]` : ''}`;

    dom.listingReviewContainer.innerHTML = `
      <div class="review-section-card">
        <div class="review-section-head">
          <h4>1. ${escapeHtml(catCfg.label)} &amp; Property Details</h4>
          <button type="button" class="btn-link" data-jump-step="1">Edit</button>
        </div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Property Name</span><strong>${escapeHtml(data.title)}</strong></div>
          <div class="review-kv-item"><span>Category</span><strong>${escapeHtml(catCfg.label)}</strong></div>
          <div class="review-kv-item"><span>Allowed For</span><strong>${escapeHtml(data.gender)}</strong></div>
          ${detailEntries.join('')}
        </div>
        <p style="margin-top:10px;font-size:0.84rem;"><strong>Description:</strong> ${escapeHtml(data.description)}</p>
      </div>

      <div class="review-section-card">
        <div class="review-section-head">
          <h4>2. Pricing &amp; Availability</h4>
          <button type="button" class="btn-link" data-jump-step="2">Edit</button>
        </div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Rent / Price</span><strong>${formatINR(data.rent)} ${priceSuffix}</strong></div>
          <div class="review-kv-item"><span>Security Deposit</span><strong>${formatINR(data.deposit)}</strong></div>
          <div class="review-kv-item"><span>Available / Total Units</span><strong>${data.vacantBeds} / ${data.totalUnits}</strong></div>
          <div class="review-kv-item"><span>Availability Status</span><strong>${escapeHtml(data.availabilityStatus)}</strong></div>
          <div class="review-kv-item"><span>Available From</span><strong>${escapeHtml(data.availableFrom)}</strong></div>
          <div class="review-kv-item"><span>Minimum Stay</span><strong>${escapeHtml(data.minStay)}</strong></div>
          <div class="review-kv-item"><span>Electricity Terms</span><strong>${escapeHtml(data.electricity)}</strong></div>
          <div class="review-kv-item"><span>House Rules</span><strong>${escapeHtml(data.gateRule)}</strong></div>
        </div>
      </div>

      <div class="review-section-card">
        <div class="review-section-head">
          <h4>3. Location &amp; Privacy</h4>
          <button type="button" class="btn-link" data-jump-step="3">Edit</button>
        </div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>State &amp; Country</span><strong>${escapeHtml(data.state)}, ${escapeHtml(data.country)}</strong></div>
          <div class="review-kv-item"><span>District &amp; Public Area</span><strong>${escapeHtml(data.district ? `${data.district} · ${data.area}` : data.area)}</strong></div>
          <div class="review-kv-item"><span>Nearby Landmark</span><strong>${escapeHtml(data.nearbyLandmark)}</strong></div>
          ${data.nearbyCollege ? `<div class="review-kv-item"><span>Nearby College / Institute</span><strong>${escapeHtml(data.nearbyCollege)}</strong></div>` : ''}
          <div class="review-kv-item"><span>Private Street Address</span><strong>Saved privately (hidden from public cards)</strong></div>
          <div class="review-kv-item"><span>Map Coordinates</span><strong>${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}</strong></div>
        </div>
      </div>

      <div class="review-section-card">
        <div class="review-section-head">
          <h4>4. Photos (${data.photos.length}) &amp; Amenities (${includedAmenities.length})</h4>
          <button type="button" class="btn-link" data-jump-step="4">Edit</button>
        </div>
        ${
          data.photoMeta.length
            ? `<div class="review-photo-strip">${data.photoMeta
                .map(
                  (pm, idx) => `
                <div class="review-photo-chip">
                  <img src="${escapeHtml(pm.url)}" alt="Photo ${idx + 1}" />
                  <span>${idx === 0 ? 'Cover · ' : ''}${escapeHtml(pm.category)}</span>
                </div>
              `
                )
                .join('')}</div>`
            : `<p class="muted" style="font-size:0.82rem;">No photos uploaded yet (placeholder visual will be shown — adding real photos gets 3x more inquiries).</p>`
        }
        <p style="margin-top:10px;font-size:0.83rem;"><strong>Included Amenities:</strong> ${includedAmenities.length ? escapeHtml(includedAmenities.join(', ')) : 'None selected'}</p>
      </div>

      <div class="review-section-card">
        <div class="review-section-head">
          <h4>5. Owner Details &amp; Plan</h4>
          <button type="button" class="btn-link" data-jump-step="5">Edit</button>
        </div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Owner / Caretaker</span><strong>${escapeHtml(data.ownerName)} (${escapeHtml(data.ownerType)})</strong></div>
          <div class="review-kv-item"><span>Mobile Number</span><strong>+91 ${escapeHtml(data.ownerPhone)}</strong></div>
          <div class="review-kv-item"><span>WhatsApp Number</span><strong>+91 ${escapeHtml(data.whatsappNumber)}</strong></div>
          ${data.ownerEmail ? `<div class="review-kv-item"><span>Email</span><strong>${escapeHtml(data.ownerEmail)}</strong></div>` : ''}
          <div class="review-kv-item"><span>Listing Plan</span><strong>${escapeHtml(planText)}</strong></div>
          <div class="review-kv-item"><span>Authorization</span><strong>Confirmed</strong></div>
        </div>
      </div>
    `;
  }

  function goToWizardStep(step) {
    const requested = Math.max(1, Math.min(6, Number(step) || 1));
    if (requested > 1 && !isOwnerAuthenticated()) {
      requireAuthForListingForm(
        appState.selectedCategory || getPendingAuthCategory(),
        'Please sign in with your mobile number to continue.'
      );
      return;
    }
    if (requested > 1 && !appState.selectedCategory) {
      appState.wizardStep = 1;
      showToast('Please select a property category first.', 'info');
      return;
    }
    const target = requested;
    appState.wizardStep = target;
    if (target > appState.maxUnlockedStep) appState.maxUnlockedStep = target;

    document.querySelectorAll('.wizard-step-panel').forEach((panel) => {
      const s = Number(panel.dataset.stepPanel);
      panel.classList.toggle('hidden', s !== target);
      panel.classList.toggle('active', s === target);
    });

    if (dom.wizardStepsNav) {
      dom.wizardStepsNav.querySelectorAll('.wizard-step-pill').forEach((pill) => {
        const s = Number(pill.dataset.step);
        pill.classList.toggle('active', s === target);
        pill.classList.toggle('done', s < target);
      });
    }

    const pct = Math.round((target / 6) * 100);
    if (dom.wizardStepLabel) dom.wizardStepLabel.textContent = `Step ${target} of 6 · ${WIZARD_STEP_TITLES[target]}`;
    if (dom.wizardStepPct) dom.wizardStepPct.textContent = `${pct}%`;
    if (dom.wizardProgressFill) dom.wizardProgressFill.style.width = `${pct}%`;

    if (dom.btnWizardPrev) dom.btnWizardPrev.classList.toggle('hidden', target === 1);
    if (dom.btnWizardNext) dom.btnWizardNext.classList.toggle('hidden', target === 6);
    if (dom.btnOwnerSubmit) dom.btnOwnerSubmit.classList.toggle('hidden', target !== 6);

    if (target === 3) {
      initOwnerPickerMap();
    }
    if (target === 6) {
      renderListingReviewSummary();
    }

    if (dom.wizardStepsNav) {
      const formTop = dom.wizardStepsNav.getBoundingClientRect().top + window.scrollY - 84;
      if (window.scrollY > formTop) {
        window.scrollTo({ top: Math.max(0, formTop), behavior: 'smooth' });
      }
    }
    syncBrowserUrlForTab();
  }

  function saveLocalDraftSnapshot(showBadge = true) {
    if (appState.editingFullListingId) return null;
    try {
      const payload = buildWizardPayload();
      payload.wizardStep = appState.wizardStep;
      payload.savedAt = Date.now();
      try {
        localStorage.setItem(STORAGE_KEYS.PROPERTY_DRAFT, JSON.stringify(payload));
      } catch {
        // Browser storage is full, usually because of large photos. The caller can still save online.
        payload.localSaveFailed = true;
        return payload;
      }
      if (showBadge && dom.draftStatusPill) {
        dom.draftStatusPill.textContent = 'Draft saved locally';
        dom.draftStatusPill.classList.remove('hidden');
      }
      if (dom.btnStartNewListing) dom.btnStartNewListing.classList.remove('hidden');
      return payload;
    } catch {
      return null;
    }
  }

  function clearLocalDraftSnapshot() {
    localStorage.removeItem(STORAGE_KEYS.PROPERTY_DRAFT);
    appState.activeDraftId = null;
    if (dom.draftStatusPill) dom.draftStatusPill.classList.add('hidden');
    if (dom.btnStartNewListing) dom.btnStartNewListing.classList.add('hidden');
  }

  function resetWizardToFresh() {
    appState.editingFullListingId = null;
    appState.activeDraftId = null;
    appState.selectedCategory = null;
    appState.ownerDraftPhotos = [];
    appState.ownerCustomCoords = null;
    appState.appliedCoupon = null;
    appState.maxUnlockedStep = 1;
    if (dom.ownerForm) dom.ownerForm.reset();
    if (dom.editingModeBanner) dom.editingModeBanner.classList.add('hidden');
    if (dom.onboardHeading) dom.onboardHeading.textContent = 'List your Property Anywhere in India';
    if (dom.ownerCountry) dom.ownerCountry.value = 'India';
    if (dom.ownerState && appState.indiaStates.length) {
      dom.ownerState.value = 'Himachal Pradesh';
      populateDistrictOptions('Himachal Pradesh');
    }
    if (dom.propertyCategoryGrid) {
      dom.propertyCategoryGrid.querySelectorAll('.category-card').forEach((c) => {
        c.classList.remove('selected');
        c.setAttribute('aria-checked', 'false');
      });
    }
    if (dom.categoryEmptyPrompt) dom.categoryEmptyPrompt.classList.remove('hidden');
    if (dom.dynamicCategoryFormWrap) dom.dynamicCategoryFormWrap.classList.add('hidden');
    if (dom.ownerAvailableFrom) dom.ownerAvailableFrom.value = getTodayIsoDate();
    if (dom.ownerBeds) dom.ownerBeds.value = '2';
    if (dom.ownerTotalUnits) dom.ownerTotalUnits.value = '4';
    if (dom.ownerDeposit) dom.ownerDeposit.value = '0';
    if (dom.ownerElectricity) dom.ownerElectricity.value = 'Sub-meter ₹7/unit';
    if (dom.ownerGateRule) dom.ownerGateRule.value = '9:30 PM Gate · Room heater allowed';
    if (dom.ownerOffmaps) dom.ownerOffmaps.checked = true;
    if (dom.ownerWhatsappSame) dom.ownerWhatsappSame.checked = true;
    if (dom.ownerWhatsapp) dom.ownerWhatsapp.readOnly = true;
    if (dom.ownerPinStatus) dom.ownerPinStatus.textContent = 'Click "Find on Map", tap "Use My GPS", or click directly on the map below:';
    if (dom.ownerCouponInput) dom.ownerCouponInput.value = '';
    if (dom.ownerName) dom.ownerName.value = '';
    if (dom.ownerPhone) dom.ownerPhone.value = '';
    if (dom.ownerWhatsapp) dom.ownerWhatsapp.value = '';
    if (dom.ownerEmail) dom.ownerEmail.value = '';
    updateDescriptionCounter();
    renderOwnerPhotoPreviews();
    refreshPricingUI();
    goToWizardStep(1);
  }

  function loadListingIntoWizard(item, mode = 'edit') {
    if (!isOwnerAuthenticated()) {
      openLoginModal();
      return false;
    }
    resetWizardToFresh();
    const isDraft = mode === 'draft' || item.status === 'draft';
    appState.editingFullListingId = isDraft ? null : item.id;
    appState.activeDraftId = isDraft ? item.id : null;
    appState.maxUnlockedStep = 6;

    const catKey = item.propertyCategory && PROPERTY_CATEGORIES[item.propertyCategory] ? item.propertyCategory : 'pg';
    selectPropertyCategory(catKey, item.categoryDetails || {}, item, true);

    if (dom.ownerPgName) dom.ownerPgName.value = item.title || '';
    if (dom.ownerDescription) dom.ownerDescription.value = item.description || item.note || '';
    updateDescriptionCounter();

    if (dom.ownerRent) dom.ownerRent.value = item.rent ? String(item.rent) : '';
    if (dom.ownerDeposit) dom.ownerDeposit.value = String(item.deposit ?? 0);
    if (dom.ownerElectricity) dom.ownerElectricity.value = item.electricity || 'Sub-meter ₹7/unit';
    if (dom.ownerGateRule) dom.ownerGateRule.value = item.gateRule || '9:30 PM Gate · Room heater allowed';
    if (dom.ownerAvailableFrom) dom.ownerAvailableFrom.value = item.availableFrom || getTodayIsoDate();
    if (dom.ownerAvailabilityStatus) dom.ownerAvailabilityStatus.value = item.availabilityStatus || 'available';
    if (dom.ownerTotalUnits) dom.ownerTotalUnits.value = String(item.totalUnits ?? Math.max(1, item.vacantBeds ?? 1));
    if (dom.ownerBeds) dom.ownerBeds.value = String(item.vacantBeds ?? 1);
    if (dom.ownerMinStay) dom.ownerMinStay.value = item.minStay || '1 Month';

    if (dom.ownerCountry) dom.ownerCountry.value = item.country || 'India';
    const loadedState = item.state || 'Himachal Pradesh';
    if (dom.ownerState) dom.ownerState.value = loadedState;
    populateDistrictOptions(loadedState, item.district || '');
    if (dom.ownerCity) dom.ownerCity.value = item.city || item.area || '';
    if (dom.ownerLocality) dom.ownerLocality.value = item.locality || '';
    if (dom.ownerLandmark) dom.ownerLandmark.value = item.nearbyLandmark || '';
    if (dom.ownerCollege) dom.ownerCollege.value = item.nearbyCollege || '';
    if (dom.ownerFullAddress) dom.ownerFullAddress.value = item.fullAddress || '';

    if (Number.isFinite(item.lat) && Number.isFinite(item.lng) && isInsideIndia(item.lat, item.lng)) {
      setOwnerCustomPin(item.lat, item.lng);
    }

    const metaArr = Array.isArray(item.photoMeta) && item.photoMeta.length
      ? item.photoMeta
      : (Array.isArray(item.photos) ? item.photos.map((u) => ({ url: u, category: 'Bedrooms' })) : []);
    appState.ownerDraftPhotos = metaArr.map((pm) => ({
      url: pm.url || pm,
      category: pm.category || 'Bedrooms',
      sizeKb: pm.sizeKb || null
    }));
    renderOwnerPhotoPreviews();
    renderOwnerAmenitiesGrid(catKey, item.amenities || {});

    if (dom.ownerName) dom.ownerName.value = item.ownerName || '';
    if (dom.ownerType) dom.ownerType.value = item.ownerType || 'Individual';
    if (dom.ownerPhone) dom.ownerPhone.value = (item.ownerPhone || '').replace(/\D/g, '');
    const wa = (item.whatsappNumber || item.ownerPhone || '').replace(/\D/g, '');
    if (dom.ownerWhatsapp) dom.ownerWhatsapp.value = wa;
    if (dom.ownerWhatsappSame && dom.ownerPhone) {
      const same = wa === dom.ownerPhone.value;
      dom.ownerWhatsappSame.checked = same;
      if (dom.ownerWhatsapp) dom.ownerWhatsapp.readOnly = same;
    }
    if (dom.ownerEmail) dom.ownerEmail.value = item.ownerEmail || '';
    if (dom.ownerOffmaps) dom.ownerOffmaps.checked = item.isOffMaps !== false;
    if (dom.ownerAuthConfirm) dom.ownerAuthConfirm.checked = !isDraft;

    if (!isDraft) {
      if (dom.editingModeBanner) dom.editingModeBanner.classList.remove('hidden');
      if (dom.editingModeTitle) dom.editingModeTitle.textContent = `Editing Property · ${item.propertyCode || item.id}`;
      if (dom.editingModeDesc) dom.editingModeDesc.textContent = `Updating "${item.title}" preserves your existing listing plan without any extra fee.`;
      if (dom.onboardHeading) dom.onboardHeading.textContent = `Edit Property: ${item.title}`;
      if (dom.ownerPlanSection) dom.ownerPlanSection.classList.add('hidden');
    } else if (dom.draftStatusPill) {
      dom.draftStatusPill.textContent = 'Resumed Draft';
      dom.draftStatusPill.classList.remove('hidden');
      if (dom.btnStartNewListing) dom.btnStartNewListing.classList.remove('hidden');
    }

    refreshPricingUI();
    switchTab('onboard');
    goToWizardStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateNavNotificationBadges(userUnread = null, ownerUnread = null, adminUnread = null) {
    if (dom.navAdminBadge && adminUnread !== null) {
      dom.navAdminBadge.textContent = String(adminUnread);
      dom.navAdminBadge.classList.toggle('hidden', adminUnread <= 0);
    }
    if (dom.navBookingsBadge && userUnread !== null) {
      dom.navBookingsBadge.textContent = String(userUnread);
      dom.navBookingsBadge.classList.toggle('hidden', userUnread <= 0);
    }
    if (dom.navOwnerBadge && ownerUnread !== null) {
      dom.navOwnerBadge.textContent = String(ownerUnread);
      dom.navOwnerBadge.classList.toggle('hidden', ownerUnread <= 0);
    }
  }

  function startHimNivasBooking(listingId) {
    const listing = DataService.getAllListings().find((l) => l.id === listingId);
    if (!listing) {
      showToast('Property not found.', 'error');
      return;
    }
    if (!isOwnerAuthenticated()) {
      setPendingBookingId(listing.id);
      if (window.history && typeof window.history.replaceState === 'function') {
        try {
          const params = new URLSearchParams(window.location.search);
          params.set('book', listing.id);
          window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
        } catch {
          // Ignore URL restriction
        }
      }
      closePropertyDetailModal();
      showToast('Sign in or register with your mobile number to book through HimNivas.', 'info');
      openLoginModal();
      return;
    }
    clearPendingBookingId();
    closePropertyDetailModal();
    openBookingRequestModal(listing);
  }

  function openBookingRequestModal(listing) {
    if (!dom.bookingRequestModal || !listing) return;
    DataService.recordPropertyView(listing.id, 'booking_page');
    appState.bookingModalListingId = listing.id;
    const authUser = DataService.getAuthUser();
    const photos = getListingPhotos(listing);
    const priceSuffix = listing.priceUnit === 'night' ? '/night' : '/month';
    const propCode = listing.propertyCode || String(listing.id).toUpperCase();
    const maxRooms = Math.max(1, Number(listing.vacantBeds || listing.totalUnits || 1));

    if (dom.bookingFormWrap) dom.bookingFormWrap.classList.remove('hidden');
    if (dom.bookingConfirmationView) dom.bookingConfirmationView.classList.add('hidden');
    if (dom.bookingFormError) dom.bookingFormError.classList.add('hidden');
    if (dom.bookingModalTitle) dom.bookingModalTitle.textContent = `Book ${listing.title}`;
    if (dom.bookingModalSubtitle) {
      dom.bookingModalSubtitle.textContent = `${listing.area} · ${formatINR(listing.rent)}${priceSuffix}`;
    }
    if (dom.bookingPropertySummary) {
      dom.bookingPropertySummary.innerHTML = `
        <img src="${escapeHtml(sanitizeMediaUrl(photos[0]))}" alt="${escapeHtml(listing.title)}" />
        <div>
          <strong>${escapeHtml(listing.title)}</strong>
          <div style="font-size:0.8rem;color:var(--slate-600);">
            ${escapeHtml(listing.area)} · ID: <code>${escapeHtml(propCode)}</code> ·
            ${formatINR(listing.rent)}${priceSuffix} ·
            ${Number(listing.vacantBeds) > 0 ? `${Number(listing.vacantBeds)} available` : '<span style="color:#dc2626;font-weight:700;">Waitlist / Full (0 available)</span>'}
          </div>
        </div>
      `;
    }

    if (dom.bookingPropName) dom.bookingPropName.value = listing.title;
    if (dom.bookingPropId) dom.bookingPropId.value = propCode;
    if (dom.bookingGuestName) dom.bookingGuestName.value = authUser && authUser.phone !== 'guest' ? (authUser.name || '') : '';
    if (dom.bookingGuestMobile) dom.bookingGuestMobile.value = authUser && authUser.phone !== 'guest' ? (authUser.phone || '') : '';
    if (dom.bookingGuestEmail) dom.bookingGuestEmail.value = '';
    const todayIso = getTodayIsoDate();
    if (dom.bookingCheckinDate) {
      dom.bookingCheckinDate.min = todayIso;
      dom.bookingCheckinDate.value = todayIso;
    }
    if (dom.bookingDuration) {
      dom.bookingDuration.value = listing.priceUnit === 'night' ? '2-3 Days' : '1 Month';
    }
    if (dom.bookingCustomDurationWrap) dom.bookingCustomDurationWrap.classList.add('hidden');
    if (dom.bookingCustomDuration) dom.bookingCustomDuration.value = '';
    if (dom.bookingRoomsCount) {
      dom.bookingRoomsCount.value = '1';
      dom.bookingRoomsCount.max = String(maxRooms);
    }
    if (dom.bookingRoomsHint) {
      dom.bookingRoomsHint.textContent = Number(listing.vacantBeds) > 0
        ? `Maximum ${Number(listing.vacantBeds)} available at this property.`
        : 'Currently 0 rooms/beds available for booking.';
    }
    if (dom.bookingGuestsCount) dom.bookingGuestsCount.value = '1';
    if (dom.bookingRequirements) dom.bookingRequirements.value = '';
    if (dom.btnSubmitBooking) {
      dom.btnSubmitBooking.disabled = Number(listing.vacantBeds) <= 0;
      dom.btnSubmitBooking.textContent = Number(listing.vacantBeds) <= 0
        ? 'Currently Full / Unavailable'
        : 'Submit Booking Request';
    }

    if (window.history && typeof window.history.replaceState === 'function') {
      try {
        const params = new URLSearchParams(window.location.search);
        params.set('book', listing.id);
        window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
      } catch {
        // Ignore URL restriction
      }
    }
    dom.bookingRequestModal.classList.remove('hidden');
  }

  function closeBookingRequestModal() {
    appState.bookingModalListingId = null;
    if (dom.bookingRequestModal) dom.bookingRequestModal.classList.add('hidden');
    if (window.history && typeof window.history.replaceState === 'function') {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.has('book')) {
          params.delete('book');
          const q = params.toString();
          window.history.replaceState(null, '', q ? `${window.location.pathname}?${q}` : window.location.pathname);
        }
      } catch {
        // Ignore
      }
    }
  }

  async function loadAndRenderUserBookings() {
    const authUser = DataService.getAuthUser();
    const isGuest = !authUser || authUser.phone === 'guest' || !authUser.sessionToken;
    if (dom.bookingsGuestNotice) dom.bookingsGuestNotice.classList.toggle('hidden', !isGuest);
    if (dom.userBookingsContent) dom.userBookingsContent.classList.toggle('hidden', isGuest);
    if (isGuest) {
      updateNavNotificationBadges(0, 0, 0);
      return;
    }

    if (dom.userBookingsList) {
      dom.userBookingsList.innerHTML = '<div class="admin-empty">Loading your bookings...</div>';
    }
    const res = await DataService.fetchMyBookings();
    if (!res || !res.ok) {
      if (dom.userBookingsList) {
        dom.userBookingsList.innerHTML = `<div class="admin-empty">${escapeHtml((res && res.error) || 'Could not load your bookings.')}</div>`;
      }
      return;
    }
    appState.userBookings.loaded = true;
    appState.userBookings.bookings = Array.isArray(res.bookings) ? res.bookings : [];
    appState.userBookings.notifications = Array.isArray(res.notifications) ? res.notifications : [];
    appState.userBookings.unreadCount = Number(res.unreadCount || 0);
    updateNavNotificationBadges(appState.userBookings.unreadCount, res.ownerUnreadCount ?? null, res.adminUnreadCount ?? null);
    renderUserBookings();
  }

  function renderUserBookings() {
    const bookings = appState.userBookings.bookings || [];
    const notifications = appState.userBookings.notifications || [];
    const unread = Number(appState.userBookings.unreadCount || 0);

    if (dom.userNotificationsPanel && dom.userNotificationsList) {
      const userNotifs = notifications.filter((n) => n.roleScope === 'user').slice(0, 6);
      dom.userNotificationsPanel.classList.toggle('hidden', userNotifs.length === 0);
      if (dom.userNotifUnreadPill) {
        const uCount = userNotifs.filter((n) => !n.isRead).length;
        dom.userNotifUnreadPill.textContent = `${uCount} new`;
        dom.userNotifUnreadPill.classList.toggle('hidden', uCount <= 0);
      }
      dom.userNotificationsList.innerHTML = userNotifs.map((n) => `
        <div class="admin-item-card admin-compact-card ${n.isRead ? '' : 'notif-card-unread'}">
          <div class="admin-item-top">
            <div>
              <strong style="font-size:0.88rem;">${escapeHtml(n.title)}</strong>
              <p class="admin-item-meta" style="margin:2px 0 0;">${escapeHtml(n.message)}</p>
              <p class="admin-item-submeta">${escapeHtml(formatBookingDateTime(n.createdAt))}</p>
            </div>
            ${!n.isRead ? `<button type="button" class="btn btn-secondary btn-xs" data-user-notif-read="${escapeHtml(n.id)}">Mark Read</button>` : '<span class="admin-status-badge badge-hidden">Read</span>'}
          </div>
        </div>
      `).join('');
    }

    const filter = appState.userBookings.filter || 'all';
    if (dom.userBookingFilters) {
      dom.userBookingFilters.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.userBookingFilter === filter);
      });
    }

    const q = (appState.userBookings.query || '').trim().toLowerCase();
    const filtered = bookings.filter((b) => {
      if (filter === 'active' && !['Request Submitted', 'Pending Owner Approval', 'Visit Scheduled'].includes(b.bookingStatus)) return false;
      if (filter === 'accepted' && b.bookingStatus !== 'Accepted') return false;
      if (filter === 'confirmed' && b.bookingStatus !== 'Booking Confirmed') return false;
      if (filter === 'rejected' && b.bookingStatus !== 'Rejected') return false;
      if (filter === 'cancelled' && b.bookingStatus !== 'Cancelled') return false;
      if (q) {
        const hay = `${b.bookingCode} ${b.propertyTitle} ${b.propertyLocation} ${b.propertyCode} ${b.ownerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!dom.userBookingsList) return;
    if (!filtered.length) {
      dom.userBookingsList.innerHTML = `
        <div class="admin-empty">
          ${bookings.length ? 'No bookings match this filter or search.' : 'You have not made any booking requests yet. Browse properties and click "Book Through HimNivas" to submit a tracked booking request.'}
        </div>
      `;
      return;
    }

    dom.userBookingsList.innerHTML = filtered.map((b) => {
      const st = getBookingStatusMeta(b.bookingStatus);
      const thumb = b.propertyImage ? b.propertyImage : './icon.png';
      const cleanPhone = (b.ownerPhone || '').replace(/\D/g, '');
      const cleanWa = (b.whatsappNumber || b.ownerPhone || '').replace(/\D/g, '') || cleanPhone;
      const waText = encodeURIComponent(`Namaste ${b.ownerName}, regarding my HimNivas booking ${b.bookingCode} for "${b.propertyTitle}".`);
      const canCancel = ['Request Submitted', 'Pending Owner Approval', 'Visit Scheduled', 'Accepted'].includes(b.bookingStatus);
      const priceSuffix = b.priceUnit === 'night' ? '/night' : '/mo';

      let statusSpecialHtml = '';
      if (b.bookingStatus === 'Accepted' && b.confirmationCode) {
        statusSpecialHtml = `
          <div class="booking-code-panel">
            <div>
              <strong style="display:block;color:var(--pine-800);font-size:0.88rem;">Your 6-Digit Booking Confirmation Code</strong>
              <span style="font-size:0.78rem;color:var(--slate-600);">
                Show this code to the property owner to officially confirm your booking.
                ${b.verification?.expiresAt ? `Expires ${escapeHtml(formatBookingDateTime(b.verification.expiresAt))}.` : ''}
              </span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="booking-code-digits">${escapeHtml(b.confirmationCode)}</span>
              <button type="button" class="btn btn-secondary btn-xs" data-copy-code="${escapeHtml(b.confirmationCode)}">Copy</button>
            </div>
          </div>
        `;
      } else if (b.bookingStatus === 'Accepted' && b.verification?.isExpired) {
        statusSpecialHtml = `<div class="form-error">Your confirmation code expired. Contact the owner to re-accept or cancel this request.</div>`;
      } else if (b.bookingStatus === 'Accepted' && b.verification?.isLocked) {
        statusSpecialHtml = `<div class="form-error">Verification locked due to too many incorrect attempts. Contact the owner or report an issue.</div>`;
      } else if (b.bookingStatus === 'Booking Confirmed') {
        statusSpecialHtml = `
          <div class="booking-verified-banner">
            <strong>Booking Confirmed Through HimNivas</strong>
            <span style="display:block;font-size:0.8rem;margin-top:2px;">Verified on ${escapeHtml(formatBookingDateTime(b.confirmedAt || b.verification?.verifiedAt))}</span>
          </div>
        `;
      } else if (b.bookingStatus === 'Visit Scheduled' && b.visitScheduledAt) {
        statusSpecialHtml = `
          <div class="booking-waiting-box">
            <strong>Property Visit Scheduled:</strong> ${escapeHtml(formatBookingDateTime(b.visitScheduledAt))}
            ${b.ownerNote ? `<div style="font-size:0.82rem;margin-top:3px;">Owner Note: ${escapeHtml(b.ownerNote)}</div>` : ''}
          </div>
        `;
      } else if (b.bookingStatus === 'Pending Owner Approval' && b.ownerNote) {
        statusSpecialHtml = `
          <div class="booking-waiting-box">
            <strong>Owner Requested More Info:</strong> ${escapeHtml(b.ownerNote)}
          </div>
        `;
      } else if (b.bookingStatus === 'Rejected' && b.rejectionReason) {
        statusSpecialHtml = `<div class="form-error">Rejection Reason: ${escapeHtml(b.rejectionReason)}</div>`;
      } else if (b.bookingStatus === 'Cancelled' && b.cancellationReason) {
        statusSpecialHtml = `<p class="admin-item-submeta">Cancelled (${escapeHtml(b.cancelledBy || 'user')}): ${escapeHtml(b.cancellationReason)}</p>`;
      }

      return `
        <article class="owner-dash-card">
          <div class="owner-dash-card-main">
            <img src="${escapeHtml(sanitizeMediaUrl(thumb))}" alt="${escapeHtml(b.propertyTitle)}" class="admin-thumb" loading="lazy" />
            <div class="admin-item-body">
              <div class="admin-item-top">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                    <span class="prop-id-pill">${escapeHtml(b.bookingCode)}</span>
                    <span class="pg-chip-indigo">${escapeHtml(b.propertyCode)}</span>
                  </div>
                  <h3>${escapeHtml(b.propertyTitle)}</h3>
                  <p class="admin-item-submeta">${escapeHtml(b.propertyLocation || b.propertyArea)}</p>
                </div>
                <span class="bstatus-badge ${st.cls}">${escapeHtml(st.label)}</span>
              </div>

              <p class="admin-item-meta" style="margin-top:6px;">
                Check-in: <strong>${escapeHtml(formatBookingDate(b.checkInDate))}</strong> ·
                Duration: <strong>${escapeHtml(b.durationOfStay)}</strong> ·
                Rooms/Beds: <strong>${Number(b.roomsRequired)}</strong> ·
                Guests: <strong>${Number(b.guestsCount)}</strong> ·
                Rate: <strong>${formatINR(b.rent)}${priceSuffix}</strong>
              </p>
              <p class="admin-item-submeta">
                Owner: <strong>${escapeHtml(b.ownerName)}</strong> (+91 ${escapeHtml(cleanPhone)}) ·
                Requested: ${escapeHtml(formatBookingDateTime(b.createdAt))}
              </p>

              ${statusSpecialHtml ? `<div style="margin-top:8px;">${statusSpecialHtml}</div>` : ''}

              <div style="margin-top:10px;">
                <strong style="font-size:0.78rem;text-transform:uppercase;color:var(--text-muted);letter-spacing:0.03em;">Booking Timeline</strong>
                ${renderBookingTimelineHtml(b.timeline)}
              </div>
            </div>
          </div>

          <div class="owner-dash-actions">
            <button type="button" class="btn btn-primary btn-sm" data-ubook-action="details" data-id="${escapeHtml(b.id)}">View Details</button>
            ${cleanPhone ? `<a href="tel:+91${escapeHtml(cleanPhone)}" class="btn btn-secondary btn-sm btn-contact-track" data-contact-id="${escapeHtml(b.listingId)}" data-channel="call">Call Owner</a>` : ''}
            ${cleanWa ? `<a href="https://wa.me/91${escapeHtml(cleanWa)}?text=${waText}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-sm btn-contact-track" data-contact-id="${escapeHtml(b.listingId)}" data-channel="whatsapp">WhatsApp Owner</a>` : ''}
            ${canCancel ? `<button type="button" class="btn btn-danger-outline btn-sm" data-ubook-action="cancel" data-id="${escapeHtml(b.id)}">Cancel Request</button>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-ubook-action="issue" data-id="${escapeHtml(b.id)}">Report Issue</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function openUserBookingDetailModal(b) {
    if (!dom.bookingDetailModal || !dom.bdetailBody || !b) return;
    const st = getBookingStatusMeta(b.bookingStatus);
    if (dom.bdetailStatusBadge) {
      dom.bdetailStatusBadge.className = `bstatus-badge ${st.cls}`;
      dom.bdetailStatusBadge.textContent = st.label;
    }
    if (dom.bdetailTitle) dom.bdetailTitle.textContent = `${b.bookingCode} · ${b.propertyTitle}`;
    if (dom.bdetailSubtitle) dom.bdetailSubtitle.textContent = `${b.propertyLocation || b.propertyArea} · Requested ${formatBookingDateTime(b.createdAt)}`;

    dom.bdetailBody.innerHTML = `
      ${b.bookingStatus === 'Accepted' && b.confirmationCode ? `
        <div class="booking-code-panel">
          <div>
            <strong>6-Digit Confirmation Code</strong>
            <span style="display:block;font-size:0.78rem;color:var(--slate-600);">Share with the owner to verify and confirm your stay.</span>
          </div>
          <span class="booking-code-digits">${escapeHtml(b.confirmationCode)}</span>
        </div>
      ` : ''}
      ${b.bookingStatus === 'Booking Confirmed' ? `
        <div class="booking-verified-banner">
          <strong>Booking Confirmed Through HimNivas</strong>
          <span style="display:block;font-size:0.8rem;">Verified on ${escapeHtml(formatBookingDateTime(b.confirmedAt || b.verification?.verifiedAt))}</span>
        </div>
      ` : ''}
      <div class="review-section-card">
        <div class="review-section-head"><h4>Booking &amp; Stay Details</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Booking ID</span><strong>${escapeHtml(b.bookingCode)}</strong></div>
          <div class="review-kv-item"><span>Property ID</span><strong>${escapeHtml(b.propertyCode)}</strong></div>
          <div class="review-kv-item"><span>Check-in Date</span><strong>${escapeHtml(formatBookingDate(b.checkInDate))}</strong></div>
          <div class="review-kv-item"><span>Duration</span><strong>${escapeHtml(b.durationOfStay)}</strong></div>
          <div class="review-kv-item"><span>Rooms / Beds</span><strong>${Number(b.roomsRequired)}</strong></div>
          <div class="review-kv-item"><span>Guests</span><strong>${Number(b.guestsCount)}</strong></div>
          <div class="review-kv-item"><span>Guest Name</span><strong>${escapeHtml(b.guestName)}</strong></div>
          <div class="review-kv-item"><span>Guest Mobile</span><strong>+91 ${escapeHtml(b.guestMobile)}</strong></div>
          <div class="review-kv-item"><span>Guest Email</span><strong>${escapeHtml(b.guestEmail)}</strong></div>
          <div class="review-kv-item"><span>Owner</span><strong>${escapeHtml(b.ownerName)} (+91 ${escapeHtml(b.ownerPhone)})</strong></div>
        </div>
        ${b.additionalRequirements ? `<p style="margin-top:8px;font-size:0.84rem;"><strong>Your Requirements:</strong> ${escapeHtml(b.additionalRequirements)}</p>` : ''}
        ${b.ownerNote ? `<p style="margin-top:6px;font-size:0.84rem;"><strong>Owner Note:</strong> ${escapeHtml(b.ownerNote)}</p>` : ''}
      </div>
      <div class="review-section-card">
        <div class="review-section-head"><h4>Booking Activity Timeline</h4></div>
        ${renderBookingTimelineHtml(b.timeline)}
      </div>
      ${Array.isArray(b.issues) && b.issues.length ? `
        <div class="review-section-card">
          <div class="review-section-head"><h4>Reported Issues (${b.issues.length})</h4></div>
          ${b.issues.map((is) => `
            <p style="font-size:0.82rem;margin-bottom:4px;">
              <strong>${escapeHtml(is.reason)}</strong> (${escapeHtml(is.issueStatus)}) — ${escapeHtml(is.details || 'No extra details')}
              ${is.adminNote ? `<br/><span class="muted">Admin Note: ${escapeHtml(is.adminNote)}</span>` : ''}
            </p>
          `).join('')}
        </div>
      ` : ''}
    `;
    dom.bookingDetailModal.classList.remove('hidden');
  }

  function openBookingCancelModal(b) {
    if (!dom.bookingCancelModal || !b) return;
    appState.cancellingBookingId = b.id;
    if (dom.bcancelSubtitle) dom.bcancelSubtitle.textContent = `${b.bookingCode} · ${b.propertyTitle}`;
    if (dom.bcancelReason) dom.bcancelReason.value = '';
    if (dom.bcancelError) dom.bcancelError.classList.add('hidden');
    dom.bookingCancelModal.classList.remove('hidden');
  }

  function openBookingIssueModal(b) {
    if (!dom.bookingIssueModal || !b) return;
    appState.issuingBookingId = b.id;
    if (dom.bissueSubtitle) dom.bissueSubtitle.textContent = `${b.bookingCode} · ${b.propertyTitle}`;
    if (dom.bookingIssueForm) dom.bookingIssueForm.reset();
    if (dom.bissueError) dom.bissueError.classList.add('hidden');
    dom.bookingIssueModal.classList.remove('hidden');
  }

  function switchOwnerSection(section) {
    if (section === 'add-property') {
      resetWizardToFresh();
      switchTab('onboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    appState.ownerDashboard.section = section || 'overview';
    if (dom.ownerSidebarNav) {
      dom.ownerSidebarNav.querySelectorAll('.owner-side-link').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.ownerSection === appState.ownerDashboard.section);
      });
    }
    document.querySelectorAll('.owner-section').forEach((panel) => {
      const isMatch = panel.id === `owner-sec-${appState.ownerDashboard.section}`;
      panel.classList.toggle('hidden', !isMatch);
      panel.classList.toggle('active', isMatch);
    });
  }

  async function loadAndRenderOwnerDashboard() {
    const authUser = DataService.getAuthUser();
    const isGuest = !authUser || authUser.phone === 'guest' || !authUser.sessionToken;
    if (dom.dashboardGuestNotice) dom.dashboardGuestNotice.classList.toggle('hidden', !isGuest);
    if (dom.ownerDashboardContent) dom.ownerDashboardContent.classList.toggle('hidden', isGuest);
    if (dom.ownerProfileStrip) dom.ownerProfileStrip.classList.toggle('hidden', isGuest);
    if (isGuest) {
      updateNavNotificationBadges(null, 0);
      return;
    }

    if (dom.ownerDashList) {
      dom.ownerDashList.innerHTML = '<div class="admin-empty">Loading your dashboard...</div>';
    }
    const [res, subSum, perf] = await Promise.all([
      DataService.fetchOwnerDashboard(),
      DataService.fetchOwnerSubscriptionSummary(),
      DataService.fetchPerformanceOverview()
    ]);
    if (!res || !res.ok) {
      if (dom.ownerDashList) {
        dom.ownerDashList.innerHTML = `<div class="admin-empty">${escapeHtml((res && res.error) || 'Could not load your dashboard.')}</div>`;
      }
      return;
    }
    appState.ownerDashboard.loaded = true;
    appState.ownerDashboard.owner = res.owner || null;
    appState.ownerDashboard.stats = res.stats || {};
    appState.ownerDashboard.listings = Array.isArray(res.listings) ? res.listings : [];
    appState.ownerDashboard.bookings = Array.isArray(res.bookings) ? res.bookings : [];
    appState.ownerDashboard.enquiries = Array.isArray(res.enquiries) ? res.enquiries : [];
    appState.ownerDashboard.notifications = Array.isArray(res.notifications) ? res.notifications : [];
    appState.ownerDashboard.payments = Array.isArray(res.payments) ? res.payments : [];
    appState.subscriptionSummary = subSum && subSum.ok ? subSum : null;
    appState.performanceOverview = perf && perf.ok ? perf : null;
    updateNavNotificationBadges(null, Number(res.stats?.unreadNotifications || 0));
    switchOwnerSection(appState.ownerDashboard.section || 'overview');
    renderOwnerDashboard();
  }

  // Professional sees the 30-day overview; Business Plus also gets weekly trend, cities and CSV.
  function renderPerformanceOverview() {
    const panel = dom.ownerPerformancePanel;
    if (!panel) return;
    const perf = appState.performanceOverview;
    const show = Boolean(perf && perf.level && perf.level !== 'basic');
    panel.classList.toggle('hidden', !show);
    if (!show) {
      panel.innerHTML = '';
      return;
    }

    const advanced = perf.level === 'advanced';
    const props = Array.isArray(perf.properties) ? perf.properties : [];
    const change = (now, before) => {
      const n = Number(now || 0);
      const b = Number(before || 0);
      if (!b) return n ? 'No activity in the 30 days before' : 'No activity yet';
      const pct = Math.round(((n - b) / b) * 100);
      return pct === 0 ? 'Same as the 30 days before' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs the 30 days before`;
    };
    const table = (heads, rows) => `<div class="analytics-table-scroll"><table class="analytics-table">
        <thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>`;
    const quiet = props.filter((p) => Number(p.enquiries) === 0).length;
    const totalUnits = props.reduce((sum, p) => sum + Number(p.units || 0), 0);
    const vacantUnits = props.reduce((sum, p) => sum + Math.min(Number(p.vacant || 0), Number(p.units || 0)), 0);
    const occupancy = totalUnits ? Math.round(((totalUnits - vacantUnits) / totalUnits) * 100) : 0;

    let advancedHtml = '';
    if (advanced) {
      const cities = new Map();
      props.forEach((p) => {
        const c = cities.get(p.city) || { properties: 0, views: 0, enquiries: 0, vacant: 0 };
        c.properties += 1;
        c.views += Number(p.views || 0);
        c.enquiries += Number(p.enquiries || 0);
        c.vacant += Number(p.vacant || 0);
        cities.set(p.city, c);
      });
      const weekly = Array.isArray(perf.weekly) ? perf.weekly : [];
      advancedHtml = `
        <h4 style="margin:18px 0 8px;">Last 8 weeks</h4>
        ${table(['Week from', 'Views', 'Enquiries'], weekly.map((w) => [escapeHtml(formatShortSubDate(w.weekStart)), Number(w.views), Number(w.enquiries)]))}
        <h4 style="margin:18px 0 8px;">By city</h4>
        ${table(['City', 'Properties', 'Views', 'Enquiries', 'Vacant'], [...cities].map(([city, c]) => [escapeHtml(city || '—'), c.properties, c.views, c.enquiries, c.vacant]))}
      `;
    }

    panel.innerHTML = `
      <div class="owner-dash-toolbar" style="margin:0 0 12px;">
        <div>
          <h3 class="admin-section-heading" style="margin:0;">${advanced ? 'Advanced Performance Overview' : 'Performance Overview'}</h3>
          <p class="muted" style="font-size:0.84rem;margin:2px 0 0;">Live properties, last 30 days. Included in your plan.</p>
        </div>
        ${advanced && props.length ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-performance-csv">Download CSV</button>' : ''}
      </div>
      <div class="owner-kpi-grid" style="margin-bottom:14px;">
        <div class="owner-kpi-card"><span class="owner-kpi-label">Views</span><strong class="owner-kpi-val">${Number(perf.views || 0)}</strong><small class="owner-kpi-sub">${change(perf.views, perf.prevViews)}</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Enquiries</span><strong class="owner-kpi-val">${Number(perf.enquiries || 0)}</strong><small class="owner-kpi-sub">${change(perf.enquiries, perf.prevEnquiries)}</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Occupancy</span><strong class="owner-kpi-val">${occupancy}%</strong><small class="owner-kpi-sub">${vacantUnits} of ${totalUnits} units vacant</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">No Enquiries</span><strong class="owner-kpi-val">${quiet}</strong><small class="owner-kpi-sub">of ${props.length} live ${props.length === 1 ? 'property' : 'properties'}</small></div>
      </div>
      ${props.length
        ? table(['Property', 'Views', 'Enquiries', 'Vacant'], (advanced ? props : props.slice(0, 5)).map((p) => [`<strong>${escapeHtml(p.title)}</strong><br/><small class="muted">${escapeHtml(p.city || '')}</small>`, Number(p.views), Number(p.enquiries), `${Number(p.vacant)} / ${Number(p.units)}`]))
        : '<div class="admin-empty">Your live properties will appear here.</div>'}
      ${advancedHtml}
    `;

    document.getElementById('btn-performance-csv')?.addEventListener('click', () => {
      const cell = (v) => {
        const text = String(v ?? '');
        return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
      };
      const rows = [['Property', 'City', 'Views (30 days)', 'Views (previous 30 days)', 'Enquiries (30 days)', 'Vacant', 'Units']]
        .concat(props.map((p) => [p.title, p.city, p.views, p.prevViews, p.enquiries, p.vacant, p.units]));
      const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `himnivas-performance-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  function formatShortSubDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function renderOwnerBookings() {
    const bookings = appState.ownerDashboard.bookings || [];
    const filter = appState.ownerDashboard.bookingFilter || 'all';
    const q = (appState.ownerDashboard.bookingQuery || '').trim().toLowerCase();

    if (dom.ownerBookingFilters) {
      dom.ownerBookingFilters.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.ownerBookingFilter === filter);
      });
    }

    const filtered = bookings.filter((b) => {
      if (filter === 'new' && b.bookingStatus !== 'Request Submitted') return false;
      if (filter === 'pending' && !['Pending Owner Approval', 'Visit Scheduled'].includes(b.bookingStatus)) return false;
      if (filter === 'accepted' && b.bookingStatus !== 'Accepted') return false;
      if (filter === 'confirmed' && b.bookingStatus !== 'Booking Confirmed') return false;
      if (filter === 'rejected' && b.bookingStatus !== 'Rejected') return false;
      if (filter === 'cancelled' && b.bookingStatus !== 'Cancelled') return false;
      if (q) {
        const hay = `${b.bookingCode} ${b.propertyTitle} ${b.propertyCode} ${b.guestName} ${b.guestMobile} ${b.guestEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!dom.ownerBookingsList) return;
    if (!filtered.length) {
      dom.ownerBookingsList.innerHTML = `<div class="admin-empty">${bookings.length ? 'No booking requests match this filter.' : 'No booking requests received yet.'}</div>`;
      return;
    }

    dom.ownerBookingsList.innerHTML = filtered.map((b) => {
      const st = getBookingStatusMeta(b.bookingStatus);
      const isOpen = ['Request Submitted', 'Pending Owner Approval', 'Visit Scheduled'].includes(b.bookingStatus);
      const isAccepted = b.bookingStatus === 'Accepted';
      const isConfirmed = b.bookingStatus === 'Booking Confirmed';
      const ver = b.verification || {};

      let verificationBlock = '';
      if (isAccepted) {
        if (ver.isExpired) {
          verificationBlock = `<div class="form-error" style="margin-top:8px;">Confirmation code expired. Re-accept the request to issue a fresh code, or cancel.</div>`;
        } else if (ver.isLocked) {
          verificationBlock = `<div class="form-error" style="margin-top:8px;">Verification locked (${Number(ver.attempts)}/${Number(ver.maxAttempts)} incorrect attempts).</div>`;
        } else {
          verificationBlock = `
            <div class="booking-waiting-box" style="margin-top:8px;">
              <strong>Waiting for Customer Confirmation</strong>
              <span style="display:block;font-size:0.78rem;color:var(--slate-600);">Ask ${escapeHtml(b.guestName)} for their 6-digit HimNivas confirmation code (${Math.max(0, Number(ver.maxAttempts || 5) - Number(ver.attempts || 0))} attempts left).</span>
              <form class="booking-verify-inline owner-verify-code-form" data-booking-id="${escapeHtml(b.id)}">
                <input type="text" class="text-input owner-verify-code-input" maxlength="6" inputmode="numeric" placeholder="6-digit code" required />
                <button type="submit" class="btn btn-primary btn-sm">Verify Confirmation Code</button>
              </form>
            </div>
          `;
        }
      } else if (isConfirmed) {
        verificationBlock = `
          <div class="booking-verified-banner" style="margin-top:8px;">
            <strong>Booking Successfully Verified Through HimNivas</strong>
            <span style="display:block;font-size:0.78rem;margin-top:2px;">
              Booking ID: <code>${escapeHtml(b.bookingCode)}</code> · Verified: ${escapeHtml(formatBookingDateTime(ver.verifiedAt || b.confirmedAt))} ·
              Property: ${escapeHtml(b.propertyTitle)} · Customer: ${escapeHtml(b.guestName)}
            </span>
          </div>
        `;
      }

      return `
        <article class="owner-dash-card">
          <div class="admin-item-top">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="prop-id-pill">${escapeHtml(b.bookingCode)}</span>
                <span class="pg-chip-indigo">${escapeHtml(b.propertyCode)}</span>
              </div>
              <h3>${escapeHtml(b.propertyTitle)}</h3>
              <p class="admin-item-meta">
                Customer: <strong>${escapeHtml(b.guestName)}</strong> ·
                <a href="tel:+91${escapeHtml(b.guestMobile)}">+91 ${escapeHtml(b.guestMobile)}</a> ·
                ${escapeHtml(b.guestEmail)}
              </p>
              <p class="admin-item-meta">
                Check-in: <strong>${escapeHtml(formatBookingDate(b.checkInDate))}</strong> ·
                Duration: <strong>${escapeHtml(b.durationOfStay)}</strong> ·
                Rooms/Beds: <strong>${Number(b.roomsRequired)}</strong> ·
                Guests: <strong>${Number(b.guestsCount)}</strong>
              </p>
              <p class="admin-item-submeta">
                Requested: ${escapeHtml(formatBookingDateTime(b.createdAt))}
                ${b.visitScheduledAt ? ` · Visit: <strong>${escapeHtml(formatBookingDateTime(b.visitScheduledAt))}</strong>` : ''}
              </p>
              ${b.additionalRequirements ? `<p class="admin-item-submeta">Note: ${escapeHtml(b.additionalRequirements)}</p>` : ''}
            </div>
            <span class="bstatus-badge ${st.cls}">${escapeHtml(st.label)}</span>
          </div>

          ${verificationBlock}

          <div class="owner-dash-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-ob-action="view" data-id="${escapeHtml(b.id)}">View Details</button>
            ${isOpen ? `<button type="button" class="btn btn-primary btn-sm" data-ob-action="accept" data-id="${escapeHtml(b.id)}">Accept Request</button>` : ''}
            ${isOpen ? `<button type="button" class="btn btn-secondary btn-sm" data-ob-action="request_info" data-id="${escapeHtml(b.id)}">Request More Info</button>` : ''}
            ${isOpen ? `<button type="button" class="btn btn-secondary btn-sm" data-ob-action="schedule_visit" data-id="${escapeHtml(b.id)}">Schedule Visit</button>` : ''}
            ${isAccepted ? `<button type="button" class="btn btn-primary btn-sm" data-ob-action="view" data-id="${escapeHtml(b.id)}">Verify Code</button>` : ''}
            ${(isOpen || isAccepted) ? `<button type="button" class="btn btn-danger-outline btn-sm" data-ob-action="reject" data-id="${escapeHtml(b.id)}">Reject Request</button>` : ''}
            ${(isOpen || isAccepted) ? `<button type="button" class="btn btn-ghost btn-sm" data-ob-action="cancel" data-id="${escapeHtml(b.id)}">Mark as Cancelled</button>` : ''}
          </div>
        </article>
      `;
    }).join('');
  }

  function openOwnerBookingModal(b) {
    if (!dom.ownerBookingModal || !dom.obmBody || !b) return;
    appState.activeOwnerBookingId = b.id;
    const st = getBookingStatusMeta(b.bookingStatus);
    const isOpen = ['Request Submitted', 'Pending Owner Approval', 'Visit Scheduled'].includes(b.bookingStatus);
    const isAccepted = b.bookingStatus === 'Accepted';
    const isConfirmed = b.bookingStatus === 'Booking Confirmed';
    const ver = b.verification || {};

    if (dom.obmStatusBadge) {
      dom.obmStatusBadge.className = `bstatus-badge ${st.cls}`;
      dom.obmStatusBadge.textContent = st.label;
    }
    if (dom.obmTitle) dom.obmTitle.textContent = `${b.bookingCode} · ${b.propertyTitle}`;
    if (dom.obmSubtitle) dom.obmSubtitle.textContent = `Customer: ${b.guestName} (+91 ${b.guestMobile}) · Requested ${formatBookingDateTime(b.createdAt)}`;

    dom.obmBody.innerHTML = `
      <div class="review-section-card">
        <div class="review-section-head"><h4>Customer &amp; Request Information</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Booking ID</span><strong>${escapeHtml(b.bookingCode)}</strong></div>
          <div class="review-kv-item"><span>Property</span><strong>${escapeHtml(b.propertyTitle)} (${escapeHtml(b.propertyCode)})</strong></div>
          <div class="review-kv-item"><span>Customer Name</span><strong>${escapeHtml(b.guestName)}</strong></div>
          <div class="review-kv-item"><span>Mobile</span><strong><a href="tel:+91${escapeHtml(b.guestMobile)}">+91 ${escapeHtml(b.guestMobile)}</a></strong></div>
          <div class="review-kv-item"><span>Email</span><strong>${escapeHtml(b.guestEmail)}</strong></div>
          <div class="review-kv-item"><span>Check-in Date</span><strong>${escapeHtml(formatBookingDate(b.checkInDate))}</strong></div>
          <div class="review-kv-item"><span>Expected Stay</span><strong>${escapeHtml(b.durationOfStay)}</strong></div>
          <div class="review-kv-item"><span>Rooms / Beds</span><strong>${Number(b.roomsRequired)}</strong></div>
          <div class="review-kv-item"><span>Guests</span><strong>${Number(b.guestsCount)}</strong></div>
        </div>
        ${b.additionalRequirements ? `<p style="margin-top:8px;font-size:0.84rem;"><strong>Customer Requirements:</strong> ${escapeHtml(b.additionalRequirements)}</p>` : ''}
      </div>

      ${isAccepted ? `
        <div class="booking-waiting-box">
          <strong>Booking Verification Section · Waiting for Customer Confirmation</strong>
          <p style="font-size:0.82rem;margin:4px 0 8px;">Enter the 6-digit confirmation code shown by ${escapeHtml(b.guestName)}. Code expires ${escapeHtml(formatBookingDateTime(ver.expiresAt))}.</p>
          <form class="booking-verify-inline owner-verify-code-form" data-booking-id="${escapeHtml(b.id)}">
            <input type="text" class="text-input owner-verify-code-input" maxlength="6" inputmode="numeric" placeholder="000000" required />
            <button type="submit" class="btn btn-primary btn-sm">Verify &amp; Confirm Booking</button>
          </form>
        </div>
      ` : ''}

      ${isConfirmed ? `
        <div class="booking-verified-banner">
          <strong>Booking Successfully Verified Through HimNivas</strong>
          <div class="review-kv-grid" style="margin-top:8px;">
            <div class="review-kv-item"><span>Booking ID</span><strong>${escapeHtml(b.bookingCode)}</strong></div>
            <div class="review-kv-item"><span>Verification Date</span><strong>${escapeHtml(formatBookingDateTime(ver.verifiedAt || b.confirmedAt))}</strong></div>
            <div class="review-kv-item"><span>Property Name</span><strong>${escapeHtml(b.propertyTitle)}</strong></div>
            <div class="review-kv-item"><span>Customer Name</span><strong>${escapeHtml(b.guestName)}</strong></div>
          </div>
        </div>
      ` : ''}

      ${(isOpen || isAccepted) ? `
        <div class="review-section-card">
          <div class="review-section-head"><h4>Owner Actions</h4></div>
          <div class="form-field" style="margin-bottom:10px;">
            <label for="obm-action-note" class="field-label">Message / Reason / Visit Instructions</label>
            <input type="text" id="obm-action-note" class="text-input" maxlength="300" placeholder="Optional note for Accept/Reject, or required question for Request Info..." />
          </div>
          ${isOpen ? `
            <div class="form-field" style="margin-bottom:10px;">
              <label for="obm-visit-datetime" class="field-label">Schedule Visit Date &amp; Time (for Schedule Visit action)</label>
              <input type="datetime-local" id="obm-visit-datetime" class="text-input" />
            </div>
          ` : ''}
          <div class="owner-dash-actions" style="border-top:0;padding-top:4px;">
            ${isOpen ? `<button type="button" class="btn btn-primary btn-sm" data-obm-submit="accept" data-id="${escapeHtml(b.id)}">Accept Request</button>` : ''}
            ${isOpen ? `<button type="button" class="btn btn-secondary btn-sm" data-obm-submit="request_info" data-id="${escapeHtml(b.id)}">Request More Info</button>` : ''}
            ${isOpen ? `<button type="button" class="btn btn-secondary btn-sm" data-obm-submit="schedule_visit" data-id="${escapeHtml(b.id)}">Schedule Visit</button>` : ''}
            <button type="button" class="btn btn-danger-outline btn-sm" data-obm-submit="reject" data-id="${escapeHtml(b.id)}">Reject Request</button>
            <button type="button" class="btn btn-ghost btn-sm" data-obm-submit="cancel" data-id="${escapeHtml(b.id)}">Mark as Cancelled</button>
          </div>
        </div>
      ` : ''}

      <div class="review-section-card">
        <div class="review-section-head"><h4>Permanent Booking Activity Record</h4></div>
        ${renderBookingTimelineHtml(b.timeline)}
      </div>
    `;
    dom.ownerBookingModal.classList.remove('hidden');
  }

  function renderOwnerDashboard() {
    const owner = appState.ownerDashboard.owner;
    const listings = appState.ownerDashboard.listings || [];
    const bookings = appState.ownerDashboard.bookings || [];
    const enquiries = appState.ownerDashboard.enquiries || [];
    const notifications = appState.ownerDashboard.notifications || [];
    const stats = appState.ownerDashboard.stats || {};
    const ownerPayments = appState.ownerDashboard.payments || [];
    const authUser = DataService.getAuthUser();

    if (dom.sideCountProperties) dom.sideCountProperties.textContent = String(listings.length);
    if (dom.sideCountBookings) dom.sideCountBookings.textContent = String(bookings.length);
    if (dom.sideCountEnquiries) dom.sideCountEnquiries.textContent = String(enquiries.length);
    const unreadNotifs = notifications.filter((n) => !n.isRead).length;
    if (dom.sideCountNotifications) {
      dom.sideCountNotifications.textContent = String(unreadNotifs);
      dom.sideCountNotifications.classList.toggle('hidden', unreadNotifs <= 0);
    }
    updateNavNotificationBadges(null, unreadNotifs);

    if (dom.ownerProfileStrip) {
      const displayOwner = owner || {
        ownerName: authUser?.name || 'Property Owner',
        mobileNumber: authUser?.phone || '',
        whatsappNumber: authUser?.phone || '',
        email: '',
        ownerType: 'Individual',
        isVerified: true
      };
      dom.ownerProfileStrip.classList.remove('hidden');
      dom.ownerProfileStrip.innerHTML = `
        <span><strong>Owner:</strong> ${escapeHtml(displayOwner.ownerName)} (${escapeHtml(displayOwner.ownerType)})</span>
        <span><strong>Mobile:</strong> +91 ${escapeHtml(displayOwner.mobileNumber)}</span>
        ${displayOwner.whatsappNumber ? `<span><strong>WhatsApp:</strong> +91 ${escapeHtml(displayOwner.whatsappNumber)}</span>` : ''}
        ${displayOwner.email ? `<span><strong>Email:</strong> ${escapeHtml(displayOwner.email)}</span>` : ''}
        <span><strong>Total Properties:</strong> ${listings.length}</span>
      `;
    }

    if (dom.ownerOverviewKpis) {
      dom.ownerOverviewKpis.innerHTML = `
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Total Properties</span>
          <strong class="owner-kpi-val">${Number(stats.totalProperties ?? listings.length)}</strong>
          <small class="owner-kpi-sub">${Number(stats.activeProperties ?? 0)} active live</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Active Properties</span>
          <strong class="owner-kpi-val">${Number(stats.activeProperties ?? 0)}</strong>
          <small class="owner-kpi-sub">${Number(stats.pendingApproval ?? 0)} pending approval</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Pending Approval</span>
          <strong class="owner-kpi-val">${Number(stats.pendingApproval ?? 0)}</strong>
          <small class="owner-kpi-sub">Awaiting review</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Total Property Views</span>
          <strong class="owner-kpi-val">${Number(stats.totalViews ?? 0)}</strong>
          <small class="owner-kpi-sub">${Number(stats.uniqueVisitors ?? 0)} unique visitors</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Total Enquiries</span>
          <strong class="owner-kpi-val">${Number(stats.totalEnquiries ?? 0)}</strong>
          <small class="owner-kpi-sub">${Number(stats.whatsappClicks ?? 0)} WhatsApp · ${Number(stats.callClicks ?? 0)} Call</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Total Booking Requests</span>
          <strong class="owner-kpi-val">${Number(stats.totalBookings ?? bookings.length)}</strong>
          <small class="owner-kpi-sub">${Number(stats.newRequests ?? 0)} new · ${Number(stats.acceptedBookings ?? 0)} accepted</small>
        </div>
        <div class="owner-kpi-card">
          <span class="owner-kpi-label">Confirmed Bookings</span>
          <strong class="owner-kpi-val">${Number(stats.confirmedBookings ?? 0)}</strong>
          <small class="owner-kpi-sub">${Number(stats.conversionRate ?? 0)}% view-to-confirmed</small>
        </div>
      `;
    }

    if (dom.ownerOverviewRecentBookings) {
      const recent = bookings.slice(0, 4);
      dom.ownerOverviewRecentBookings.innerHTML = recent.length
        ? recent.map((b) => {
            const st = getBookingStatusMeta(b.bookingStatus);
            return `
              <article class="admin-item-card admin-compact-card">
                <div class="admin-item-top">
                  <div>
                    <span class="prop-id-pill">${escapeHtml(b.bookingCode)}</span>
                    <strong style="margin-left:6px;">${escapeHtml(b.propertyTitle)}</strong>
                    <p class="admin-item-submeta">${escapeHtml(b.guestName)} (+91 ${escapeHtml(b.guestMobile)}) · Check-in ${escapeHtml(formatBookingDate(b.checkInDate))}</p>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="bstatus-badge ${st.cls}">${escapeHtml(st.label)}</span>
                    <button type="button" class="btn btn-secondary btn-xs" data-ob-action="view" data-id="${escapeHtml(b.id)}">Open</button>
                  </div>
                </div>
              </article>
            `;
          }).join('')
        : '<div class="admin-empty">No booking requests yet.</div>';
    }

    const filter = appState.ownerDashboard.filter || 'all';
    if (dom.ownerDashFilters) {
      dom.ownerDashFilters.querySelectorAll('.filter-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.dashFilter === filter);
      });
    }

    const filtered = listings.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'inactive') return item.status === 'inactive' || item.status === 'hidden';
      return item.status === filter;
    });

    if (dom.ownerDashList) {
      if (!filtered.length) {
        dom.ownerDashList.innerHTML = `
          <div class="admin-empty">
            ${listings.length ? 'No properties match this status filter.' : 'You have not listed any properties yet. Click "+ Add New Property" above to publish your first listing.'}
          </div>
        `;
      } else {
        const statusMap = {
          draft: { cls: 'badge-draft', label: 'Draft' },
          pending: { cls: 'badge-pending', label: 'Pending Review' },
          approved: { cls: 'badge-approved', label: 'Approved · Live' },
          rejected: { cls: 'badge-rejected', label: 'Rejected' },
          inactive: { cls: 'badge-hidden', label: 'Inactive' },
          hidden: { cls: 'badge-hidden', label: 'Inactive' }
        };

        dom.ownerDashList.innerHTML = filtered
          .map((item) => {
            const st = statusMap[item.status] || statusMap.pending;
            const catLabel = PROPERTY_CATEGORIES[item.propertyCategory]?.label || item.roomType || 'Property';
            const thumb = Array.isArray(item.photos) && item.photos[0] ? item.photos[0] : createPlaceholderRoomVisual(item);
            const priceSuffix = item.priceUnit === 'night' ? '/night' : '/mo';
            const isLive = item.status === 'approved';
            const isInactive = item.status === 'inactive' || item.status === 'hidden';
            const isExpired = Boolean(item.isExpired || (item.planExpiresAt && new Date(item.planExpiresAt).getTime() <= Date.now()));
            const daysLeft = item.planExpiresAt
              ? Math.ceil((new Date(item.planExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
              : null;
            const hasPendingRenewal = Boolean(item.hasPendingRenewal) || (
              item.status !== 'pending' &&
              ownerPayments.some((p) => p.listingId === item.id && p.paymentStatus === 'pending_verification')
            );
            const showRenew =
              item.status !== 'draft' &&
              !hasPendingRenewal &&
              appState.pricing?.listingFeeEnabled !== false &&
              !appState.pricing?.isFounderBypass;

            let subBadgeHtml = '';
            if (item.status !== 'draft') {
              if (hasPendingRenewal) {
                subBadgeHtml = '<span class="admin-status-badge badge-pending">Renewal Verification Pending</span>';
              } else if (isExpired) {
                subBadgeHtml = `<span class="admin-status-badge badge-rejected">Expired (${escapeHtml(formatShortSubDate(item.planExpiresAt))})</span>`;
              } else if (item.planExpiresAt) {
                const cls = daysLeft !== null && daysLeft <= 5 ? 'badge-pending' : 'badge-verified';
                subBadgeHtml = `<span class="admin-status-badge ${cls}">Plan Valid Until ${escapeHtml(formatShortSubDate(item.planExpiresAt))}${daysLeft !== null ? ` (${daysLeft}d left)` : ''}</span>`;
              } else if (item.listingPlan === 'free') {
                subBadgeHtml = '<span class="admin-status-badge badge-verified">Free Plan · No expiry</span>';
              }
            }

            return `
              <article class="owner-dash-card">
                <div class="owner-dash-card-main">
                  <img src="${escapeHtml(thumb)}" alt="${escapeHtml(item.title)}" class="admin-thumb" loading="lazy" />
                  <div class="admin-item-body">
                    <div class="admin-item-top">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                          <span class="prop-id-pill">ID: ${escapeHtml(item.propertyCode || item.id)}</span>
                          <span class="pg-chip-indigo">${escapeHtml(catLabel)}</span>
                        </div>
                        <h3>${escapeHtml(item.title)}</h3>
                      </div>
                      <div class="admin-badge-row">
                        <span class="admin-status-badge ${st.cls}">${st.label}</span>
                        ${subBadgeHtml}
                        ${item.isVerified ? '<span class="admin-status-badge badge-verified">HimNivas Verified</span>' : ''}
                        ${item.isFeatured ? '<span class="admin-status-badge badge-featured">Featured</span>' : ''}
                      </div>
                    </div>
                    <p class="admin-item-meta">
                      <strong>${escapeHtml(item.area)}</strong> ·
                      Rent: <strong>${formatINR(item.rent)}${priceSuffix}</strong> (Deposit ${formatINR(item.deposit)}) ·
                      Availability: <strong>${Number(item.vacantBeds)} / ${Number(item.totalUnits || item.vacantBeds)}</strong> (${escapeHtml(item.availabilityStatus || 'available')})
                    </p>
                    <div class="owner-prop-metrics">
                      <span class="owner-prop-metric-pill">Views: <strong>${Number(item.viewsCount || 0)}</strong></span>
                      <span class="owner-prop-metric-pill">Enquiries: <strong>${Number(item.contactClicks || 0)}</strong></span>
                      <span class="owner-prop-metric-pill">Booking Requests: <strong>${Number(item.bookingRequestsCount || 0)}</strong></span>
                      <span class="owner-prop-metric-pill">Confirmed: <strong>${Number(item.confirmedBookingsCount || 0)}</strong></span>
                    </div>
                    ${
                      isExpired
                        ? `<div class="form-error" style="margin-top:6px;">Subscription expired — renew ${escapeHtml(getRenewPlan(item).name)} (${formatPaiseInr(getRenewPlan(item).sellingPricePaise)}) to make this listing visible to renters.</div>`
                        : ''
                    }
                    ${
                      item.status === 'rejected' && item.rejectionReason
                        ? `<div class="form-error" style="margin-top:6px;">Rejection Reason: ${escapeHtml(item.rejectionReason)}</div>`
                        : ''
                    }
                  </div>
                </div>
                <div class="owner-dash-actions">
                  ${item.status !== 'draft' ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-action="view" data-id="${escapeHtml(item.id)}">View Property</button>` : ''}
                  <button type="button" class="btn btn-primary btn-sm" data-dash-action="edit" data-id="${escapeHtml(item.id)}">${item.status === 'draft' ? 'Resume Draft' : 'Edit Property'}</button>
                  ${item.status !== 'draft' ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-action="availability" data-id="${escapeHtml(item.id)}">Manage Availability</button>` : ''}
                  ${
                    isLive
                      ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-action="deactivate" data-id="${escapeHtml(item.id)}">Deactivate</button>`
                      : isInactive && !isExpired
                        ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-action="activate" data-id="${escapeHtml(item.id)}">Activate</button>`
                        : ''
                  }
                  ${
                    showRenew
                      ? `<button type="button" class="btn btn-secondary btn-sm" data-dash-action="renew" data-id="${escapeHtml(item.id)}">${isExpired ? 'Renew &amp; Reactivate' : 'Renew'} ${escapeHtml(getRenewPlan(item).name)} · ${formatPaiseInr(getRenewPlan(item).sellingPricePaise)}</button>`
                      : ''
                  }
                  <button type="button" class="btn btn-danger-outline btn-sm" data-dash-action="delete" data-id="${escapeHtml(item.id)}">Delete Property</button>
                </div>
              </article>
            `;
          })
          .join('');
      }
    }

    renderOwnerBookings();

    if (dom.ownerEnquiriesList) {
      dom.ownerEnquiriesList.innerHTML = enquiries.length
        ? enquiries.map((enq) => `
            <article class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <strong>${escapeHtml(enq.propertyTitle)}</strong> <span class="prop-id-pill">${escapeHtml(enq.propertyCode)}</span>
                  <p class="admin-item-submeta">${escapeHtml(enq.area)} · ${escapeHtml(formatBookingDateTime(enq.createdAt))}</p>
                </div>
                <span class="admin-status-badge ${enq.channel === 'whatsapp' ? 'badge-approved' : 'badge-verified'}">${enq.channel === 'whatsapp' ? 'WhatsApp Click' : 'Call Click'}</span>
              </div>
            </article>
          `).join('')
        : '<div class="admin-empty">No Call or WhatsApp enquiries recorded yet.</div>';
    }

    if (dom.ownerAnalyticsKpis) {
      dom.ownerAnalyticsKpis.innerHTML = `
        <div class="owner-kpi-card"><span class="owner-kpi-label">Property Views</span><strong class="owner-kpi-val">${Number(stats.totalViews ?? 0)}</strong><small class="owner-kpi-sub">Total detail &amp; booking page views</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Unique Visitors</span><strong class="owner-kpi-val">${Number(stats.uniqueVisitors ?? 0)}</strong><small class="owner-kpi-sub">Distinct browser visitors</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Contact Clicks</span><strong class="owner-kpi-val">${Number(stats.totalEnquiries ?? 0)}</strong><small class="owner-kpi-sub">${Number(stats.whatsappClicks ?? 0)} WhatsApp · ${Number(stats.callClicks ?? 0)} Call</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Booking Requests</span><strong class="owner-kpi-val">${Number(stats.totalBookings ?? 0)}</strong><small class="owner-kpi-sub">${Number(stats.acceptedBookings ?? 0)} accepted</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Verified Bookings</span><strong class="owner-kpi-val">${Number(stats.confirmedBookings ?? 0)}</strong><small class="owner-kpi-sub">Confirmed via 6-digit code</small></div>
        <div class="owner-kpi-card"><span class="owner-kpi-label">Conversion Rate</span><strong class="owner-kpi-val">${Number(stats.conversionRate ?? 0)}%</strong><small class="owner-kpi-sub">Confirmed / Views</small></div>
      `;
    }

    renderPerformanceOverview();

    if (dom.ownerAnalyticsTableWrap) {
      dom.ownerAnalyticsTableWrap.innerHTML = listings.length
        ? `<div class="analytics-table-scroll"><table class="analytics-table">
            <thead>
              <tr>
                <th>Property</th>
                <th>Views</th>
                <th>Unique Visitors</th>
                <th>WhatsApp</th>
                <th>Call</th>
                <th>Booking Requests</th>
                <th>Confirmed</th>
                <th>Conversion</th>
              </tr>
            </thead>
            <tbody>
              ${listings.map((l) => {
                const views = Number(l.viewsCount || 0);
                const conf = Number(l.confirmedBookingsCount || 0);
                const conv = views > 0 ? ((conf / views) * 100).toFixed(1) : '0.0';
                return `
                  <tr>
                    <td><strong>${escapeHtml(l.title)}</strong><br/><small class="muted">${escapeHtml(l.propertyCode || l.id)}</small></td>
                    <td>${views}</td>
                    <td>${Number(l.uniqueVisitors || 0)}</td>
                    <td>${Number(l.whatsappClicks || 0)}</td>
                    <td>${Number(l.callClicks || 0)}</td>
                    <td>${Number(l.bookingRequestsCount || 0)}</td>
                    <td><strong>${conf}</strong></td>
                    <td>${conv}%</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table></div>`
        : '<div class="admin-empty">List a property to start tracking analytics.</div>';
    }

    if (dom.ownerNotificationsList) {
      dom.ownerNotificationsList.innerHTML = notifications.length
        ? notifications.map((n) => `
            <article class="admin-item-card admin-compact-card ${n.isRead ? '' : 'notif-card-unread'}">
              <div class="admin-item-top">
                <div>
                  <h3>${escapeHtml(n.title)}</h3>
                  <p class="admin-item-meta">${escapeHtml(n.message)}</p>
                  <p class="admin-item-submeta">${escapeHtml(formatBookingDateTime(n.createdAt))}</p>
                </div>
                <div class="notif-actions">
                  <button type="button" class="btn btn-primary btn-xs" data-owner-notif-open="${escapeHtml(n.id)}">${n.bookingId ? 'View Booking' : n.listingId ? 'View Properties' : 'View Plan'}</button>
                  ${!n.isRead ? `<button type="button" class="btn btn-secondary btn-xs" data-owner-notif-read="${escapeHtml(n.id)}">Mark Read</button>` : '<span class="admin-status-badge badge-hidden">Read</span>'}
                </div>
              </div>
            </article>
          `).join('')
        : '<div class="admin-empty">No notifications yet.</div>';
    }

    if (dom.settingsOwnerName) {
      const displayOwner = owner || {
        ownerName: authUser?.name || '',
        mobileNumber: authUser?.phone || '',
        whatsappNumber: authUser?.phone || '',
        email: '',
        ownerType: 'Individual'
      };
      dom.settingsOwnerName.value = displayOwner.ownerName || '';
      if (dom.settingsOwnerType) dom.settingsOwnerType.value = displayOwner.ownerType || 'Individual';
      if (dom.settingsOwnerMobile) dom.settingsOwnerMobile.value = displayOwner.mobileNumber ? `+91 ${displayOwner.mobileNumber}` : '';
      if (dom.settingsOwnerWhatsapp) dom.settingsOwnerWhatsapp.value = (displayOwner.whatsappNumber || displayOwner.mobileNumber || '').replace(/\D/g, '');
      if (dom.settingsOwnerEmail) dom.settingsOwnerEmail.value = displayOwner.email || '';
    }

    if (dom.ownerSubscriptionCard) {
      const subSum = appState.subscriptionSummary;
      const usage = subSum?.slotUsage || appState.pricing?.ownerSlotUsage;
      const allSubs = Array.isArray(subSum?.subscriptions) ? subSum.subscriptions : [];
      // Show the package that is running now, not simply the last one bought
      const latestSub = allSubs.find((s) => usage?.subscriptionId && s.id === usage.subscriptionId) || allSubs[0] || null;
      const planFeatures = Array.isArray(usage?.features) ? usage.features : [];
      const featuresOn = usage?.hasActiveSubscription === true;
      const hasPrioritySupport = usage?.entitlements?.prioritySupport === true;
      if (usage || latestSub) {
        dom.ownerSubscriptionCard.classList.remove('hidden');
        const used = Number(usage?.usedSlots ?? 0);
        const limit = Number(usage?.propertyLimit ?? 1);
        const rem = Number(usage?.remainingSlots ?? Math.max(0, limit - used));
        const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
        const subStatusRaw = latestSub?.status || usage?.subscriptionStatus || 'none';
        const subStatusMap = {
          active: { cls: 'badge-approved', label: 'Active Subscription' },
          paid_pending_approval: { cls: 'badge-pending', label: 'Paid · Pending Admin Approval' },
          pending: { cls: 'badge-pending', label: 'Pending Approval' },
          expired: { cls: 'badge-rejected', label: 'Expired' },
          rejected: { cls: 'badge-rejected', label: 'Rejected' },
          refunded: { cls: 'badge-hidden', label: 'Refunded' },
          cancelled: { cls: 'badge-hidden', label: 'Replaced' },
          none: { cls: 'badge-draft', label: 'Free Tier / Not Purchased' }
        };
        const stInfo = subStatusMap[subStatusRaw] || subStatusMap.none;
        const regularPaise = Number(latestSub?.regularPricePaise ?? usage?.regularPricePaise ?? 0);
        const discountPaise = Number(latestSub?.discountPaise ?? usage?.discountPaise ?? 0);
        const paidPaise = Number(latestSub?.amountPaidPaise ?? usage?.amountPaidPaise ?? 0);
        const payStatusLabel = paidPaise > 0
          ? (subStatusRaw === 'refunded' ? 'Refunded' : 'Verified Paid')
          : (usage?.planCode === 'free' ? 'Free (₹0)' : 'Not Paid Yet');
        const couponCode = latestSub?.couponCode || usage?.couponCode || '';
        const refId = latestSub?.paymentRef || usage?.paymentRef || '';
        const actDate = latestSub?.activatedAt || usage?.activatedAt;
        const expDate = latestSub?.expiresAt || usage?.expiresAt;
        const daysLeft = latestSub?.daysRemaining ?? usage?.daysRemaining;

        dom.ownerSubscriptionCard.innerHTML = `
          <div class="owner-dash-toolbar" style="margin:0 0 10px;">
            <div>
              <h3 class="admin-section-heading" style="margin:0;">My Subscription &amp; Property Slots</h3>
              <p class="muted" style="font-size:0.84rem;margin:2px 0 0;">Package: <strong>${escapeHtml(usage?.planName || latestSub?.planName || 'Free Listing')}</strong></p>
            </div>
            <span class="admin-status-badge ${stInfo.cls}">${escapeHtml(stInfo.label)}</span>
          </div>
          <div class="slot-progress-wrap">
            <div style="display:flex;justify-content:space-between;font-size:0.85rem;">
              <span>Property Slot Usage: <strong>${used} / ${limit} properties used</strong></span>
              <strong>${rem} remaining</strong>
            </div>
            <div class="slot-progress-track"><div class="slot-progress-fill" style="width:${pct}%;"></div></div>
          </div>
          <div class="sub-summary-grid">
            <div class="sub-metric-box"><span>Regular Price</span><strong>${formatPaiseInr(regularPaise)}</strong></div>
            <div class="sub-metric-box"><span>Coupon Discount</span><strong>${discountPaise > 0 ? `- ${formatPaiseInr(discountPaise)} (${escapeHtml(couponCode)})` : 'None'}</strong></div>
            <div class="sub-metric-box"><span>Amount Paid</span><strong>${formatPaiseInr(paidPaise)}</strong></div>
            <div class="sub-metric-box"><span>Payment Status</span><strong>${escapeHtml(payStatusLabel)}</strong></div>
            <div class="sub-metric-box"><span>Activation Date</span><strong>${actDate ? escapeHtml(formatShortSubDate(actDate)) : 'On Admin Approval'}</strong></div>
            <div class="sub-metric-box"><span>Expiration Date</span><strong>${expDate ? `${escapeHtml(formatShortSubDate(expDate))}${daysLeft !== null ? ` (${daysLeft}d left)` : ''}` : (usage?.planCode === 'free' ? 'No expiry' : 'N/A')}</strong></div>
            ${refId ? `<div class="sub-metric-box"><span>Transaction Ref</span><strong><code>${escapeHtml(refId)}</code></strong></div>` : ''}
          </div>
          ${featuresOn && planFeatures.length ? `
            <div style="margin:0 0 12px;">
              <span class="field-label" style="display:block;margin-bottom:6px;">Included and active</span>
              <div class="admin-badge-row" style="justify-content:flex-start;">${planFeatures.map((f) => `<span class="admin-status-badge badge-approved">✓ ${escapeHtml(f)}</span>`).join('')}</div>
            </div>
          ` : ''}
          <div class="owner-dash-actions" style="margin-top:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="btn-sub-add-property">${rem > 0 && limit > 1 ? `+ Add Next Property (${rem} of ${limit} left · ₹0)` : '+ Add Property'}</button>
            <a href="./pricing.html?orderType=upgrade" class="btn btn-secondary btn-sm" style="text-decoration:none;">Upgrade Plan</a>
            <a href="./pricing.html?plan=${encodeURIComponent(usage?.planCode && usage.planCode !== 'free' ? usage.planCode : 'monthly')}&orderType=renewal" class="btn btn-secondary btn-sm" style="text-decoration:none;">Renew Plan</a>
            ${hasPrioritySupport ? `<a class="btn btn-secondary btn-sm" style="text-decoration:none;" href="mailto:himnivas@gmail.com?subject=${encodeURIComponent(`[PRIORITY] ${usage.planName} support`)}&body=${encodeURIComponent(`Registered mobile: ${authUser?.phone || ''}\nPlan: ${usage.planName}\n\nHow can we help?\n`)}">Priority Support</a>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" id="btn-sub-view-payments">View Payment Details</button>
          </div>
          ${rem > 0 && limit > 1 && (subStatusRaw === 'active' || subStatusRaw === 'paid_pending_approval') ? `
            <p class="field-help" style="margin-top:8px;color:#166534;font-weight:600;">
              Your ${escapeHtml(usage?.planName || 'Multi-Property')} pack has <strong>${rem}</strong> unused slots ready — click "+ Add Next Property" above anytime to list more properties at ₹0 extra charge.
            </p>
          ` : ''}
        `;
        document.getElementById('btn-sub-add-property')?.addEventListener('click', () => {
          if (rem <= 0) {
            showToast(`Your plan limit (${used}/${limit}) is full. Please upgrade your plan.`, 'info');
            window.location.href = './pricing.html?orderType=upgrade';
            return;
          }
          switchTab('onboard');
        });
        document.getElementById('btn-sub-view-payments')?.addEventListener('click', () => {
          dom.ownerPaymentsSection?.classList.remove('hidden');
          dom.ownerPaymentsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } else {
        dom.ownerSubscriptionCard.classList.add('hidden');
      }
    }

    if (dom.ownerPaymentsSection && dom.ownerPaymentsList) {
      const saasTxns = Array.isArray(appState.subscriptionSummary?.transactions) ? appState.subscriptionSummary.transactions : [];
      const combinedCount = saasTxns.length + ownerPayments.length;
      dom.ownerPaymentsSection.classList.toggle('hidden', combinedCount === 0);
      if (combinedCount > 0) {
        const payStatusMap = {
          verified: { cls: 'badge-approved', label: 'Paid & Verified' },
          paid: { cls: 'badge-approved', label: 'Paid & Verified' },
          free_coupon: { cls: 'badge-approved', label: 'Free Coupon' },
          pending_verification: { cls: 'badge-pending', label: 'Pending Verification' },
          created: { cls: 'badge-draft', label: 'Checkout Started' },
          failed: { cls: 'badge-rejected', label: 'Failed' },
          rejected: { cls: 'badge-rejected', label: 'Rejected' },
          refunded: { cls: 'badge-hidden', label: 'Refunded' }
        };
        const saasHtml = saasTxns.map((t) => {
          const ps = payStatusMap[t.status] || payStatusMap.verified;
          return `
            <article class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <h3>${escapeHtml(t.planName)} Package</h3>
                  <p class="admin-item-meta">
                    Paid: <strong>${formatPaiseInr(t.amountPaise)}</strong>
                    ${Number(t.discountPaise) > 0 ? ` (Regular ${formatPaiseInr(t.regularPricePaise)} · ${escapeHtml(t.couponCode)} -${formatPaiseInr(t.discountPaise)})` : ''}
                    ${t.razorpayPaymentId ? ` · Txn: <code>${escapeHtml(t.razorpayPaymentId)}</code>` : ''}
                    ${t.razorpayOrderId ? ` · Order: <code>${escapeHtml(t.razorpayOrderId)}</code>` : ''}
                  </p>
                  <p class="admin-item-submeta">
                    Date: ${escapeHtml(formatShortSubDate(t.verifiedAt || t.createdAt))}
                    ${t.failureReason ? ` · Note: ${escapeHtml(t.failureReason)}` : ''}
                  </p>
                </div>
                <span class="admin-status-badge ${ps.cls}">${ps.label}</span>
              </div>
            </article>
          `;
        }).join('');
        const legacyHtml = ownerPayments
          .map((p) => {
            const ps = payStatusMap[p.paymentStatus] || payStatusMap.pending_verification;
            return `
              <article class="admin-item-card admin-compact-card">
                <div class="admin-item-top">
                  <div>
                    <h3>${escapeHtml(p.listingTitle)} ${p.propertyCode ? `<span class="prop-id-pill">${escapeHtml(p.propertyCode)}</span>` : ''}</h3>
                    <p class="admin-item-meta">
                      Plan: <strong>${escapeHtml(p.planType)}</strong> ·
                      Amount: <strong>${formatINR(p.amountInr)}</strong> ·
                      Method: <strong>${escapeHtml((p.paymentMethod || 'upi').toUpperCase())}</strong>
                      ${p.paymentRef ? ` · Ref: <code>${escapeHtml(p.paymentRef)}</code>` : ''}
                    </p>
                    <p class="admin-item-submeta">
                      Date: ${escapeHtml(formatShortSubDate(p.createdAt))}
                      ${p.validUntil ? ` · Valid Until: ${escapeHtml(formatShortSubDate(p.validUntil))}` : ''}
                    </p>
                  </div>
                  <span class="admin-status-badge ${ps.cls}">${ps.label}</span>
                </div>
              </article>
            `;
          })
          .join('');
        dom.ownerPaymentsList.innerHTML = saasHtml + legacyHtml;
      }
    }
  }

  async function finalizeOwnerListingPublish(listingDraft, paymentMeta, btnEl, defaultBtnLabel) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = 'Publishing...';
    }
    let savedListing = listingDraft;
    try {
      savedListing = await DataService.addListing(listingDraft, paymentMeta, (done, total) => {
        showPhotoProgress(`Uploading photo ${done} of ${total}...`, (done / total) * 100);
      });
    } catch (err) {
      hidePhotoProgress();
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = defaultBtnLabel;
      }
      throw err;
    }

    hidePhotoProgress();
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = defaultBtnLabel;
    }

    const savedLat = listingDraft.lat;
    const savedLng = listingDraft.lng;
    const savedArea = listingDraft.area;

    closeOwnerPaymentModal();
    clearLocalDraftSnapshot();
    resetWizardToFresh();
    await refreshPricingConfig();

    appState.referencePoint = { type: 'pin', name: savedArea, lat: savedLat, lng: savedLng };
    dom.citySearchInput.value = savedArea;
    dom.locationStatus.classList.remove('is-error');
    dom.locationStatus.innerHTML = `Showing stays near <strong>${escapeHtml(savedArea)}</strong>`;

    resetAllFilters();
    appState.highlightedId = savedListing.status === 'pending' ? null : listingDraft.id;
    if (savedListing.status === 'pending') {
      switchTab('dashboard');
      refreshView();
      await loadAndRenderOwnerDashboard();
      showToast(`"${listingDraft.title}" has been sent for approval.`, 'success');
    } else {
      switchTab('discover');
      refreshView();
      if (appState.mapInstance) {
        appState.mapInstance.setView([savedLat, savedLng], 13, { animate: true });
      }
      showToast(`"${listingDraft.title}" is now live! (ID: ${savedListing.propertyCode || listingDraft.id})`, 'success');
      setTimeout(() => {
        const card = document.getElementById(`card-${listingDraft.id}`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  }

  function getPlanActivatedMessage(out, title = '') {
    const plan = out.planName || getPlanObject(out.planCode).name;
    const name = title ? `"${title}"` : 'Your property';
    const parts = [out.subscriptionStatus === 'active' ? `Payment verified! ${plan} plan is active.` : `Payment verified! ${plan} plan received.`];
    if (out.listingStatus === 'approved') parts.push(`${name} is live.`);
    else if (out.listingId) parts.push(`${name} is waiting for admin review.`);
    const left = Number(appState.pricing?.ownerSlotUsage?.remainingSlots || 0);
    if (left > 0) parts.push(`${left} more ${left === 1 ? 'property' : 'properties'} can be added at ₹0.`);
    return parts.join(' ');
  }

  async function handleOwnerSubmit(e) {
    e.preventDefault();
    if (dom.ownerFormError) dom.ownerFormError.classList.add('hidden');

    for (let s = 1; s <= 5; s++) {
      if (!validateWizardStep(s)) {
        goToWizardStep(s);
        return showToast(`Please check Step ${s} (${WIZARD_STEP_TITLES[s]}) for required details.`, 'error');
      }
    }

    if (!isOwnerAuthenticated()) {
      requireAuthForListingForm(
        appState.selectedCategory || getPendingAuthCategory(),
        'Please sign in with your verified Indian mobile number before publishing.'
      );
      if (dom.ownerFormError) {
        dom.ownerFormError.textContent = 'Please sign in with your verified Indian mobile number before publishing.';
        dom.ownerFormError.classList.remove('hidden');
      }
      return;
    }
    const authUser = DataService.getAuthUser();

    const listingPayload = buildWizardPayload();

    // If editing an existing non-draft listing, save edits directly without re-charging
    if (appState.editingFullListingId) {
      const btn = dom.btnOwnerSubmit;
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Saving Changes...';
      }
      try {
        const res = await DataService.updateFullListing(listingPayload, (done, total) => {
          showPhotoProgress(`Uploading new photo ${done} of ${total}...`, (done / total) * 100);
        });
        hidePhotoProgress();
        if (!res || !res.ok) {
          throw new Error((res && res.error) || 'Could not update property.');
        }
        await DataService.syncFromServer();
        resetWizardToFresh();
        refreshView();
        switchTab('dashboard');
        showToast('Property updated successfully!', 'success');
      } catch (err) {
        hidePhotoProgress();
        if (dom.ownerFormError) {
          dom.ownerFormError.textContent = (err && err.message) || 'Could not update property.';
          dom.ownerFormError.classList.remove('hidden');
        }
      } finally {
        if (btn) btn.disabled = false;
        refreshPricingUI();
      }
      return;
    }

    const feeEnabled = appState.pricing?.listingFeeEnabled !== false;
    const isFounderBypass = appState.pricing?.isFounderBypass === true;
    const usage = appState.pricing?.ownerSlotUsage || null;
    const hasUsableSubSlot = Boolean(
      usage &&
      (usage.hasActiveSubscription || usage.subscriptionStatus === 'paid_pending_approval') &&
      Number(usage.remainingSlots || 0) > 0
    );

    if (!feeEnabled || isFounderBypass) {
      const btn = dom.btnOwnerSubmit || dom.ownerForm.querySelector('button[type="submit"]');
      const prevLabel = btn ? btn.textContent : 'Publish Listing Now';
      try {
        await finalizeOwnerListingPublish(
          listingPayload,
          {
            planType: 'free',
            couponCode: '',
            paymentMethod: isFounderBypass ? 'founder_free' : 'free',
            paymentRef: ''
          },
          btn,
          prevLabel
        );
      } catch (err) {
        if (dom.ownerFormError) {
          dom.ownerFormError.textContent = (err && err.message) || 'Could not save listing — please try again.';
          dom.ownerFormError.classList.remove('hidden');
        }
      }
      return;
    }

    const submitBtn = dom.btnOwnerSubmit || dom.ownerForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving Property & Photos...';
    }
    try {
      const draftSave = await DataService.saveDraftToCloud(listingPayload, (done, total) => {
        showPhotoProgress(`Uploading photo ${done} of ${total}...`, (done / total) * 100);
      });
      hidePhotoProgress();
      if (!draftSave || !draftSave.ok) {
        throw new Error((draftSave && draftSave.error) || 'Could not save listing draft.');
      }
      if (Array.isArray(draftSave.photos)) listingPayload.photos = draftSave.photos;
      if (Array.isArray(draftSave.photoMeta)) {
        listingPayload.photoMeta = draftSave.photoMeta;
        appState.ownerDraftPhotos = draftSave.photoMeta;
      }
      if (draftSave.propertyCode) listingPayload.propertyCode = draftSave.propertyCode;
      saveLocalDraftSnapshot(false);

      // Submit directly without payment if Free Plan OR owner has an existing paid/active slot
      if (hasUsableSubSlot || appState.selectedPlan === 'free') {
        const planToUse = hasUsableSubSlot ? usage.planCode : 'free';
        const subRes = await DataService.submitPropertyOnPlan(listingPayload.id, planToUse);
        if (!subRes || !subRes.ok) {
          throw new Error((subRes && subRes.error) || 'Could not submit property on selected plan.');
        }
        if (subRes && subRes.ok) {
          try { localStorage.removeItem('himnivas_selected_plan_v1'); } catch {}
        }
        clearLocalDraftSnapshot();
        resetWizardToFresh();
        await DataService.syncFromServer();
        await refreshPricingConfig();
        switchTab('dashboard');
        refreshView();
        await loadAndRenderOwnerDashboard();
        showToast(subRes.message || 'Property submitted!', 'success');
        return;
      }

      appState.pendingListingDraft = listingPayload;
      openOwnerPaymentModal('create');
    } catch (err) {
      hidePhotoProgress();
      if (dom.ownerFormError) {
        dom.ownerFormError.textContent = (err && err.message) || 'Could not prepare listing for payment. Please try again.';
        dom.ownerFormError.classList.remove('hidden');
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      refreshPricingUI();
    }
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
      dom.otpStatusBanner.innerHTML = `6-digit SMS OTP sent to <strong>${escapeHtml(data.maskedPhone || `+91 ******${phone.slice(-4)}`)}</strong> · Valid for 5 minutes.`;
      dom.otpStep.classList.remove('hidden');
      dom.btnSendOtp.classList.add('hidden');
      dom.btnVerifyOtp.classList.remove('hidden');
      dom.btnChangePhone.classList.remove('hidden');
      dom.loginOtp.value = '';
      dom.loginOtp.focus();
      startResendCooldown(data.cooldownSec || 30);
      showToast('SMS OTP sent to your mobile!', 'success');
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

  async function syncAuthScreen(options = {}) {
    const keepLoginOpenIfGuest = Boolean(options && options.keepLoginOpenIfGuest);
    let user = DataService.getAuthUser();
    if (!user) {
      user = DataService.loginUser({ name: 'HimNivas Guest', phone: 'guest' });
    }
    const authenticated = user.phone !== 'guest' && Boolean(user.sessionToken);
    if (authenticated || !keepLoginOpenIfGuest) {
      closeLoginModal();
    }
    if (dom.appShell) dom.appShell.classList.remove('hidden');

    const updateAuthUiForUser = (activeUser) => {
      const guestState = !activeUser || activeUser.phone === 'guest' || !activeUser.sessionToken;
      const first = guestState ? 'Guest' : activeUser.name.split(/\s+/)[0];
      dom.headerUserName.textContent = guestState ? 'Free Browse · All India' : `Hi, ${first}`;
      const logoutLbl = dom.btnLogout ? dom.btnLogout.querySelector('span') : null;
      if (logoutLbl) logoutLbl.textContent = guestState ? 'Sign In' : 'Logout';
      if (dom.onboardGuestNotice) dom.onboardGuestNotice.classList.toggle('hidden', !guestState);
      if (dom.chipMyListings) {
        dom.chipMyListings.classList.toggle('hidden', guestState);
        if (guestState && dom.toggleMyListings) {
          dom.toggleMyListings.checked = false;
          appState.filters.myListingsOnly = false;
        }
      }
      if (dom.ownerForm) {
        const submitBtn = dom.ownerForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = false;
      }
      if (guestState) {
        lockWizardForUnauthenticated();
      }
    };

    updateAuthUiForUser(user);

    await DataService.syncFromServer();
    await refreshPricingConfig();
    user = DataService.getAuthUser();

    // Handle Cashfree return_url redirect (?cf_order_id=...) cleanly
    const cfParams = new URLSearchParams(window.location.search);
    const cfReturnOrderId = (cfParams.get('cf_order_id') || '').trim();
    if (cfReturnOrderId && user && user.phone !== 'guest' && user.sessionToken) {
      cfParams.delete('cf_order_id');
      const cleanedQuery = cfParams.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${cleanedQuery ? `?${cleanedQuery}` : ''}`);

      const verOut = await DataService.verifyRazorpayPayment({
        action: 'verify',
        orderId: cfReturnOrderId
      });
      if (verOut && verOut.ok) {
        try { localStorage.removeItem('himnivas_selected_plan_v1'); } catch {}
        clearLocalDraftSnapshot();
        resetWizardToFresh();
        await DataService.syncFromServer();
        await refreshPricingConfig();
        switchTab('dashboard');
        refreshView();
        await loadAndRenderOwnerDashboard();
        showToast(getPlanActivatedMessage(verOut), 'success');
      } else if (verOut && verOut.pending) {
        showToast(PAYMENT_PENDING_MESSAGE, 'info');
      } else if (verOut) {
        showToast(verOut.error || 'Cashfree payment could not be verified.', 'error');
      }
    }

    if (appState.pendingCouponFromUrl && !appState.appliedCoupon) {
      const couponTry = appState.pendingCouponFromUrl;
      appState.pendingCouponFromUrl = '';
      const vOut = await DataService.validateCoupon(
        couponTry,
        user && user.phone !== 'guest' ? user.phone : '',
        appState.selectedPlan === 'free' ? 'monthly' : (appState.selectedPlan || 'monthly')
      );
      if (vOut && vOut.valid) {
        appState.appliedCoupon = vOut;
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = vOut.code;
        refreshPricingUI();
      }
    }
    updateAuthUiForUser(user);
    updateSavedChipLabel();
    refreshView();

    const pendingCat = getPendingAuthCategory();
    const pendingBookId = getPendingBookingId();
    const isNowAuthed = isOwnerAuthenticated();
    if (isNowAuthed && pendingBookId) {
      clearPendingBookingId();
      const targetListing = DataService.getAllListings().find((l) => l.id === pendingBookId);
      if (targetListing) {
        openBookingRequestModal(targetListing);
      } else {
        showToast('Selected property could not be found.', 'error');
      }
    } else if (isNowAuthed && pendingCat) {
      clearPendingAuthCategory();
      openCategoryListingForm(pendingCat, 1);
      showToast(`Signed in! Complete your ${PROPERTY_CATEGORIES[pendingCat].label} details below.`, 'success');
    } else {
      const handledDeepLink = await applyDeepLinkListing();
      if (isNowAuthed && !handledDeepLink && !appState.selectedCategory && !appState.editingFullListingId) {
        try {
          const rawDraft = localStorage.getItem(STORAGE_KEYS.PROPERTY_DRAFT);
          if (rawDraft) {
            const draftObj = JSON.parse(rawDraft);
            if (draftObj && draftObj.propertyCategory && (!draftObj.createdByPhone || draftObj.createdByPhone === user.phone)) {
              const returnTab = appState.activeTab;
              loadListingIntoWizard({ ...draftObj, status: 'draft' }, 'draft');
              if (draftObj.wizardStep) goToWizardStep(draftObj.wizardStep);
              if (returnTab !== 'onboard') switchTab(returnTab);
            }
          }
        } catch {
          // Ignore corrupt local draft
        }
      }
    }

    if (appState.activeTab === 'dashboard') {
      loadAndRenderOwnerDashboard();
    } else if (appState.activeTab === 'bookings') {
      loadAndRenderUserBookings();
    } else if (isNowAuthed) {
      DataService.fetchMyBookings().then((r) => {
        if (r && r.ok) updateNavNotificationBadges(Number(r.unreadCount || 0), r.ownerUnreadCount ?? null, r.adminUnreadCount ?? null);
      }).catch(() => {});
    }
    if (appState.mapInstance && appState.showMap) {
      setTimeout(() => appState.mapInstance.invalidateSize(), 120);
    }
    if (!appState.autoLocateAttempted && !appState.deepLinkLocationApplied) {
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
        clearPendingAuthCategory();
        clearPendingBookingId();
        if (!DataService.getAuthUser()) {
          DataService.loginUser({ name: 'HimNivas Guest', phone: 'guest' });
        }
        closeLoginModal();
      });
    }
    if (dom.btnCloseLogin) {
      dom.btnCloseLogin.addEventListener('click', () => {
        clearPendingAuthCategory();
        clearPendingBookingId();
        closeLoginModal();
      });
    }
    if (dom.loginScreen) {
      dom.loginScreen.addEventListener('click', (e) => {
        if (e.target === dom.loginScreen) {
          clearPendingAuthCategory();
          clearPendingBookingId();
          closeLoginModal();
        }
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
        if (data.isAdmin && !getPendingAuthCategory() && !getPendingBookingId()) {
          showToast('Welcome Founder! Opening Admin Portal...', 'success');
          window.location.href = './admin.html';
          return;
        }
        await syncAuthScreen();
        if (!appState.selectedCategory && !appState.bookingModalListingId) {
          showToast(`Welcome to HimNivas, ${user.name.split(/\s+/)[0]}!`, 'success');
        }
      } catch {
        showLoginError('Network error while verifying OTP.');
      } finally {
        dom.btnVerifyOtp.disabled = false;
        dom.btnVerifyOtp.textContent = 'Verify & Continue';
      }
    });

    dom.btnLogout.addEventListener('click', async () => {
      const current = DataService.getAuthUser();
      const isGuest = !current || current.phone === 'guest' || !current.sessionToken;
      if (isGuest) {
        openLoginModal();
        return;
      }
      clearPendingAuthCategory();
      clearPendingBookingId();
      DataService.logoutUser();
      DataService.loginUser({ name: 'HimNivas Guest', phone: 'guest' });
      resetWizardToFresh();
      lockWizardForUnauthenticated();
      updateNavNotificationBadges(0, 0, 0);
      syncBrowserUrlForTab();
      syncAuthScreen();
      if (await DataService.endServerSession(current)) {
        showToast('Logged out successfully.');
      } else {
        showToast('Logged out on this device, but the server could not be reached.', 'info');
      }
    });

    dom.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    dom.btnLiveGps.addEventListener('click', () => autoDetectLocation(false));

    const wirePoiAutocomplete = (inputEl, listEl) => {
      if (!inputEl || !listEl) return;
      let currentMatches = [];
      let debounceTimer = null;
      let activeAbort = null;

      const runRemoteLookup = async (rawVal) => {
        const clean = (rawVal || '').trim();
        if (clean.length < 3) return;
        if (activeAbort) activeAbort.abort();
        activeAbort = new AbortController();
        const loadingNote = document.createElement('div');
        loadingNote.className = 'poi-ac-loading';
        loadingNote.textContent = 'Searching locations across India...';
        if (!listEl.querySelector('.poi-ac-loading')) listEl.appendChild(loadingNote);
        listEl.classList.remove('hidden');

        try {
          const remote = await fetchNominatimIndia(clean, { limit: 4, signal: activeAbort.signal });
          if (inputEl.value.trim() !== clean) return;
          const seenNames = new Set(currentMatches.map((m) => (m.name || '').toLowerCase()));
          const extra = remote.filter((r) => !seenNames.has((r.name || '').toLowerCase()));
          currentMatches = [...currentMatches, ...extra].slice(0, 8);
          renderPoiAutocomplete(listEl, currentMatches);
        } catch {
          const staleLoader = listEl.querySelector('.poi-ac-loading');
          if (staleLoader) staleLoader.remove();
          if (!currentMatches.length) listEl.classList.add('hidden');
        }
      };

      inputEl.addEventListener('input', () => {
        const raw = inputEl.value;
        currentMatches = findPoiMatches(raw, 8);
        renderPoiAutocomplete(listEl, currentMatches);
        if (debounceTimer) clearTimeout(debounceTimer);
        if (raw.trim().length >= 3 && currentMatches.length < 4) {
          debounceTimer = setTimeout(() => runRemoteLookup(raw), 420);
        } else if (activeAbort) {
          activeAbort.abort();
        }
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

    if (dom.filterState) {
      dom.filterState.addEventListener('change', () => {
        const chosenState = dom.filterState.value || 'all';
        appState.filters.state = chosenState;
        if (chosenState !== 'all') {
          const stObj = (appState.indiaStates || []).find((s) => s.name === chosenState);
          if (stObj && appState.mapInstance) {
            appState.mapInstance.setView([stObj.lat, stObj.lng], 7, { animate: true });
          }
          appState.referencePoint = { type: 'none', name: chosenState, lat: stObj ? stObj.lat : INDIA_CENTER.lat, lng: stObj ? stObj.lng : INDIA_CENTER.lng };
          appState.filters.radiusKm = 'all';
          dom.radiusFilterGroup.querySelectorAll('.filter-pill').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.value === 'all');
          });
          dom.locationStatus.innerHTML = `Showing stays in <strong>${escapeHtml(chosenState)}</strong>`;
        } else if (appState.referencePoint.type === 'none') {
          dom.locationStatus.textContent = 'Search any city, locality or campus across India';
        }
        syncSearchParamsToUrl();
        refreshView();
      });
    }

    if (dom.ownerState) {
      dom.ownerState.addEventListener('change', () => {
        const stName = dom.ownerState.value || '';
        populateDistrictOptions(stName);
        if (!appState.ownerCustomCoords && stName) {
          const stObj = (appState.indiaStates || []).find((s) => s.name === stName);
          if (stObj && appState.ownerPickerMap) {
            appState.ownerPickerMap.setView([stObj.lat, stObj.lng], 7, { animate: true });
          }
        }
      });
    }

    if (dom.ownerDistrict) {
      dom.ownerDistrict.addEventListener('change', () => {
        if (!dom.ownerDistrictCustom) return;
        const isOther = dom.ownerDistrict.value === '__other__';
        dom.ownerDistrictCustom.classList.toggle('hidden', !isOther);
        if (isOther) dom.ownerDistrictCustom.focus();
      });
    }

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
        appState.mapInstance.fitBounds(INDIA_VIEW, { animate: true });
      }
    });

    if (dom.ownerWizardPlanSelect) {
      dom.ownerWizardPlanSelect.addEventListener('change', () => {
        appState.selectedPlan = dom.ownerWizardPlanSelect.value || 'monthly';
        if (appState.selectedPlan === 'free') {
          appState.appliedCoupon = null;
          if (dom.ownerCouponInput) dom.ownerCouponInput.value = '';
        }
        refreshPricingUI();
      });
    }

    if (dom.modalPlanSelect) {
      dom.modalPlanSelect.addEventListener('change', () => {
        appState.selectedPlan = dom.modalPlanSelect.value || 'monthly';
        if (dom.ownerWizardPlanSelect) dom.ownerWizardPlanSelect.value = appState.selectedPlan;
        refreshPricingUI();
        refreshPaymentModalSummary();
      });
    }

    if (dom.btnApplyCoupon) {
      dom.btnApplyCoupon.addEventListener('click', async () => {
        const code = (dom.ownerCouponInput?.value || '').trim().toUpperCase();
        if (!code) return showToast('Enter coupon code (e.g. HIM25).', 'error');
        const user = DataService.getAuthUser();
        const phone = user && user.phone !== 'guest' ? user.phone : '';
        dom.btnApplyCoupon.disabled = true;
        const out = await DataService.validateCoupon(code, phone, appState.selectedPlan === 'free' ? 'monthly' : appState.selectedPlan);
        dom.btnApplyCoupon.disabled = false;
        if (!out.valid) {
          appState.appliedCoupon = null;
          refreshPricingUI();
          return showToast(out.error || 'Invalid coupon code.', 'error');
        }
        appState.appliedCoupon = out;
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = out.code;
        refreshPricingUI();
        showToast(out.message || `Coupon ${out.code} applied! Extra 50% OFF.`, 'success');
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
        const code = (dom.modalCouponInput?.value || '').trim().toUpperCase();
        if (!code) {
          dom.modalCouponStatus.textContent = 'Invalid coupon code.';
          return;
        }
        const user = DataService.getAuthUser();
        const planCode = dom.modalPlanSelect?.value || appState.selectedPlan || 'monthly';
        dom.btnModalApplyCoupon.disabled = true;
        const out = await DataService.validateCoupon(code, user?.phone || '', planCode);
        dom.btnModalApplyCoupon.disabled = false;
        if (!out.valid) {
          appState.appliedCoupon = null;
          dom.modalCouponStatus.textContent = out.error || 'Invalid coupon code.';
          refreshPricingUI();
          refreshPaymentModalSummary();
          return;
        }
        appState.appliedCoupon = out;
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = out.code;
        refreshPricingUI();
        refreshPaymentModalSummary();
        showToast(out.message || `${out.code} applied! Extra 50% OFF.`, 'success');
      });
    }

    if (dom.btnModalClearCoupon) {
      dom.btnModalClearCoupon.addEventListener('click', () => {
        appState.appliedCoupon = null;
        if (dom.modalCouponInput) dom.modalCouponInput.value = '';
        if (dom.ownerCouponInput) dom.ownerCouponInput.value = '';
        refreshPricingUI();
        refreshPaymentModalSummary();
      });
    }

    if (dom.ownerPaymentForm) {
      dom.ownerPaymentForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        dom.paymentFormError.classList.add('hidden');
        const utr = (dom.paymentUtrInput?.value || '').trim();
        if (utr.includes('@')) {
          dom.paymentFormError.textContent = 'Enter the 12-digit UTR / Ref number from your UPI payment receipt — NOT your UPI ID (@...).';
          dom.paymentFormError.classList.remove('hidden');
          return;
        }
        if (utr.length < 8) {
          dom.paymentFormError.textContent = 'Enter a valid UPI UTR / Transaction Reference (min 8 characters).';
          dom.paymentFormError.classList.remove('hidden');
          return;
        }

        if (appState.paymentMode === 'renew' && appState.renewListingTarget) {
          const target = appState.renewListingTarget;
          dom.btnSubmitPaymentUtr.disabled = true;
          dom.btnSubmitPaymentUtr.textContent = 'Submitting...';
          const out = await DataService.submitManualPlanPayment(target.id, {
            planCode: getRenewPlan(target).planCode,
            paymentRef: utr,
            isRenew: true
          });
          dom.btnSubmitPaymentUtr.disabled = false;
          dom.btnSubmitPaymentUtr.textContent = 'Submit Renewal UTR';
          if (!out || !out.ok) {
            dom.paymentFormError.textContent = (out && out.error) || 'Could not submit renewal.';
            dom.paymentFormError.classList.remove('hidden');
            return;
          }
          closeOwnerPaymentModal();
          showToast(`Renewal UTR submitted for "${target.title}"! Founder will verify shortly.`, 'success');
          await DataService.syncFromServer();
          refreshView();
          if (appState.activeTab === 'dashboard') {
            await loadAndRenderOwnerDashboard();
          }
          return;
        }

        const draft = appState.pendingListingDraft;
        if (!draft) return;
        dom.btnSubmitPaymentUtr.disabled = true;
        dom.btnSubmitPaymentUtr.textContent = 'Submitting...';
        const manualPlan = getPlanObject(dom.modalPlanSelect?.value || appState.selectedPlan || 'monthly');
        const sent = await DataService.submitManualPlanPayment(draft.id, {
          planCode: manualPlan.planCode,
          paymentRef: utr,
          couponCode: appState.appliedCoupon?.valid ? appState.appliedCoupon.code : ''
        });
        dom.btnSubmitPaymentUtr.disabled = false;
        dom.btnSubmitPaymentUtr.textContent = 'Submit UTR & Send Request';
        if (!sent || !sent.ok) {
          dom.paymentFormError.textContent = (sent && sent.error) || 'Could not save listing payment.';
          dom.paymentFormError.classList.remove('hidden');
          return;
        }
        closeOwnerPaymentModal();
        try { localStorage.removeItem('himnivas_selected_plan_v1'); } catch {}
        clearLocalDraftSnapshot();
        resetWizardToFresh();
        await DataService.syncFromServer();
        await refreshPricingConfig();
        switchTab('dashboard');
        refreshView();
        await loadAndRenderOwnerDashboard();
        showToast(`UTR submitted! Your ${manualPlan.name} plan starts as soon as the payment is checked.`, 'success');
      });
    }

    if (dom.btnRazorpayPay) {
      dom.btnRazorpayPay.addEventListener('click', async () => {
        const isRenew = appState.paymentMode === 'renew' && appState.renewListingTarget;
        const draft = isRenew ? appState.renewListingTarget : appState.pendingListingDraft;
        const p = appState.pricing || {};
        if (!draft) return;

        const defaultPayLabel = dom.btnRazorpayPay.dataset.defaultLabel || 'Pay Instantly (UPI / QR / Card)';
        const showPayError = (msg) => {
          if (dom.paymentRzpError) {
            dom.paymentRzpError.textContent = msg;
            dom.paymentRzpError.classList.remove('hidden');
          }
          if (dom.paymentFormError) {
            dom.paymentFormError.textContent = msg;
            dom.paymentFormError.classList.remove('hidden');
          }
        };

        if (dom.paymentRzpError) dom.paymentRzpError.classList.add('hidden');
        if (dom.paymentFormError) dom.paymentFormError.classList.add('hidden');
        dom.btnRazorpayPay.disabled = true;
        dom.btnRazorpayPay.textContent = 'Creating Cashfree Order...';

        const planCode = isRenew ? getRenewPlan(draft).planCode : (dom.modalPlanSelect?.value || appState.selectedPlan || 'monthly');
        const couponCode = !isRenew && appState.appliedCoupon?.valid ? appState.appliedCoupon.code : '';
        const orderOut = await DataService.createRazorpayOrder(draft.id, isRenew ? 'renew' : 'create', planCode, couponCode);
        if (!orderOut || !orderOut.ok || !orderOut.paymentSessionId) {
          dom.btnRazorpayPay.disabled = false;
          dom.btnRazorpayPay.textContent = defaultPayLabel;
          showPayError((orderOut && orderOut.error) || 'Could not start Cashfree checkout.');
          await refreshPricingConfig();
          return;
        }

        const finalizePaidCheckout = async (verifyOut) => {
          closeOwnerPaymentModal();
          try { localStorage.removeItem('himnivas_selected_plan_v1'); } catch {}
          await DataService.syncFromServer();
          await refreshPricingConfig();

          if (isRenew) {
            showToast(`"${draft.title}" renewal payment verified!`, 'success');
            refreshView();
            if (appState.activeTab === 'dashboard') {
              await loadAndRenderOwnerDashboard();
            }
            return;
          }

          clearLocalDraftSnapshot();
          resetWizardToFresh();
          resetAllFilters();
          appState.highlightedId = null;
          switchTab('dashboard');
          refreshView();
          await loadAndRenderOwnerDashboard();
          showToast(getPlanActivatedMessage(verifyOut, draft.title), 'success');
        };

        const openCashfreeCheckout = async () => {
          dom.btnRazorpayPay.textContent = 'Opening Cashfree...';
          try {
            const cfMode = orderOut.mode || p.cashfreeMode || 'sandbox';
            const cashfree = window.Cashfree({ mode: cfMode });
            const result = await cashfree.checkout({
              paymentSessionId: orderOut.paymentSessionId,
              redirectTarget: '_modal'
            });

            if (result && result.redirect) {
              return;
            }

            dom.btnRazorpayPay.disabled = true;
            dom.btnRazorpayPay.textContent = 'Verifying Payment...';

            const verifyOut = await DataService.verifyRazorpayPayment({
              action: 'verify',
              orderId: orderOut.orderId,
              paymentOrderId: orderOut.paymentOrderId
            });

            if (verifyOut && verifyOut.ok) {
              await finalizePaidCheckout(verifyOut);
              return;
            }

            if (result && result.error) {
              const reason = result.error.message || 'Payment cancelled or failed.';
              const isCancelled = /abort|cancel|close|drop/i.test(reason);
              await DataService.verifyRazorpayPayment({
                action: isCancelled ? 'cancel' : 'fail',
                orderId: orderOut.orderId,
                paymentOrderId: orderOut.paymentOrderId,
                reason
              });
              showPayError(isCancelled ? 'Checkout cancelled. Any held coupon slot has been released.' : reason);
              showToast(isCancelled ? 'Checkout cancelled.' : reason, isCancelled ? 'info' : 'error');
              await refreshPricingConfig();
              return;
            }

            if (verifyOut && verifyOut.pending) {
              // UPI can take a few minutes to confirm. Cancelling here could drop a real payment;
              // the webhook activates the plan, and an unused coupon hold expires by itself.
              showPayError(PAYMENT_PENDING_MESSAGE);
              await refreshPricingConfig();
              return;
            }

            showPayError((verifyOut && verifyOut.error) || 'Could not verify payment.');
            await refreshPricingConfig();
          } catch (err) {
            showPayError((err && err.message) || 'Could not complete Cashfree checkout.');
          } finally {
            dom.btnRazorpayPay.disabled = false;
            dom.btnRazorpayPay.textContent = defaultPayLabel;
          }
        };

        if (typeof window.Cashfree === 'function') {
          await openCashfreeCheckout();
        } else {
          const s = document.createElement('script');
          s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          s.onload = () => { openCashfreeCheckout(); };
          s.onerror = () => {
            dom.btnRazorpayPay.disabled = false;
            dom.btnRazorpayPay.textContent = defaultPayLabel;
            showToast('Could not load Cashfree SDK. Please use manual UPI payment.', 'error');
          };
          document.head.appendChild(s);
        }
      });
    }

    dom.btnOwnerGeocode.addEventListener('click', async () => {
      const distVal = getSelectedDistrictValue();
      const stateVal = (dom.ownerState?.value || '').trim();
      const qParts = [dom.ownerLocality?.value.trim(), dom.ownerCity?.value.trim(), distVal, stateVal].filter(Boolean);
      const q = qParts.join(', ');
      if (!q) return showToast('Enter your city, locality, or state first.', 'error');
      dom.btnOwnerGeocode.disabled = true;
      dom.btnOwnerGeocode.textContent = '...';
      try {
        let hit = await geocodePlace(q);
        if (!hit && dom.ownerCity?.value.trim()) {
          const cityState = [dom.ownerCity.value.trim(), stateVal].filter(Boolean).join(', ');
          hit = await geocodePlace(cityState);
        }
        if (!hit) {
          showToast(`"${q}" not found in India — click directly on the map below.`, 'error');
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
      dom.maxRentDisplay.textContent = val >= 100000 ? 'Any Budget' : `Up to ${formatINR(val)}/mo`;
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
    dom.btnEmptyReset.addEventListener('click', async () => {
      if (dom.btnEmptyReset.dataset.mode === 'retry') {
        dom.btnEmptyReset.disabled = true;
        await DataService.syncFromServer();
        dom.btnEmptyReset.disabled = false;
        refreshView();
      } else if (dom.btnEmptyReset.dataset.mode === 'onboard') {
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

      const detailsBtn = e.target.closest('.btn-view-details');
      if (detailsBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === detailsBtn.dataset.id);
        if (listing) openPropertyDetailModal(listing);
        return;
      }

      const reportBtn = e.target.closest('.btn-report-listing');
      if (reportBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === reportBtn.dataset.id);
        if (listing) openReportModal(listing);
        return;
      }

      const shareBtn = e.target.closest('.btn-share-listing');
      if (shareBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === shareBtn.dataset.id);
        if (!listing) return;
        const unitLabel = listing.priceUnit === 'night' ? '/night' : '/mo';
        const shareUrl = `${window.location.origin}${window.location.pathname}?pg=${encodeURIComponent(listing.id)}`;
        const shareText = `${listing.title} (${listing.area}) · ${formatINR(listing.rent)}${unitLabel} on HimNivas`;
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
        if (listing) openLightbox(getListingPhotos(listing), listing.title, 0, listing.photoMeta || []);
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

      const contactFocusBtn = e.target.closest('.btn-contact-owner-focus');
      if (contactFocusBtn) {
        const box = document.getElementById(`contact-box-${contactFocusBtn.dataset.id}`);
        if (box) {
          box.classList.add('is-highlighted');
          box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          setTimeout(() => box.classList.remove('is-highlighted'), 1800);
        }
        return;
      }

      const bookHimNivasBtn = e.target.closest('.btn-book-himnivas');
      if (bookHimNivasBtn) {
        startHimNivasBooking(bookHimNivasBtn.dataset.id);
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
        if (listing) {
          // Public cards do not carry the plan, so read it from the owner's own data first
          const ready = appState.ownerDashboard.loaded ? Promise.resolve() : loadAndRenderOwnerDashboard();
          ready.finally(() => openOwnerPaymentModal('renew', listing));
        }
        return;
      }

      const removeBtn = e.target.closest('.btn-remove-listing');
      if (removeBtn) {
        const listing = DataService.getAllListings().find((l) => l.id === removeBtn.dataset.id);
        if (!window.confirm(`Permanently delete "${listing ? listing.title : 'this property'}"? This cannot be undone.`)) return;
        const res = await DataService.removeUserListing(removeBtn.dataset.id);
        if (res.deleted) {
          showToast('Your listing was removed.');
          refreshView();
        } else {
          showToast(res.error || 'Could not remove listing.', 'error');
        }
      }
    });

    const handlePhotoFiles = async (fileList) => {
      const rawFiles = Array.from(fileList || []);
      if (!rawFiles.length) return;
      const errEl = document.getElementById('err-photos');
      if (errEl) errEl.classList.add('hidden');

      const validFiles = [];
      for (const f of rawFiles) {
        const err = validatePhotoFile(f);
        if (err) {
          showToast(err, 'error');
          if (errEl) {
            errEl.textContent = err;
            errEl.classList.remove('hidden');
          }
        } else {
          validFiles.push(f);
        }
      }
      if (!validFiles.length) return;

      const slotsLeft = MAX_PHOTO_FILES - appState.ownerDraftPhotos.length;
      if (slotsLeft <= 0) {
        showToast(`Maximum ${MAX_PHOTO_FILES} photos allowed per property.`, 'error');
        return;
      }
      const chosen = validFiles.slice(0, slotsLeft);
      if (validFiles.length > slotsLeft) {
        showToast(`Only ${slotsLeft} slot${slotsLeft > 1 ? 's' : ''} left — adding first ${slotsLeft} image(s).`, 'info');
      }

      try {
        for (let i = 0; i < chosen.length; i++) {
          showPhotoProgress(`Optimizing image ${i + 1} of ${chosen.length}...`, ((i + 0.3) / chosen.length) * 100);
          const item = await compressImageFile(chosen[i]);
          appState.ownerDraftPhotos.push(item);
          showPhotoProgress(`Optimized ${i + 1} of ${chosen.length}`, ((i + 1) / chosen.length) * 100);
        }
        renderOwnerPhotoPreviews();
        showToast(`${chosen.length} optimized photo${chosen.length > 1 ? 's' : ''} added.`, 'success');
      } catch (err) {
        showToast((err && err.message) || 'Could not process selected image.', 'error');
      } finally {
        setTimeout(hidePhotoProgress, 450);
      }
    };

    if (dom.photoUploadCategoryPills) {
      dom.photoUploadCategoryPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.photo-cat-pill');
        if (!pill) return;
        appState.selectedPhotoUploadCategory = pill.dataset.photoCat || 'Bedrooms';
        dom.photoUploadCategoryPills.querySelectorAll('.photo-cat-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
        });
        if (dom.photoDropzoneTitle) {
          dom.photoDropzoneTitle.textContent = `Tap or drag photos here (Tag: ${appState.selectedPhotoUploadCategory})`;
        }
      });
    }

    if (dom.ownerPhotoDropzone) {
      ['dragenter', 'dragover'].forEach((evt) => {
        dom.ownerPhotoDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          dom.ownerPhotoDropzone.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        dom.ownerPhotoDropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          dom.ownerPhotoDropzone.classList.remove('is-dragover');
        });
      });
      dom.ownerPhotoDropzone.addEventListener('drop', (e) => {
        if (e.dataTransfer && e.dataTransfer.files) {
          handlePhotoFiles(e.dataTransfer.files);
        }
      });
    }

    dom.ownerPhotosInput.addEventListener('change', async (e) => {
      await handlePhotoFiles(e.target.files);
      dom.ownerPhotosInput.value = '';
    });

    dom.ownerPhotoPreviews.addEventListener('click', (e) => {
      const rmBtn = e.target.closest('.btn-remove-photo');
      if (rmBtn) {
        appState.ownerDraftPhotos.splice(parseInt(rmBtn.dataset.idx, 10), 1);
        renderOwnerPhotoPreviews();
        return;
      }
      const moveBtn = e.target.closest('.btn-photo-move');
      if (moveBtn) {
        const idx = parseInt(moveBtn.dataset.idx, 10);
        const dir = moveBtn.dataset.move;
        const swapWith = dir === 'left' ? idx - 1 : idx + 1;
        if (swapWith >= 0 && swapWith < appState.ownerDraftPhotos.length) {
          const temp = appState.ownerDraftPhotos[idx];
          appState.ownerDraftPhotos[idx] = appState.ownerDraftPhotos[swapWith];
          appState.ownerDraftPhotos[swapWith] = temp;
          renderOwnerPhotoPreviews();
        }
      }
    });

    dom.ownerPhotoPreviews.addEventListener('change', (e) => {
      const sel = e.target.closest('.photo-cat-select');
      if (!sel) return;
      const idx = parseInt(sel.dataset.idx, 10);
      if (appState.ownerDraftPhotos[idx]) {
        if (typeof appState.ownerDraftPhotos[idx] === 'string') {
          appState.ownerDraftPhotos[idx] = { url: appState.ownerDraftPhotos[idx], category: sel.value };
        } else {
          appState.ownerDraftPhotos[idx].category = sel.value;
        }
      }
    });

    let dragPhotoIdx = null;
    dom.ownerPhotoPreviews.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.photo-preview-card');
      if (!card) return;
      dragPhotoIdx = parseInt(card.dataset.idx, 10);
      card.classList.add('is-dragging');
    });
    dom.ownerPhotoPreviews.addEventListener('dragend', (e) => {
      const card = e.target.closest('.photo-preview-card');
      if (card) card.classList.remove('is-dragging');
      dragPhotoIdx = null;
    });
    dom.ownerPhotoPreviews.addEventListener('dragover', (e) => {
      if (dragPhotoIdx !== null) e.preventDefault();
    });
    dom.ownerPhotoPreviews.addEventListener('drop', (e) => {
      if (dragPhotoIdx === null) return;
      e.preventDefault();
      const targetCard = e.target.closest('.photo-preview-card');
      if (!targetCard) return;
      const toIdx = parseInt(targetCard.dataset.idx, 10);
      if (!Number.isNaN(toIdx) && toIdx !== dragPhotoIdx) {
        const [moved] = appState.ownerDraftPhotos.splice(dragPhotoIdx, 1);
        appState.ownerDraftPhotos.splice(toIdx, 0, moved);
        renderOwnerPhotoPreviews();
      }
      dragPhotoIdx = null;
    });

    // Wizard Category Selection & Multi-step Navigation
    if (dom.propertyCategoryGrid) {
      dom.propertyCategoryGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.category-card');
        if (!card) return;
        const catKey = card.dataset.category;
        if (!PROPERTY_CATEGORIES[catKey]) return;
        if (!isOwnerAuthenticated()) {
          requireAuthForListingForm(catKey);
          return;
        }
        clearPendingAuthCategory();
        if (selectPropertyCategory(catKey, {}, {}, Boolean(appState.editingFullListingId))) {
          syncBrowserUrlForTab();
          if (dom.dynamicCategoryFormWrap) {
            setTimeout(() => {
              dom.dynamicCategoryFormWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              dom.ownerPgName?.focus({ preventScroll: true });
            }, 60);
          }
        }
      });
    }

    if (dom.ownerDescription) {
      dom.ownerDescription.addEventListener('input', updateDescriptionCounter);
    }

    if (dom.btnFillMyOwnerInfo) {
      dom.btnFillMyOwnerInfo.addEventListener('click', () => {
        const authUser = DataService.getAuthUser();
        if (!authUser || authUser.phone === 'guest') return;
        if (dom.ownerName) dom.ownerName.value = authUser.name || '';
        if (dom.ownerPhone) dom.ownerPhone.value = authUser.phone || '';
        if (dom.ownerWhatsapp && dom.ownerWhatsappSame?.checked) {
          dom.ownerWhatsapp.value = authUser.phone || '';
        }
        showToast('Filled with your signed-in details.');
      });
    }

    if (dom.ownerWhatsappSame && dom.ownerWhatsapp && dom.ownerPhone) {
      const syncWa = () => {
        if (dom.ownerWhatsappSame.checked) {
          dom.ownerWhatsapp.value = dom.ownerPhone.value.replace(/\D/g, '').slice(0, 10);
          dom.ownerWhatsapp.readOnly = true;
        } else {
          dom.ownerWhatsapp.readOnly = false;
        }
      };
      dom.ownerWhatsappSame.addEventListener('change', syncWa);
      dom.ownerPhone.addEventListener('input', () => {
        dom.ownerPhone.value = dom.ownerPhone.value.replace(/\D/g, '').slice(0, 10);
        syncWa();
      });
      dom.ownerWhatsapp.addEventListener('input', () => {
        dom.ownerWhatsapp.value = dom.ownerWhatsapp.value.replace(/\D/g, '').slice(0, 10);
      });
    }

    if (dom.ownerCollege && dom.ownerCollegeAutocomplete) {
      let collegeMatches = [];
      dom.ownerCollege.addEventListener('input', () => {
        collegeMatches = findPoiMatches(dom.ownerCollege.value, 6).filter((p) => p.cat !== 'town');
        renderPoiAutocomplete(dom.ownerCollegeAutocomplete, collegeMatches);
      });
      dom.ownerCollegeAutocomplete.addEventListener('click', (e) => {
        const btn = e.target.closest('.poi-ac-item');
        if (!btn) return;
        const chosen = collegeMatches[parseInt(btn.dataset.acIdx, 10)];
        if (!chosen) return;
        dom.ownerCollege.value = chosen.name;
        dom.ownerCollegeAutocomplete.classList.add('hidden');
        if (!appState.ownerCustomCoords && isInsideIndia(chosen.lat, chosen.lng)) {
          initOwnerPickerMap();
          setOwnerCustomPin(chosen.lat, chosen.lng);
          showToast(`Map centered near ${chosen.name} — tap map to pin exact building.`, 'info');
        }
      });
      document.addEventListener('click', (e) => {
        if (!dom.ownerCollegeAutocomplete.contains(e.target) && e.target !== dom.ownerCollege) {
          dom.ownerCollegeAutocomplete.classList.add('hidden');
        }
      });
    }

    if (dom.btnWizardNext) {
      dom.btnWizardNext.addEventListener('click', () => {
        if (!isOwnerAuthenticated()) {
          requireAuthForListingForm(appState.selectedCategory || getPendingAuthCategory());
          return;
        }
        if (!validateWizardStep(appState.wizardStep)) {
          return showToast('Please complete the highlighted required fields.', 'error');
        }
        saveLocalDraftSnapshot(false);
        goToWizardStep(appState.wizardStep + 1);
      });
    }

    if (dom.btnWizardPrev) {
      dom.btnWizardPrev.addEventListener('click', () => {
        if (!isOwnerAuthenticated()) {
          requireAuthForListingForm(appState.selectedCategory || getPendingAuthCategory());
          return;
        }
        goToWizardStep(appState.wizardStep - 1);
      });
    }

    if (dom.wizardStepsNav) {
      dom.wizardStepsNav.addEventListener('click', (e) => {
        const pill = e.target.closest('.wizard-step-pill');
        if (!pill) return;
        const target = parseInt(pill.dataset.step, 10);
        if (target > 1 && !isOwnerAuthenticated()) {
          requireAuthForListingForm(
            appState.selectedCategory || getPendingAuthCategory(),
            'Please sign in with your mobile number to access listing steps.'
          );
          return;
        }
        if (target < appState.wizardStep || target <= appState.maxUnlockedStep) {
          if (target > appState.wizardStep && !validateWizardStep(appState.wizardStep)) return;
          goToWizardStep(target);
        } else {
          if (validateWizardStep(appState.wizardStep)) {
            goToWizardStep(appState.wizardStep + 1);
          }
        }
      });
    }

    if (dom.listingReviewContainer) {
      dom.listingReviewContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-jump-step]');
        if (!btn) return;
        goToWizardStep(parseInt(btn.dataset.jumpStep, 10));
      });
    }

    if (dom.btnSaveDraft) {
      dom.btnSaveDraft.addEventListener('click', async () => {
        if (!isOwnerAuthenticated()) {
          requireAuthForListingForm(
            appState.selectedCategory || getPendingAuthCategory(),
            'Please sign in with your mobile number to save a property draft.'
          );
          return;
        }
        if (!appState.selectedCategory) {
          return showToast('Select a property category first before saving draft.', 'error');
        }
        if (appState.editingFullListingId) {
          return showToast('This property is already published. Go to the last step and press "Save Property Changes".', 'info');
        }
        const localDraft = saveLocalDraftSnapshot(true);
        const notSavedMessage = 'Could not save your draft. Please check your connection and try again.';
        const savedLocally = Boolean(localDraft && !localDraft.localSaveFailed);
        const authUser = DataService.getAuthUser();
        if (authUser && authUser.phone !== 'guest' && authUser.sessionToken && localDraft) {
          dom.btnSaveDraft.disabled = true;
          dom.btnSaveDraft.textContent = 'Saving Draft...';
          try {
            const res = await DataService.saveDraftToCloud(localDraft, (done, total) => {
              showPhotoProgress(`Saving photo ${done} of ${total}...`, (done / total) * 100);
            });
            hidePhotoProgress();
            if (res && res.ok) {
              if (Array.isArray(res.photoMeta) && res.photoMeta.length) {
                appState.ownerDraftPhotos = res.photoMeta;
                renderOwnerPhotoPreviews();
              }
              if (dom.draftStatusPill) {
                dom.draftStatusPill.textContent = `Draft saved (${res.propertyCode || 'Cloud'})`;
                dom.draftStatusPill.classList.remove('hidden');
              }
              showToast('Draft saved to your Owner Dashboard!', 'success');
            } else {
              const reason = (res && res.error) || 'Could not save online.';
              showToast(savedLocally ? `${reason} Draft saved on this device only.` : notSavedMessage, savedLocally ? 'info' : 'error');
            }
          } catch {
            hidePhotoProgress();
            showToast(savedLocally ? 'Could not save online. Draft saved on this device only.' : notSavedMessage, savedLocally ? 'info' : 'error');
          } finally {
            dom.btnSaveDraft.disabled = false;
            dom.btnSaveDraft.textContent = 'Save Draft';
          }
        } else {
          showToast(savedLocally ? 'Draft saved on this device.' : notSavedMessage, savedLocally ? 'success' : 'error');
        }
      });
    }

    if (dom.btnStartNewListing) {
      dom.btnStartNewListing.addEventListener('click', () => {
        if (!window.confirm('Clear current draft and start a fresh property listing?')) return;
        clearLocalDraftSnapshot();
        resetWizardToFresh();
        showToast('Started a fresh listing form.');
      });
    }

    if (dom.btnCancelEditMode) {
      dom.btnCancelEditMode.addEventListener('click', () => {
        resetWizardToFresh();
        switchTab('dashboard');
      });
    }

    // Owner Dashboard Listeners
    if (dom.btnDashSignin) dom.btnDashSignin.addEventListener('click', openLoginModal);
    if (dom.btnDashAddNew) {
      dom.btnDashAddNew.addEventListener('click', () => {
        resetWizardToFresh();
        switchTab('onboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    if (dom.btnDashRefresh) {
      dom.btnDashRefresh.addEventListener('click', () => loadAndRenderOwnerDashboard());
    }
    if (dom.ownerDashFilters) {
      dom.ownerDashFilters.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        appState.ownerDashboard.filter = pill.dataset.dashFilter || 'all';
        renderOwnerDashboard();
      });
    }
    if (dom.ownerDashList) {
      dom.ownerDashList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-dash-action][data-id]');
        if (!btn) return;
        const action = btn.dataset.dashAction;
        const id = btn.dataset.id;
        const item = appState.ownerDashboard.listings.find((l) => l.id === id);
        if (!item) return;

        if (action === 'view') {
          openPropertyDetailModal(item);
          return;
        }
        if (action === 'edit') {
          loadListingIntoWizard(item, item.status === 'draft' ? 'draft' : 'edit');
          return;
        }
        if (action === 'availability') {
          openOwnerEditModal(item);
          return;
        }
        if (action === 'renew') {
          openOwnerPaymentModal('renew', item);
          return;
        }
        if (action === 'activate' || action === 'deactivate') {
          btn.disabled = true;
          const res = await DataService.toggleListingStatus(id, action === 'activate');
          btn.disabled = false;
          if (!res || !res.ok) {
            return showToast((res && res.error) || 'Could not update status.', 'error');
          }
          showToast(action === 'activate' ? `"${item.title}" is now Active!` : `"${item.title}" deactivated.`, 'success');
          await DataService.syncFromServer();
          refreshView();
          await loadAndRenderOwnerDashboard();
          return;
        }
        if (action === 'delete') {
          if (!window.confirm(`Permanently delete "${item.title}" (${item.propertyCode || item.id})? This cannot be undone.`)) return;
          btn.disabled = true;
          const res = await DataService.removeUserListing(id);
          btn.disabled = false;
          if (!res.deleted) {
            return showToast(res.error || 'Could not delete property.', 'error');
          }
          showToast(`Deleted "${item.title}".`, 'success');
          refreshView();
          await loadAndRenderOwnerDashboard();
        }
      });
    }

    if (dom.btnCloseDetailModal) dom.btnCloseDetailModal.addEventListener('click', closePropertyDetailModal);
    if (dom.detailModal) {
      dom.detailModal.addEventListener('click', (e) => {
        if (e.target === dom.detailModal) closePropertyDetailModal();
      });
    }
    if (dom.detailModalBody) {
      dom.detailModalBody.addEventListener('click', (e) => {
        const thumbBtn = e.target.closest('.detail-photo-thumb');
        if (thumbBtn) {
          const item = DataService.getAllListings().find((l) => l.id === thumbBtn.dataset.listingId);
          if (item) {
            const idx = parseInt(thumbBtn.dataset.photoIdx, 10) || 0;
            openLightbox(getListingPhotos(item), item.title, idx, item.photoMeta || []);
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
        const contactOwnerModalBtn = e.target.closest('.btn-contact-owner-modal');
        if (contactOwnerModalBtn) {
          const box = document.getElementById('detail-contact-box');
          if (box) {
            box.classList.add('is-highlighted');
            box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            setTimeout(() => box.classList.remove('is-highlighted'), 1800);
          }
          return;
        }
        const bookModalBtn = e.target.closest('.btn-book-himnivas');
        if (bookModalBtn) {
          startHimNivasBooking(bookModalBtn.dataset.id);
        }
      });
    }

    // ==================== BOOKING MODAL & MY BOOKINGS LISTENERS ====================
    if (dom.btnCloseBookingModal) dom.btnCloseBookingModal.addEventListener('click', closeBookingRequestModal);
    if (dom.btnCancelBookingModal) dom.btnCancelBookingModal.addEventListener('click', closeBookingRequestModal);
    if (dom.bookingRequestModal) {
      dom.bookingRequestModal.addEventListener('click', (e) => {
        if (e.target === dom.bookingRequestModal) closeBookingRequestModal();
      });
    }
    if (dom.bookingDuration) {
      dom.bookingDuration.addEventListener('change', () => {
        const isCustom = dom.bookingDuration.value === 'Custom';
        if (dom.bookingCustomDurationWrap) dom.bookingCustomDurationWrap.classList.toggle('hidden', !isCustom);
      });
    }
    if (dom.bookingRequestForm) {
      dom.bookingRequestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!appState.bookingModalListingId) return;
        if (dom.bookingFormError) dom.bookingFormError.classList.add('hidden');
        const showBookErr = (msg) => {
          if (dom.bookingFormError) {
            dom.bookingFormError.textContent = msg;
            dom.bookingFormError.classList.remove('hidden');
          }
        };

        const listing = DataService.getAllListings().find((l) => l.id === appState.bookingModalListingId);
        const guestName = (dom.bookingGuestName?.value || '').trim();
        const guestMobile = (dom.bookingGuestMobile?.value || '').replace(/\D/g, '');
        const guestEmail = (dom.bookingGuestEmail?.value || '').trim();
        const checkInDate = dom.bookingCheckinDate?.value || '';
        const durationSel = dom.bookingDuration?.value || '';
        const durationOfStay = durationSel === 'Custom'
          ? (dom.bookingCustomDuration?.value || '').trim()
          : durationSel;
        const roomsRequired = parseInt(dom.bookingRoomsCount?.value || '0', 10);
        const guestsCount = parseInt(dom.bookingGuestsCount?.value || '0', 10);
        const additionalRequirements = (dom.bookingRequirements?.value || '').trim();

        if (guestName.length < 2) return showBookErr('Enter your full name (minimum 2 characters).');
        const mobileCheck = validateIndianMobile(guestMobile);
        if (!mobileCheck.valid) return showBookErr(mobileCheck.reason);
        if (!/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(guestEmail)) {
          return showBookErr('Enter a valid email address.');
        }
        const todayIso = getTodayIsoDate();
        if (!checkInDate || checkInDate < todayIso) {
          return showBookErr('Please select today or a future check-in date.');
        }
        if (!durationOfStay || durationOfStay.length < 2) {
          return showBookErr('Specify expected duration of stay.');
        }
        const maxRooms = listing ? Number(listing.vacantBeds || 0) : 50;
        if (!Number.isFinite(roomsRequired) || roomsRequired < 1 || (listing && roomsRequired > maxRooms)) {
          return showBookErr(maxRooms > 0
            ? `Rooms/beds required must be between 1 and ${maxRooms}.`
            : 'No rooms/beds currently available at this property.');
        }
        if (!Number.isFinite(guestsCount) || guestsCount < 1 || guestsCount > 50) {
          return showBookErr('Number of guests must be between 1 and 50.');
        }

        if (dom.btnSubmitBooking) {
          dom.btnSubmitBooking.disabled = true;
          dom.btnSubmitBooking.textContent = 'Submitting Request...';
        }
        const res = await DataService.createBookingRequest({
          listingId: appState.bookingModalListingId,
          guestName,
          guestMobile: mobileCheck.clean,
          guestEmail,
          checkInDate,
          durationOfStay,
          roomsRequired,
          guestsCount,
          additionalRequirements
        });
        if (dom.btnSubmitBooking) {
          dom.btnSubmitBooking.disabled = false;
          dom.btnSubmitBooking.textContent = 'Submit Booking Request';
        }
        if (!res || !res.ok || !res.booking) {
          return showBookErr((res && res.error) || 'Could not submit booking request.');
        }

        const b = res.booking;
        if (dom.bookingFormWrap) dom.bookingFormWrap.classList.add('hidden');
        if (dom.bookingConfirmationView) dom.bookingConfirmationView.classList.remove('hidden');
        if (dom.confirmBookingCode) dom.confirmBookingCode.textContent = b.bookingCode;
        if (dom.confirmBookingSummary) {
          dom.confirmBookingSummary.innerHTML = `
            <div class="review-kv-grid">
              <div class="review-kv-item"><span>Property</span><strong>${escapeHtml(b.propertyTitle)}</strong></div>
              <div class="review-kv-item"><span>Property ID</span><strong>${escapeHtml(b.propertyCode)}</strong></div>
              <div class="review-kv-item"><span>Check-in Date</span><strong>${escapeHtml(formatBookingDate(b.checkInDate))}</strong></div>
              <div class="review-kv-item"><span>Duration</span><strong>${escapeHtml(b.durationOfStay)}</strong></div>
              <div class="review-kv-item"><span>Rooms / Beds</span><strong>${Number(b.roomsRequired)}</strong></div>
              <div class="review-kv-item"><span>Status</span><strong>${escapeHtml(b.bookingStatus)}</strong></div>
            </div>
          `;
        }
        showToast(`Booking request ${b.bookingCode} submitted!`, 'success');
      });
    }
    if (dom.btnCopyBookingId) {
      dom.btnCopyBookingId.addEventListener('click', () => {
        const code = dom.confirmBookingCode?.textContent || '';
        if (code && navigator.clipboard) {
          navigator.clipboard.writeText(code).then(() => showToast(`Copied ${code}`, 'success')).catch(() => {});
        }
      });
    }
    if (dom.btnConfirmGoBookings) {
      dom.btnConfirmGoBookings.addEventListener('click', () => {
        closeBookingRequestModal();
        switchTab('bookings');
      });
    }
    if (dom.btnConfirmClose) dom.btnConfirmClose.addEventListener('click', closeBookingRequestModal);

    if (dom.btnBookingsSignin) dom.btnBookingsSignin.addEventListener('click', openLoginModal);
    if (dom.btnBookingsRefresh) dom.btnBookingsRefresh.addEventListener('click', () => loadAndRenderUserBookings());
    if (dom.btnBookingsBrowse) dom.btnBookingsBrowse.addEventListener('click', () => switchTab('discover'));
    if (dom.userBookingFilters) {
      dom.userBookingFilters.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        appState.userBookings.filter = pill.dataset.userBookingFilter || 'all';
        renderUserBookings();
      });
    }
    if (dom.userBookingSearch) {
      dom.userBookingSearch.addEventListener('input', () => {
        appState.userBookings.query = dom.userBookingSearch.value;
        renderUserBookings();
      });
    }
    if (dom.btnUserMarkAllRead) {
      dom.btnUserMarkAllRead.addEventListener('click', async () => {
        await DataService.markNotificationsRead(null, 'user');
        await loadAndRenderUserBookings();
      });
    }
    if (dom.userNotificationsList) {
      dom.userNotificationsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-user-notif-read]');
        if (!btn) return;
        await DataService.markNotificationsRead(btn.dataset.userNotifRead, 'user');
        await loadAndRenderUserBookings();
      });
    }
    if (dom.userBookingsList) {
      dom.userBookingsList.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('button[data-copy-code]');
        if (copyBtn) {
          const code = copyBtn.dataset.copyCode;
          if (code && navigator.clipboard) {
            navigator.clipboard.writeText(code).then(() => showToast(`Confirmation code ${code} copied!`, 'success')).catch(() => {});
          }
          return;
        }
        const contactLink = e.target.closest('.btn-contact-track');
        if (contactLink) {
          DataService.recordContactClick(contactLink.dataset.contactId, contactLink.dataset.channel || 'whatsapp');
          return;
        }
        const btn = e.target.closest('button[data-ubook-action][data-id]');
        if (!btn) return;
        const b = appState.userBookings.bookings.find((x) => x.id === btn.dataset.id);
        if (!b) return;
        const act = btn.dataset.ubookAction;
        if (act === 'details') openUserBookingDetailModal(b);
        else if (act === 'cancel') openBookingCancelModal(b);
        else if (act === 'issue') openBookingIssueModal(b);
      });
    }

    if (dom.btnCloseBdetailModal) dom.btnCloseBdetailModal.addEventListener('click', () => dom.bookingDetailModal?.classList.add('hidden'));
    if (dom.bookingDetailModal) {
      dom.bookingDetailModal.addEventListener('click', (e) => {
        if (e.target === dom.bookingDetailModal) dom.bookingDetailModal.classList.add('hidden');
      });
    }

    const closeCancelModal = () => {
      appState.cancellingBookingId = null;
      dom.bookingCancelModal?.classList.add('hidden');
    };
    if (dom.btnCloseBcancelModal) dom.btnCloseBcancelModal.addEventListener('click', closeCancelModal);
    if (dom.btnCancelBcancel) dom.btnCancelBcancel.addEventListener('click', closeCancelModal);
    if (dom.bookingCancelForm) {
      dom.bookingCancelForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!appState.cancellingBookingId) return;
        if (dom.bcancelError) dom.bcancelError.classList.add('hidden');
        if (dom.btnConfirmBcancel) {
          dom.btnConfirmBcancel.disabled = true;
          dom.btnConfirmBcancel.textContent = 'Cancelling...';
        }
        const res = await DataService.cancelMyBooking(appState.cancellingBookingId, dom.bcancelReason?.value || '');
        if (dom.btnConfirmBcancel) {
          dom.btnConfirmBcancel.disabled = false;
          dom.btnConfirmBcancel.textContent = 'Confirm Cancellation';
        }
        if (!res || !res.ok) {
          if (dom.bcancelError) {
            dom.bcancelError.textContent = (res && res.error) || 'Could not cancel booking.';
            dom.bcancelError.classList.remove('hidden');
          }
          return;
        }
        closeCancelModal();
        showToast(`Booking ${res.bookingCode} cancelled.`, 'info');
        await loadAndRenderUserBookings();
      });
    }

    const closeIssueModal = () => {
      appState.issuingBookingId = null;
      dom.bookingIssueModal?.classList.add('hidden');
    };
    if (dom.btnCloseBissueModal) dom.btnCloseBissueModal.addEventListener('click', closeIssueModal);
    if (dom.btnCancelBissue) dom.btnCancelBissue.addEventListener('click', closeIssueModal);
    if (dom.bookingIssueForm) {
      dom.bookingIssueForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!appState.issuingBookingId) return;
        if (dom.bissueError) dom.bissueError.classList.add('hidden');
        const reason = dom.bissueReason?.value || '';
        const details = (dom.bissueDetails?.value || '').trim();
        if (details.length < 5) {
          if (dom.bissueError) {
            dom.bissueError.textContent = 'Please describe the issue (min 5 characters).';
            dom.bissueError.classList.remove('hidden');
          }
          return;
        }
        if (dom.btnSubmitBissue) {
          dom.btnSubmitBissue.disabled = true;
          dom.btnSubmitBissue.textContent = 'Submitting...';
        }
        const res = await DataService.reportBookingIssue(appState.issuingBookingId, reason, details);
        if (dom.btnSubmitBissue) {
          dom.btnSubmitBissue.disabled = false;
          dom.btnSubmitBissue.textContent = 'Submit Issue';
        }
        if (!res || !res.ok) {
          if (dom.bissueError) {
            dom.bissueError.textContent = (res && res.error) || 'Could not submit issue.';
            dom.bissueError.classList.remove('hidden');
          }
          return;
        }
        closeIssueModal();
        showToast('Issue reported to HimNivas support.', 'success');
        await loadAndRenderUserBookings();
      });
    }

    // ==================== OWNER DASHBOARD SIDEBAR, BOOKINGS & VERIFICATION ====================
    if (dom.ownerSidebarNav) {
      dom.ownerSidebarNav.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-owner-section]');
        if (!btn) return;
        switchOwnerSection(btn.dataset.ownerSection);
      });
    }
    document.addEventListener('click', (e) => {
      const jumpBtn = e.target.closest('button[data-jump-owner-sec]');
      if (jumpBtn) switchOwnerSection(jumpBtn.dataset.jumpOwnerSec);
    });
    if (dom.ownerBookingFilters) {
      dom.ownerBookingFilters.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        appState.ownerDashboard.bookingFilter = pill.dataset.ownerBookingFilter || 'all';
        renderOwnerBookings();
      });
    }
    if (dom.ownerBookingSearch) {
      dom.ownerBookingSearch.addEventListener('input', () => {
        appState.ownerDashboard.bookingQuery = dom.ownerBookingSearch.value;
        renderOwnerBookings();
      });
    }

    const handleOwnerBookingActionClick = async (action, bookingId, customNote = '', visitAt = null) => {
      const b = appState.ownerDashboard.bookings.find((x) => x.id === bookingId);
      if (!b) return;
      if (action === 'view') {
        openOwnerBookingModal(b);
        return;
      }
      if (action === 'request_info' && !customNote) {
        const msg = window.prompt(`Enter the question / info needed from ${b.guestName}:`, b.ownerNote || '');
        if (msg === null) return;
        customNote = msg.trim();
        if (customNote.length < 3) return showToast('Please enter at least 3 characters.', 'error');
      }
      if (action === 'schedule_visit' && !visitAt) {
        openOwnerBookingModal(b);
        showToast('Choose the visit date & time below and click Schedule Visit.', 'info');
        return;
      }
      if ((action === 'reject' || action === 'cancel') && !customNote) {
        const reason = window.prompt(`Optional reason to ${action === 'reject' ? 'reject' : 'cancel'} ${b.bookingCode}:`, '');
        if (reason === null) return;
        customNote = reason.trim();
      }
      const res = await DataService.ownerBookingAction(bookingId, action, customNote, visitAt);
      if (!res || !res.ok) {
        return showToast((res && res.error) || 'Could not update booking.', 'error');
      }
      const labels = {
        accept: `Accepted ${res.bookingCode}! Customer received their 6-digit confirmation code.`,
        reject: `Rejected ${res.bookingCode}.`,
        request_info: `Info request sent to customer for ${res.bookingCode}.`,
        schedule_visit: `Visit scheduled for ${res.bookingCode}!`,
        cancel: `Marked ${res.bookingCode} as Cancelled.`
      };
      showToast(labels[action] || 'Booking updated.', 'success');
      await loadAndRenderOwnerDashboard();
      if (appState.activeOwnerBookingId === bookingId && !dom.ownerBookingModal?.classList.contains('hidden')) {
        const updated = appState.ownerDashboard.bookings.find((x) => x.id === bookingId);
        if (updated) openOwnerBookingModal(updated);
      }
    };

    const handleVerifyCodeSubmit = async (formEl) => {
      const bookingId = formEl.dataset.bookingId;
      const inputEl = formEl.querySelector('.owner-verify-code-input');
      const code = (inputEl?.value || '').replace(/\D/g, '');
      if (!/^\d{6}$/.test(code)) {
        return showToast('Enter the 6-digit confirmation code.', 'error');
      }
      const btn = formEl.querySelector('button[type="submit"]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Verifying...';
      }
      const res = await DataService.ownerVerifyBookingCode(bookingId, code);
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Verify Confirmation Code';
      }
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Verification failed.', 'error');
        await loadAndRenderOwnerDashboard();
        if (appState.activeOwnerBookingId === bookingId && !dom.ownerBookingModal?.classList.contains('hidden')) {
          const updated = appState.ownerDashboard.bookings.find((x) => x.id === bookingId);
          if (updated) openOwnerBookingModal(updated);
        }
        return;
      }
      showToast(`Booking Successfully Verified Through HimNivas (${res.bookingCode})!`, 'success');
      await DataService.syncFromServer();
      refreshView();
      await loadAndRenderOwnerDashboard();
      if (appState.activeOwnerBookingId === bookingId && !dom.ownerBookingModal?.classList.contains('hidden')) {
        const updated = appState.ownerDashboard.bookings.find((x) => x.id === bookingId);
        if (updated) openOwnerBookingModal(updated);
      }
    };

    if (dom.ownerBookingsList) {
      dom.ownerBookingsList.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-ob-action][data-id]');
        if (!btn) return;
        handleOwnerBookingActionClick(btn.dataset.obAction, btn.dataset.id);
      });
      dom.ownerBookingsList.addEventListener('submit', (e) => {
        const formEl = e.target.closest('.owner-verify-code-form');
        if (!formEl) return;
        e.preventDefault();
        handleVerifyCodeSubmit(formEl);
      });
    }
    if (dom.ownerOverviewRecentBookings) {
      dom.ownerOverviewRecentBookings.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-ob-action][data-id]');
        if (!btn) return;
        handleOwnerBookingActionClick(btn.dataset.obAction, btn.dataset.id);
      });
    }
    if (dom.btnCloseObmModal) {
      dom.btnCloseObmModal.addEventListener('click', () => {
        appState.activeOwnerBookingId = null;
        dom.ownerBookingModal?.classList.add('hidden');
      });
    }
    if (dom.ownerBookingModal) {
      dom.ownerBookingModal.addEventListener('click', (e) => {
        if (e.target === dom.ownerBookingModal) {
          appState.activeOwnerBookingId = null;
          dom.ownerBookingModal.classList.add('hidden');
        }
      });
    }
    if (dom.obmBody) {
      dom.obmBody.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-obm-submit][data-id]');
        if (!btn) return;
        const act = btn.dataset.obmSubmit;
        const id = btn.dataset.id;
        const note = (document.getElementById('obm-action-note')?.value || '').trim();
        let visitAt = null;
        if (act === 'schedule_visit') {
          const dtVal = document.getElementById('obm-visit-datetime')?.value || '';
          if (!dtVal) return showToast('Select visit date and time first.', 'error');
          visitAt = new Date(dtVal).toISOString();
        }
        if (act === 'request_info' && note.length < 3) {
          return showToast('Enter the information/question you need in the message box.', 'error');
        }
        handleOwnerBookingActionClick(act, id, note, visitAt);
      });
      dom.obmBody.addEventListener('submit', (e) => {
        const formEl = e.target.closest('.owner-verify-code-form');
        if (!formEl) return;
        e.preventDefault();
        handleVerifyCodeSubmit(formEl);
      });
    }

    if (dom.btnOwnerMarkAllRead) {
      dom.btnOwnerMarkAllRead.addEventListener('click', async () => {
        await DataService.markNotificationsRead(null, 'owner');
        await loadAndRenderOwnerDashboard();
      });
    }
    if (dom.ownerNotificationsList) {
      dom.ownerNotificationsList.addEventListener('click', async (e) => {
        const openBtn = e.target.closest('button[data-owner-notif-open]');
        if (openBtn) {
          const notif = (appState.ownerDashboard.notifications || []).find((n) => n.id === openBtn.dataset.ownerNotifOpen);
          if (!notif) return;
          switchOwnerSection(notif.bookingId ? 'bookings' : notif.listingId ? 'properties' : 'overview');
          if (!notif.isRead) {
            await DataService.markNotificationsRead(notif.id, 'owner');
            await loadAndRenderOwnerDashboard();
          }
          return;
        }
        const btn = e.target.closest('button[data-owner-notif-read]');
        if (!btn) return;
        await DataService.markNotificationsRead(btn.dataset.ownerNotifRead, 'owner');
        await loadAndRenderOwnerDashboard();
      });
    }
    if (dom.ownerSettingsForm) {
      dom.ownerSettingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (dom.settingsFormError) dom.settingsFormError.classList.add('hidden');
        const ownerName = (dom.settingsOwnerName?.value || '').trim();
        const ownerType = dom.settingsOwnerType?.value || 'Individual';
        const whatsappNumber = (dom.settingsOwnerWhatsapp?.value || '').replace(/\D/g, '');
        const email = (dom.settingsOwnerEmail?.value || '').trim();

        if (dom.btnSaveOwnerSettings) {
          dom.btnSaveOwnerSettings.disabled = true;
          dom.btnSaveOwnerSettings.textContent = 'Saving...';
        }
        const res = await DataService.ownerUpdateProfile({ ownerName, whatsappNumber, email, ownerType });
        if (dom.btnSaveOwnerSettings) {
          dom.btnSaveOwnerSettings.disabled = false;
          dom.btnSaveOwnerSettings.textContent = 'Save Account Settings';
        }
        if (!res || !res.ok) {
          if (dom.settingsFormError) {
            dom.settingsFormError.textContent = (res && res.error) || 'Could not update profile.';
            dom.settingsFormError.classList.remove('hidden');
          }
          return;
        }
        const cur = DataService.getAuthUser();
        if (cur) DataService.loginUser({ ...cur, name: ownerName });
        showToast('Owner account settings saved!', 'success');
        await loadAndRenderOwnerDashboard();
      });
    }

    if (dom.btnCloseReportModal) dom.btnCloseReportModal.addEventListener('click', closeReportModal);
    if (dom.btnCancelReportModal) dom.btnCancelReportModal.addEventListener('click', closeReportModal);
    if (dom.reportModal) {
      dom.reportModal.addEventListener('click', (e) => {
        if (e.target === dom.reportModal) closeReportModal();
      });
    }
    if (dom.reportForm) {
      dom.reportForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!appState.reportingListingId) return;
        if (dom.reportFormError) dom.reportFormError.classList.add('hidden');
        const reason = dom.reportReason?.value || 'Other';
        const details = (dom.reportDetails?.value || '').trim();
        if (dom.btnSubmitReport) {
          dom.btnSubmitReport.disabled = true;
          dom.btnSubmitReport.textContent = 'Submitting...';
        }
        const out = await DataService.reportListing(appState.reportingListingId, reason, details);
        if (dom.btnSubmitReport) {
          dom.btnSubmitReport.disabled = false;
          dom.btnSubmitReport.textContent = 'Submit Report';
        }
        if (!out || !out.ok) {
          if (dom.reportFormError) {
            dom.reportFormError.textContent = (out && out.error) || 'Could not submit report.';
            dom.reportFormError.classList.remove('hidden');
          }
          return;
        }
        closeReportModal();
        showToast('Thank you! Report sent to HimNivas moderation team.', 'success');
      });
    }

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
        const totalUnits = parseInt(dom.editTotalUnits?.value || String(Math.max(1, vacantBeds)), 10);
        const availabilityStatus = dom.editAvailabilityStatus?.value || (vacantBeds > 0 ? 'available' : 'full');
        const availableFrom = dom.editAvailableFrom?.value || getTodayIsoDate();
        const minStay = dom.editMinStay?.value || '1 Month';
        const electricity = dom.editElectricity.value.trim();
        const gateRule = dom.editGateRule.value.trim();

        if (Number.isNaN(rent) || rent < 300) {
          dom.editFormError.textContent = 'Enter a valid rent / price (minimum ₹300).';
          dom.editFormError.classList.remove('hidden');
          return;
        }
        if (Number.isNaN(vacantBeds) || vacantBeds < 0) {
          dom.editFormError.textContent = 'Available units/beds must be 0 or more.';
          dom.editFormError.classList.remove('hidden');
          return;
        }
        if (Number.isNaN(totalUnits) || totalUnits < 1 || vacantBeds > totalUnits) {
          dom.editFormError.textContent = 'Total units must be at least equal to available units.';
          dom.editFormError.classList.remove('hidden');
          return;
        }

        dom.btnSaveEditModal.disabled = true;
        dom.btnSaveEditModal.textContent = 'Saving...';
        const res = await DataService.updateListing(appState.editingListingId, {
          rent,
          vacantBeds,
          totalUnits,
          availabilityStatus,
          availableFrom,
          minStay,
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
        if (appState.activeTab === 'dashboard') {
          loadAndRenderOwnerDashboard();
        }
        showToast('Availability & pricing updated live!', 'success');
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
        const placeVal = dom.poiPlace.value.trim();
        const stateVal = (dom.poiState?.value || '').trim();
        const q = [placeVal, stateVal].filter(Boolean).join(', ');
        if (!placeVal) return showToast('Enter a city, town or locality first.', 'error');
        dom.btnPoiGeocode.disabled = true;
        dom.btnPoiGeocode.textContent = '...';
        try {
          const hit = await geocodePlace(q);
          if (!hit) {
            showToast(`"${placeVal}" not found — tap directly on the map below.`, 'error');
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
        const state = (dom.poiState?.value || 'Himachal Pradesh').trim() || 'Himachal Pradesh';
        if (name.length < 3) return showPoiErr('Enter a valid name (minimum 3 characters).');
        if (place.length < 2) return showPoiErr('Enter the city, town, or locality.');

        if (!appState.poiCustomCoords) {
          try {
            const hit = await geocodePlace([place, state].filter(Boolean).join(', '));
            if (hit) setPoiCustomPin(hit.lat, hit.lng);
          } catch {
            // Fall through to validation message
          }
        }
        if (!appState.poiCustomCoords) {
          return showPoiErr('Click "Find Pin" or tap on the map to pin its location inside India.');
        }
        if (!isInsideIndia(appState.poiCustomCoords.lat, appState.poiCustomCoords.lng)) {
          return showPoiErr('Location must be inside India.');
        }

        dom.btnSubmitPoi.disabled = true;
        dom.btnSubmitPoi.textContent = 'Adding...';
        const out = await DataService.addCommunityPoi({
          name,
          cat,
          place,
          state,
          country: 'India',
          lat: Number(appState.poiCustomCoords.lat.toFixed(5)),
          lng: Number(appState.poiCustomCoords.lng.toFixed(5))
        });
        dom.btnSubmitPoi.disabled = false;
        dom.btnSubmitPoi.textContent = 'Add to Map';

        if (!out || !out.ok || !out.poi) {
          return showPoiErr((out && out.error) || 'Could not add institute.');
        }

        appState.hpPois.push(indexPoi(out.poi));
        if (dom.poiCountAll) dom.poiCountAll.textContent = `(${appState.hpPois.length.toLocaleString('en-IN')})`;
        closeSuggestPoiModal();
        renderHpPois();
        selectHpPoi(out.poi);
        showToast(`"${out.poi.name}" added to HimNivas map!`, 'success');
      });
    }
  }

  function openOwnerEditModal(listing) {
    if (!isOwnerAuthenticated()) {
      openLoginModal();
      return;
    }
    appState.editingListingId = listing.id;
    dom.editModalSubtitle.textContent = `${listing.title} · ${listing.area}`;
    if (dom.labelEditRent) {
      dom.labelEditRent.textContent = listing.priceUnit === 'night' ? 'Per Night Price (₹)' : 'Monthly Rent (₹)';
    }
    dom.editRent.value = String(listing.rent);
    dom.editBeds.value = String(listing.vacantBeds);
    if (dom.editTotalUnits) dom.editTotalUnits.value = String(listing.totalUnits ?? Math.max(1, listing.vacantBeds));
    if (dom.editAvailabilityStatus) dom.editAvailabilityStatus.value = listing.availabilityStatus || (listing.vacantBeds > 0 ? 'available' : 'full');
    if (dom.editAvailableFrom) dom.editAvailableFrom.value = listing.availableFrom || getTodayIsoDate();
    if (dom.editMinStay) dom.editMinStay.value = listing.minStay || '1 Month';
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
    dom.poiPinStatus.textContent = 'Search city/locality above or tap anywhere inside India on the map below to pin exact location:';
    dom.suggestPoiModal.classList.remove('hidden');
    initPoiPickerMap();
  }

  function closeSuggestPoiModal() {
    if (dom.suggestPoiModal) dom.suggestPoiModal.classList.add('hidden');
  }

  function initPoiPickerMap() {
    if (typeof L === 'undefined' || !dom.poiPickerMap) return;
    if (!appState.poiPickerMap) {
      const startLat = appState.referencePoint.type !== 'none' ? appState.referencePoint.lat : INDIA_CENTER.lat;
      const startLng = appState.referencePoint.type !== 'none' ? appState.referencePoint.lng : INDIA_CENTER.lng;
      const startZoom = appState.referencePoint.type !== 'none' ? 12 : INDIA_CENTER.zoom;

      const picker = L.map(dom.poiPickerMap, {
        zoomControl: true,
        minZoom: 4,
        maxZoom: 21,
        worldCopyJump: false
      }).setView([startLat, startLng], startZoom);

      loadVectorMapLibrary().then(() => addStreetLayerSafely(picker, createHighDetailStreetLayer()));

      picker.on('click', (e) => {
        if (!isInsideIndia(e.latlng.lat, e.latlng.lng)) {
          showToast('Please pin inside India.', 'error');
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
    if (dom.ownerAvailableFrom && !dom.ownerAvailableFrom.value) {
      dom.ownerAvailableFrom.value = getTodayIsoDate();
    }
    const initParams = new URLSearchParams(window.location.search);
    const initTab = initParams.get('tab');
    let savedSel = null;
    try {
      const rawSel = localStorage.getItem('himnivas_selected_plan_v1');
      if (rawSel) savedSel = JSON.parse(rawSel);
    } catch {}
    const initPlan = (initParams.get('plan') || savedSel?.planCode || '').trim().toLowerCase();
    if (['monthly', 'six_months', 'annual', 'basic_business', 'professional', 'business_plus', 'free'].includes(initPlan)) {
      appState.selectedPlan = initPlan;
    }
    const initCoupon = (initParams.get('coupon') || savedSel?.couponCode || '').trim().toUpperCase();
    if (initCoupon && appState.selectedPlan !== 'free') {
      appState.pendingCouponFromUrl = initCoupon;
    }
    const initCat = (initParams.get('category') || '').trim();
    const initStep = parseInt(initParams.get('step') || '1', 10);
    let keepModalOpenOnBoot = false;

    if (initTab === 'onboard') {
      switchTab('onboard');
      if (!isOwnerAuthenticated()) {
        lockWizardForUnauthenticated();
        if (PROPERTY_CATEGORIES[initCat] || (Number.isFinite(initStep) && initStep > 1)) {
          keepModalOpenOnBoot = true;
          requireAuthForListingForm(
            PROPERTY_CATEGORIES[initCat] ? initCat : null,
            'Please sign in with your mobile number before opening the property listing form.'
          );
        }
      }
    } else if (!isOwnerAuthenticated()) {
      lockWizardForUnauthenticated();
    }

    initMap();
    appState.geoReadyPromise = loadGeoData();
    bindEvents();
    syncAuthScreen({ keepLoginOpenIfGuest: keepModalOpenOnBoot });
    registerServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
