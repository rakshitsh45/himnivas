/**
 * HimNivas Founder Admin Panel
 * Authenticated strictly via verified Indian Mobile OTP + DB is_admin check.
 */
(() => {
  'use strict';

  const AUTH_STORAGE_KEY = 'himnivas_auth_user_v1';

  const state = {
    authUser: null,
    pendingOtp: false,
    pendingDraft: null,
    otpTimer: null,
    activeTab: 'listings',
    listingFilter: 'all',
    listingQuery: '',
    paymentFilter: 'all',
    paymentQuery: '',
    userFilter: 'all',
    userQuery: '',
    bookingFilter: 'all',
    bookingQuery: '',
    editingListingId: null,
    dashboard: {
      settings: { autoApproveListings: true, listingFeeEnabled: true, oneTimePriceInr: 99, monthlyPriceInr: 69, upiId: '', upiPayeeName: 'HimNivas', razorpayKeyId: '' },
      stats: {},
      listings: [],
      users: [],
      communityPois: [],
      recentLeads: [],
      payments: [],
      coupons: [],
      couponRedemptions: [],
      bookings: [],
      bookingVerifications: [],
      bookingIssues: [],
      listingReports: []
    }
  };

  const dom = {};

  function getCloudConfig() {
    const cfg = window.HIMNIVAS_CONFIG || window.ROOMSAATHI_CONFIG || {};
    const url = (cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
    const key = (cfg.supabaseAnonKey || '').trim();
    return { configured: Boolean(url && key && url.startsWith('https://')), url, key };
  }

  function supabaseHeaders() {
    const { key } = getCloudConfig();
    return {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
    };
  }

  function escapeHtml(value) {
    return String(value ?? '')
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

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatRupees(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }

  function showToast(msg, type = 'info') {
    if (!dom.toastContainer) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.classList.add('toast-hide');
      setTimeout(() => el.remove(), 250);
    }, 3200);
  }

  function getSavedAuthUser() {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.phone && parsed.phone !== 'guest' && parsed.sessionToken ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveAuthUser(user) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    state.authUser = user;
  }

  function clearAuthUser() {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    state.authUser = null;
  }

  async function callRpc(fnName, payload) {
    const cloud = getCloudConfig();
    if (!cloud.configured) throw new Error('Supabase configuration missing.');
    const res = await fetch(`${cloud.url}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: supabaseHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || `RPC ${fnName} failed`);
    }
    return data;
  }

  function showLoginError(msg) {
    dom.loginError.textContent = msg;
    dom.loginError.classList.remove('hidden');
  }

  function resetOtpUi() {
    if (state.otpTimer) {
      clearInterval(state.otpTimer);
      state.otpTimer = null;
    }
    state.pendingOtp = false;
    state.pendingDraft = null;
    dom.loginName.readOnly = false;
    dom.loginPhone.readOnly = false;
    dom.loginOtp.value = '';
    dom.otpStep.classList.add('hidden');
    dom.loginError.classList.add('hidden');
    dom.btnSendOtp.classList.remove('hidden');
    dom.btnSendOtp.disabled = false;
    dom.btnSendOtp.textContent = 'Send Admin OTP';
    dom.btnVerifyOtp.classList.add('hidden');
    dom.btnChangePhone.classList.add('hidden');
    dom.btnResendOtp.disabled = false;
    dom.btnResendOtp.textContent = 'Resend OTP';
  }

  function startOtpCooldown(seconds = 30) {
    if (state.otpTimer) clearInterval(state.otpTimer);
    let left = seconds;
    dom.btnResendOtp.disabled = true;
    dom.btnResendOtp.textContent = `Resend in ${left}s`;
    state.otpTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.otpTimer);
        state.otpTimer = null;
        dom.btnResendOtp.disabled = false;
        dom.btnResendOtp.textContent = 'Resend OTP';
      } else {
        dom.btnResendOtp.textContent = `Resend in ${left}s`;
      }
    }, 1000);
  }

  async function sendAdminOtp() {
    dom.loginError.classList.add('hidden');
    const name = dom.loginName.value.trim();
    const phone = dom.loginPhone.value.replace(/\D/g, '').slice(0, 10);
    dom.loginPhone.value = phone;

    if (name.length < 2) return showLoginError('Enter Founder name (min 2 characters).');
    if (!/^[6-9]\d{9}$/.test(phone)) return showLoginError('Enter a valid 10-digit Indian mobile number.');

    const cloud = getCloudConfig();
    if (!cloud.configured) return showLoginError('Backend configuration missing.');

    dom.btnSendOtp.disabled = true;
    dom.btnSendOtp.textContent = 'Sending OTP...';

    try {
      const res = await fetch(`${cloud.url}/functions/v1/auth-otp`, {
        method: 'POST',
        headers: supabaseHeaders(),
        body: JSON.stringify({ action: 'send', name, phone })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        dom.btnSendOtp.disabled = false;
        dom.btnSendOtp.textContent = 'Send Admin OTP';
        return showLoginError(data.error || 'Could not send OTP.');
      }

      state.pendingOtp = true;
      state.pendingDraft = { name, phone };
      dom.loginName.readOnly = true;
      dom.loginPhone.readOnly = true;
      if (data.mode === 'test_preview' && data.testOtp) {
        dom.otpBanner.innerHTML = `Founder Test OTP for <strong>${escapeHtml(data.maskedPhone || phone)}</strong>: <strong>${escapeHtml(data.testOtp)}</strong>`;
      } else {
        dom.otpBanner.innerHTML = `6-digit SMS OTP sent to <strong>${escapeHtml(data.maskedPhone || phone)}</strong>.`;
      }
      dom.otpStep.classList.remove('hidden');
      dom.btnSendOtp.classList.add('hidden');
      dom.btnVerifyOtp.classList.remove('hidden');
      dom.btnChangePhone.classList.remove('hidden');
      dom.loginOtp.value = '';
      dom.loginOtp.focus();
      startOtpCooldown(data.cooldownSec || 30);
    } catch {
      dom.btnSendOtp.disabled = false;
      dom.btnSendOtp.textContent = 'Send Admin OTP';
      showLoginError('Network error while requesting OTP.');
    }
  }

  async function verifyAdminOtp(e) {
    e.preventDefault();
    if (!state.pendingOtp || !state.pendingDraft) {
      return sendAdminOtp();
    }
    dom.loginError.classList.add('hidden');
    const otp = dom.loginOtp.value.replace(/\D/g, '');
    if (!/^\d{6}$/.test(otp)) return showLoginError('Enter the 6-digit OTP.');

    const cloud = getCloudConfig();
    dom.btnVerifyOtp.disabled = true;
    dom.btnVerifyOtp.textContent = 'Verifying...';

    try {
      const res = await fetch(`${cloud.url}/functions/v1/auth-otp`, {
        method: 'POST',
        headers: supabaseHeaders(),
        body: JSON.stringify({
          action: 'verify',
          phone: state.pendingDraft.phone,
          otp
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.verified || !data.sessionToken) {
        dom.btnVerifyOtp.disabled = false;
        dom.btnVerifyOtp.textContent = 'Verify & Open Admin';
        return showLoginError(data.error || 'OTP verification failed.');
      }

      saveAuthUser({
        name: data.name || state.pendingDraft.name,
        phone: data.phone || state.pendingDraft.phone,
        sessionToken: data.sessionToken,
        verifiedAt: Date.now()
      });

      const loaded = await loadDashboard({ silentAuthError: false });
      if (!loaded) {
        clearAuthUser();
        resetOtpUi();
      }
    } catch {
      dom.btnVerifyOtp.disabled = false;
      dom.btnVerifyOtp.textContent = 'Verify & Open Admin';
      showLoginError('Network error during OTP verification.');
    }
  }

  async function loadDashboard({ silentAuthError = false } = {}) {
    if (!state.authUser) return false;
    try {
      const data = await callRpc('admin_get_dashboard', {
        p_phone: state.authUser.phone,
        p_session_token: state.authUser.sessionToken
      });
      if (!data.ok) {
        if (!silentAuthError) {
          showLoginError(data.error || 'Access denied: Founder Admin privileges required.');
        }
        return false;
      }
      state.dashboard = {
        settings: data.settings || { autoApproveListings: true },
        stats: data.stats || {},
        listings: Array.isArray(data.listings) ? data.listings : [],
        users: Array.isArray(data.users) ? data.users : [],
        communityPois: Array.isArray(data.communityPois) ? data.communityPois : [],
        recentLeads: Array.isArray(data.recentLeads) ? data.recentLeads : [],
        payments: Array.isArray(data.payments) ? data.payments : [],
        coupons: Array.isArray(data.coupons) ? data.coupons : [],
        couponRedemptions: Array.isArray(data.couponRedemptions) ? data.couponRedemptions : [],
        bookings: Array.isArray(data.bookings) ? data.bookings : [],
        bookingVerifications: Array.isArray(data.bookingVerifications) ? data.bookingVerifications : [],
        bookingIssues: Array.isArray(data.bookingIssues) ? data.bookingIssues : [],
        listingReports: Array.isArray(data.listingReports) ? data.listingReports : []
      };

      dom.loginScreen.classList.add('hidden');
      dom.adminShell.classList.remove('hidden');
      dom.headerUser.textContent = `Signed in as ${state.authUser.name} (+91 ${state.authUser.phone})`;
      renderAll();
      return true;
    } catch (err) {
      if (!silentAuthError) {
        showLoginError((err && err.message) || 'Could not load admin dashboard.');
      }
      return false;
    }
  }

  function renderAll() {
    renderSettingsAndKpis();
    renderListings();
    renderBookingsAndVerifications();
    renderReportedIssues();
    renderPaymentsAndCoupons();
    renderUsers();
    renderPois();
    renderLeads();
  }

  function renderSettingsAndKpis() {
    const s = state.dashboard.stats || {};
    const autoOn = Boolean(state.dashboard.settings?.autoApproveListings);

    dom.toggleAutoApprove.checked = autoOn;
    dom.toggleAutoApproveText.textContent = autoOn ? 'Auto-Approve ON' : 'Auto-Approve OFF';
    dom.autoApproveDesc.textContent = autoOn
      ? 'New PG/room listings go live automatically as soon as an owner publishes.'
      : 'Manual review mode: new listings stay in "Pending" until you approve them.';

    const pendingCount = Number(s.pendingListings || 0);
    if (pendingCount > 0) {
      dom.btnApproveAllPending.classList.remove('hidden');
      dom.btnApproveAllPending.textContent = `Approve All Pending (${pendingCount})`;
    } else {
      dom.btnApproveAllPending.classList.add('hidden');
    }

    dom.kpiOwners.textContent = String(s.pgOwnersCount ?? 0);
    dom.kpiOwnersSub.textContent = 'Distinct property owner phones';
    dom.kpiStudents.textContent = String(s.studentsCount ?? 0);
    dom.kpiStudentsSub.textContent = `${s.totalUsers ?? 0} total registered users (${s.verifiedUsers ?? 0} verified)`;
    dom.kpiListingsLive.textContent = String(s.approvedListings ?? 0);
    dom.kpiListingsSub.textContent = `${s.totalListings ?? 0} total · ${s.featuredListings ?? 0} featured`;
    dom.kpiModeration.textContent = `${s.pendingListings ?? 0} / ${s.hiddenListings ?? 0}`;
    dom.kpiModerationSub.textContent = `${s.fullListings ?? 0} waitlist (0 beds)`;
    dom.kpiLeads.textContent = String(s.totalContactClicks ?? 0);
    dom.kpiLeadsSub.textContent = `${s.whatsappClicks ?? 0} WhatsApp · ${s.callClicks ?? 0} Call`;
    dom.kpiPois.textContent = String(s.communityPoisCount ?? 0);
    if (dom.kpiRevenue) {
      dom.kpiRevenue.textContent = formatRupees(s.totalRevenueInr ?? 0);
      dom.kpiRevenueSub.textContent = `${s.paidPaymentsCount ?? 0} paid · ${s.pendingPaymentsCount ?? 0} pending · ${s.expiredSubscriptionsCount ?? 0} expired`;
    }
    if (dom.kpiBookings) {
      dom.kpiBookings.textContent = String(s.totalBookings ?? 0);
      dom.kpiBookingsSub.textContent = `${s.confirmedBookings ?? 0} confirmed · ${s.acceptedBookings ?? 0} accepted · ${s.openBookingIssues ?? 0} open issues`;
    }

    const listings = state.dashboard.listings;
    const isListingExpired = (l) => Boolean(l.isExpired || (l.planExpiresAt && new Date(l.planExpiresAt).getTime() <= Date.now()));
    const counts = {
      all: listings.length,
      pending: listings.filter((l) => l.status === 'pending').length,
      approved: listings.filter((l) => l.status === 'approved').length,
      rejected: listings.filter((l) => l.status === 'rejected').length,
      inactive: listings.filter((l) => l.status === 'inactive' || l.status === 'hidden').length,
      expired: listings.filter(isListingExpired).length,
      draft: listings.filter((l) => l.status === 'draft').length,
      featured: listings.filter((l) => l.isFeatured).length,
      full: listings.filter((l) => Number(l.vacantBeds) <= 0).length
    };
    const labels = {
      all: 'All',
      pending: 'Pending Review',
      approved: 'Approved',
      rejected: 'Rejected',
      inactive: 'Inactive',
      expired: 'Expired Plans',
      draft: 'Draft',
      featured: 'Featured',
      full: 'Full (0 Units)'
    };
    dom.listingFilterButtons.forEach((btn) => {
      const key = btn.dataset.statusFilter;
      btn.textContent = `${labels[key] || key} (${counts[key] ?? 0})`;
      btn.classList.toggle('active', state.listingFilter === key);
    });
  }

  function formatCategoryLabel(cat) {
    const map = {
      individual_room: 'Individual Room',
      pg: 'PG Accommodation',
      hostel: 'Hostel',
      flat: 'Flat / Apartment',
      independent_house: 'Independent House',
      homestay: 'Homestay / Guest House'
    };
    return map[cat] || cat || 'Property';
  }

  function renderListings() {
    const q = state.listingQuery.trim().toLowerCase();
    const filtered = state.dashboard.listings.filter((item) => {
      if (state.listingFilter === 'pending' && item.status !== 'pending') return false;
      if (state.listingFilter === 'approved' && item.status !== 'approved') return false;
      if (state.listingFilter === 'rejected' && item.status !== 'rejected') return false;
      if (state.listingFilter === 'inactive' && item.status !== 'inactive' && item.status !== 'hidden') return false;
      if (state.listingFilter === 'expired' && !(item.isExpired || (item.planExpiresAt && new Date(item.planExpiresAt).getTime() <= Date.now()))) return false;
      if (state.listingFilter === 'draft' && item.status !== 'draft') return false;
      if (state.listingFilter === 'featured' && !item.isFeatured) return false;
      if (state.listingFilter === 'full' && Number(item.vacantBeds) > 0) return false;
      if (q) {
        const hay = `${item.propertyCode || ''} ${item.id} ${item.title} ${item.area} ${item.locality || ''} ${item.city || ''} ${item.district || ''} ${item.state || ''} ${item.country || ''} ${item.ownerName} ${item.ownerPhone} ${item.createdByPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      dom.listingsList.innerHTML = `<div class="admin-empty">No listings match this filter.</div>`;
      return;
    }

    const statusBadgeMap = {
      approved: { cls: 'badge-approved', label: 'Approved · Live' },
      pending: { cls: 'badge-pending', label: 'Pending Review' },
      rejected: { cls: 'badge-rejected', label: 'Rejected' },
      inactive: { cls: 'badge-hidden', label: 'Inactive' },
      hidden: { cls: 'badge-hidden', label: 'Inactive' },
      draft: { cls: 'badge-draft', label: 'Draft' }
    };

    dom.listingsList.innerHTML = filtered.map((item) => {
      const photo = Array.isArray(item.photos) && item.photos[0] ? item.photos[0] : './icon.png';
      const st = statusBadgeMap[item.status] || statusBadgeMap.pending;
      const catLabel = formatCategoryLabel(item.propertyCategory);
      const priceSuffix = item.priceUnit === 'night' ? '/night' : '/mo';
      const inspectBtn = `<button type="button" class="btn btn-primary btn-sm" data-action="inspect" data-id="${escapeHtml(item.id)}">Review Details</button>`;
      const approveBtn = item.status !== 'approved'
        ? `<button type="button" class="btn btn-secondary btn-sm" data-action="approve" data-id="${escapeHtml(item.id)}">Approve</button>`
        : '';
      const hideBtn = item.status !== 'inactive' && item.status !== 'hidden'
        ? `<button type="button" class="btn btn-secondary btn-sm" data-action="inactive" data-id="${escapeHtml(item.id)}">Set Inactive</button>`
        : `<button type="button" class="btn btn-secondary btn-sm" data-action="approve" data-id="${escapeHtml(item.id)}">Activate</button>`;
      const featureBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-feature" data-id="${escapeHtml(item.id)}">${item.isFeatured ? 'Unfeature' : 'Make Featured'}</button>`;
      const verifyBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-verify" data-id="${escapeHtml(item.id)}">${item.isVerified ? 'Remove Verified' : 'Mark Verified'}</button>`;
      const editBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(item.id)}">Edit Rent/Units</button>`;
      const delBtn = `<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete" data-id="${escapeHtml(item.id)}">Delete</button>`;

      return `
        <article class="admin-item-card">
          <div class="admin-item-main">
            <img src="${escapeHtml(sanitizeMediaUrl(photo))}" alt="${escapeHtml(item.title)}" class="admin-thumb" loading="lazy" />
            <div class="admin-item-body">
              <div class="admin-item-top">
                <div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                    <span class="prop-id-pill">${escapeHtml(item.propertyCode || item.id)}</span>
                    <span class="pg-chip-indigo">${escapeHtml(catLabel)}</span>
                  </div>
                  <h3>${escapeHtml(item.title)}</h3>
                </div>
                <div class="admin-badge-row">
                  <span class="admin-status-badge ${st.cls}">${st.label}</span>
                  ${item.isFeatured ? '<span class="admin-status-badge badge-featured">Featured</span>' : ''}
                  ${item.isVerified ? '<span class="admin-status-badge badge-verified">HimNivas Verified</span>' : ''}
                  ${item.couponUsed ? `<span class="admin-status-badge badge-verified">Coupon: ${escapeHtml(item.couponUsed)}</span>` : ''}
                  ${item.status === 'pending' && item.paymentStatus === 'paid' ? '<span class="admin-status-badge badge-approved">Payment Verified</span>' : ''}
                  ${item.paymentStatus === 'pending_verification' ? '<span class="admin-status-badge badge-pending">UPI Pending</span>' : ''}
                  ${item.planExpiresAt
                    ? (item.isExpired || new Date(item.planExpiresAt).getTime() <= Date.now()
                        ? `<span class="admin-status-badge badge-rejected">Expired: ${escapeHtml(formatDate(item.planExpiresAt))}</span>`
                        : `<span class="admin-status-badge badge-hidden">Renews: ${escapeHtml(formatDate(item.planExpiresAt))}</span>`)
                    : ''}
                  ${Number(item.vacantBeds) <= 0 ? '<span class="admin-status-badge badge-full">Full (0 units)</span>' : ''}
                </div>
              </div>
              <p class="admin-item-meta">
                <strong>${escapeHtml(item.area)}</strong> · ${escapeHtml(item.gender)} · ${escapeHtml(item.roomType)} ·
                Price: <strong>${formatRupees(item.rent)}${priceSuffix}</strong> (Deposit: ${formatRupees(item.deposit)}) ·
                Units: <strong>${Number(item.vacantBeds)} / ${Number(item.totalUnits || item.vacantBeds)}</strong> ·
                Leads: <strong>${Number(item.contactClicks || 0)}</strong>
              </p>
              <p class="admin-item-meta">
                Owner: <strong>${escapeHtml(item.ownerName || 'Owner')}</strong> (${escapeHtml(item.ownerType || 'Individual')})
                (<a href="tel:+91${escapeHtml(item.ownerPhone)}">+91 ${escapeHtml(item.ownerPhone)}</a> ·
                <a href="https://wa.me/91${escapeHtml(item.whatsappNumber || item.ownerPhone)}" target="_blank" rel="noopener">WhatsApp</a>) ·
                Listed: ${escapeHtml(formatDate(item.createdAt))}
              </p>
              <p class="admin-item-submeta">${escapeHtml(item.electricity)} · ${escapeHtml(item.gateRule)}</p>
              ${item.status === 'rejected' && item.rejectionReason ? `<p class="admin-item-submeta" style="color:#991B1B;font-weight:600;">Rejection: ${escapeHtml(item.rejectionReason)}</p>` : ''}
            </div>
          </div>
          <div class="admin-item-actions">
            ${inspectBtn}
            ${approveBtn}
            ${hideBtn}
            ${featureBtn}
            ${verifyBtn}
            ${editBtn}
            ${delBtn}
          </div>
        </article>
      `;
    }).join('');
  }

  function getAdminBookingStatusClass(status) {
    const map = {
      'Request Submitted': 'bstatus-submitted',
      'Pending Owner Approval': 'bstatus-pending',
      'Visit Scheduled': 'bstatus-visit',
      'Accepted': 'bstatus-accepted',
      'Booking Confirmed': 'bstatus-confirmed',
      'Rejected': 'bstatus-rejected',
      'Cancelled': 'bstatus-cancelled'
    };
    return map[status] || 'bstatus-submitted';
  }

  function renderBookingsAndVerifications() {
    const bookings = state.dashboard.bookings || [];
    const verifications = state.dashboard.bookingVerifications || [];
    const filter = state.bookingFilter || 'all';
    const q = (state.bookingQuery || '').trim().toLowerCase();

    if (dom.bookingFilterButtons) {
      dom.bookingFilterButtons.forEach((btn) => {
        const key = btn.dataset.adminBookingFilter;
        const count = key === 'all' ? bookings.length : bookings.filter((b) => b.bookingStatus === key).length;
        const base = btn.textContent.replace(/\s*\(\d+\)$/, '');
        btn.textContent = `${base} (${count})`;
        btn.classList.toggle('active', filter === key);
      });
    }

    const filtered = bookings.filter((b) => {
      if (filter !== 'all' && b.bookingStatus !== filter) return false;
      if (q) {
        const hay = `${b.bookingCode} ${b.propertyCode} ${b.propertyTitle} ${b.ownerName} ${b.ownerPhone} ${b.guestName} ${b.guestMobile} ${b.guestEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (dom.adminBookingsList) {
      dom.adminBookingsList.innerHTML = filtered.length
        ? filtered.map((b) => {
            const ver = b.verification || null;
            const timelineHtml = Array.isArray(b.timeline) && b.timeline.length
              ? `<div class="booking-timeline" style="margin-top:8px;">${b.timeline.map((t) => `
                  <div class="booking-timeline-item">
                    <div class="booking-timeline-title">${escapeHtml(t.action)}</div>
                    <div class="booking-timeline-meta">${escapeHtml(formatDate(t.createdAt))} · ${escapeHtml((t.actorRole || '').toUpperCase())} (${escapeHtml(t.actorPhone || '')})</div>
                    ${t.note ? `<div class="booking-timeline-note">${escapeHtml(t.note)}</div>` : ''}
                  </div>
                `).join('')}</div>`
              : '';
            return `
              <article class="admin-item-card">
                <div class="admin-item-top">
                  <div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                      <span class="prop-id-pill">${escapeHtml(b.bookingCode)}</span>
                      <span class="pg-chip-indigo">${escapeHtml(b.propertyCode)}</span>
                    </div>
                    <h3>${escapeHtml(b.propertyTitle)} ${b.propertyArea ? `(${escapeHtml(b.propertyArea)})` : ''}</h3>
                  </div>
                  <span class="bstatus-badge ${getAdminBookingStatusClass(b.bookingStatus)}">${escapeHtml(b.bookingStatus)}</span>
                </div>
                <p class="admin-item-meta">
                  Customer: <strong>${escapeHtml(b.guestName)}</strong> (+91 ${escapeHtml(b.guestMobile)} · ${escapeHtml(b.guestEmail)}) ·
                  Owner: <strong>${escapeHtml(b.ownerName)}</strong> (+91 ${escapeHtml(b.ownerPhone)})
                </p>
                <p class="admin-item-meta">
                  Check-in: <strong>${escapeHtml(b.checkInDate || '—')}</strong> ·
                  Duration: <strong>${escapeHtml(b.durationOfStay)}</strong> ·
                  Rooms/Beds: <strong>${Number(b.roomsRequired)}</strong> ·
                  Guests: <strong>${Number(b.guestsCount)}</strong> ·
                  Requested: ${escapeHtml(formatDate(b.createdAt))}
                </p>
                ${ver ? `
                  <p class="admin-item-submeta">
                    Verification: <strong>${ver.isVerified ? `Verified at ${escapeHtml(formatDate(ver.verifiedAt))} by +91 ${escapeHtml(ver.verifiedByPhone)}` : ver.isExpired ? 'Code Expired' : `Pending Customer Code (${Number(ver.attempts)}/${Number(ver.maxAttempts)} attempts)`}</strong>
                  </p>
                ` : ''}
                ${timelineHtml}
              </article>
            `;
          }).join('')
        : '<div class="admin-empty">No booking requests match this filter.</div>';
    }

    if (dom.adminVerificationsList) {
      dom.adminVerificationsList.innerHTML = verifications.length
        ? verifications.map((v) => `
            <article class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <h3><span class="prop-id-pill">${escapeHtml(v.bookingCode)}</span> ${escapeHtml(v.propertyTitle)} (${escapeHtml(v.propertyCode)})</h3>
                  <p class="admin-item-meta">
                    Customer: <strong>${escapeHtml(v.guestName)}</strong> (+91 ${escapeHtml(v.guestPhone)}) ·
                    Owner: <strong>${escapeHtml(v.ownerName)}</strong> (+91 ${escapeHtml(v.ownerPhone)})
                  </p>
                  <p class="admin-item-submeta">
                    Issued: ${escapeHtml(formatDate(v.createdAt))} ·
                    Expires: ${escapeHtml(formatDate(v.expiresAt))} ·
                    Attempts: ${Number(v.attempts)}/${Number(v.maxAttempts)}
                    ${v.verifiedAt ? ` · Verified At: <strong>${escapeHtml(formatDate(v.verifiedAt))}</strong> by +91 ${escapeHtml(v.verifiedByPhone)}` : ''}
                  </p>
                </div>
                <span class="admin-status-badge ${v.isVerified ? 'badge-approved' : v.isExpired ? 'badge-rejected' : 'badge-pending'}">
                  ${v.isVerified ? 'Verified & Confirmed' : v.isExpired ? 'Expired' : 'Awaiting Verification'}
                </span>
              </div>
            </article>
          `).join('')
        : '<div class="admin-empty">No booking verification records yet.</div>';
    }
  }

  function renderReportedIssues() {
    const issues = state.dashboard.bookingIssues || [];
    const reports = state.dashboard.listingReports || [];

    if (dom.adminBookingIssuesList) {
      dom.adminBookingIssuesList.innerHTML = issues.length
        ? issues.map((iss) => `
            <article class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <h3><span class="prop-id-pill">${escapeHtml(iss.bookingCode)}</span> ${escapeHtml(iss.reason)}</h3>
                  <p class="admin-item-meta">
                    Property: <strong>${escapeHtml(iss.propertyTitle)}</strong> ·
                    Reporter: <strong>${escapeHtml(iss.guestName)}</strong> (+91 ${escapeHtml(iss.reporterPhone)}) ·
                    Owner: +91 ${escapeHtml(iss.ownerPhone || '—')}
                  </p>
                  <p class="admin-item-submeta">${escapeHtml(iss.details || 'No details')} · Reported: ${escapeHtml(formatDate(iss.createdAt))}</p>
                  ${iss.adminNote ? `<p class="admin-item-submeta"><strong>Admin Note:</strong> ${escapeHtml(iss.adminNote)}</p>` : ''}
                </div>
                <span class="admin-status-badge ${iss.issueStatus === 'resolved' ? 'badge-approved' : iss.issueStatus === 'investigating' ? 'badge-pending' : 'badge-rejected'}">
                  ${escapeHtml(iss.issueStatus.toUpperCase())}
                </span>
              </div>
              <div class="admin-item-actions" style="margin-top:8px;">
                ${iss.issueStatus !== 'investigating' ? `<button type="button" class="btn btn-secondary btn-sm" data-issue-action="investigating" data-issue-id="${escapeHtml(iss.id)}">Mark Investigating</button>` : ''}
                ${iss.issueStatus !== 'resolved' ? `<button type="button" class="btn btn-primary btn-sm" data-issue-action="resolved" data-issue-id="${escapeHtml(iss.id)}">Resolve Issue</button>` : ''}
              </div>
            </article>
          `).join('')
        : '<div class="admin-empty">No booking issues reported yet.</div>';
    }

    if (dom.adminListingReportsList) {
      dom.adminListingReportsList.innerHTML = reports.length
        ? reports.map((r) => `
            <article class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <h3>${escapeHtml(r.propertyTitle)} <span class="prop-id-pill">${escapeHtml(r.propertyCode)}</span></h3>
                  <p class="admin-item-meta">Reason: <strong>${escapeHtml(r.reason)}</strong> · Reporter: ${r.reporterPhone ? `+91 ${escapeHtml(r.reporterPhone)}` : 'Guest'}</p>
                  <p class="admin-item-submeta">${escapeHtml(r.details || 'No extra details')} · ${escapeHtml(formatDate(r.createdAt))}</p>
                </div>
              </div>
            </article>
          `).join('')
        : '<div class="admin-empty">No property listing reports yet.</div>';
    }
  }

  function renderPaymentsAndCoupons() {
    const cfg = state.dashboard.settings || {};
    const s = state.dashboard.stats || {};
    if (dom.adminFeeEnabled) dom.adminFeeEnabled.checked = cfg.listingFeeEnabled !== false;
    if (dom.adminOnetimePrice) dom.adminOnetimePrice.value = String(cfg.oneTimePriceInr ?? 99);
    if (dom.adminMonthlyPrice) dom.adminMonthlyPrice.value = String(cfg.monthlyPriceInr ?? 69);
    if (dom.adminUpiId) dom.adminUpiId.value = cfg.upiId || '';
    if (dom.adminUpiName) dom.adminUpiName.value = cfg.upiPayeeName || 'HimNivas';
    if (dom.adminRazorpayKey) dom.adminRazorpayKey.value = cfg.razorpayKeyId || '';

    if (dom.kpiPayPaid) dom.kpiPayPaid.textContent = String(s.paidPaymentsCount ?? 0);
    if (dom.kpiPayPending) dom.kpiPayPending.textContent = String(s.pendingPaymentsCount ?? 0);
    if (dom.kpiPayFailed) dom.kpiPayFailed.textContent = String(s.failedPaymentsCount ?? 0);
    if (dom.kpiSubActive) dom.kpiSubActive.textContent = String(s.activeSubscriptionsCount ?? 0);
    if (dom.kpiSubExpired) dom.kpiSubExpired.textContent = String(s.expiredSubscriptionsCount ?? 0);

    const coupons = state.dashboard.coupons || [];
    if (dom.adminCouponsList) {
      dom.adminCouponsList.innerHTML = coupons.length
        ? coupons.map((c) => `
            <div class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <h3>${escapeHtml(c.code)}</h3>
                  <p class="admin-item-meta">${escapeHtml(c.description)}</p>
                  <p class="admin-item-submeta">${Number(c.freeMonths)} months free · Used: <strong>${Number(c.usedCount)} / ${Number(c.maxUses)}</strong></p>
                </div>
                <span class="admin-status-badge ${c.isActive ? 'badge-approved' : 'badge-hidden'}">${c.isActive ? 'Active' : 'Paused'}</span>
              </div>
            </div>
          `).join('')
        : '<div class="admin-empty">No coupons configured.</div>';
    }

    const redemptions = state.dashboard.couponRedemptions || [];
    if (dom.adminCouponRedemptionsList) {
      dom.adminCouponRedemptionsList.innerHTML = redemptions.length
        ? redemptions.map((r) => `
            <div class="admin-item-card admin-compact-card">
              <div class="admin-item-top">
                <div>
                  <p class="admin-item-meta">
                    <strong>${escapeHtml(r.couponCode)}</strong> · +91 ${escapeHtml(r.ownerPhone)} ·
                    ${escapeHtml(r.listingTitle)} (${escapeHtml(r.propertyCode || r.listingId)})
                  </p>
                  <p class="admin-item-submeta">Redeemed: ${escapeHtml(formatDate(r.redeemedAt))}</p>
                </div>
              </div>
            </div>
          `).join('')
        : '<div class="admin-empty">No coupon redemptions yet.</div>';
    }

    const payments = state.dashboard.payments || [];
    const payCounts = {
      all: payments.length,
      pending_verification: payments.filter((p) => p.paymentStatus === 'pending_verification').length,
      paid: payments.filter((p) => p.paymentStatus === 'paid').length,
      free_coupon: payments.filter((p) => p.paymentStatus === 'free_coupon').length,
      failed: payments.filter((p) => p.paymentStatus === 'failed' || p.paymentStatus === 'rejected').length,
      created: payments.filter((p) => p.paymentStatus === 'created').length
    };
    const payFilterLabels = {
      all: 'All',
      pending_verification: 'Pending Review',
      paid: 'Paid',
      free_coupon: 'Free Coupon',
      failed: 'Failed / Rejected',
      created: 'Checkout Started'
    };
    if (dom.paymentFilterButtons) {
      dom.paymentFilterButtons.forEach((btn) => {
        const key = btn.dataset.payFilter;
        btn.textContent = `${payFilterLabels[key] || key} (${payCounts[key] ?? 0})`;
        btn.classList.toggle('active', state.paymentFilter === key);
      });
    }
    if (dom.paymentSearch && dom.paymentSearch.value !== state.paymentQuery) {
      dom.paymentSearch.value = state.paymentQuery;
    }

    const q = state.paymentQuery.trim().toLowerCase();
    const filteredPayments = payments.filter((p) => {
      if (state.paymentFilter === 'failed') {
        if (p.paymentStatus !== 'failed' && p.paymentStatus !== 'rejected') return false;
      } else if (state.paymentFilter !== 'all' && p.paymentStatus !== state.paymentFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.id} ${p.listingTitle} ${p.propertyCode || ''} ${p.ownerPhone} ${p.paymentRef || ''} ${p.razorpayOrderId || ''} ${p.couponCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (dom.adminPaymentsList) {
      dom.adminPaymentsList.innerHTML = filteredPayments.length
        ? filteredPayments.map((p) => {
            const stClass = p.paymentStatus === 'paid' || p.paymentStatus === 'free_coupon'
              ? 'badge-approved'
              : p.paymentStatus === 'rejected' || p.paymentStatus === 'failed'
                ? 'badge-rejected'
                : p.paymentStatus === 'created'
                  ? 'badge-draft'
                  : 'badge-pending';
            const stText = p.paymentStatus === 'pending_verification'
              ? 'Pending Verification'
              : p.paymentStatus === 'free_coupon'
                ? `Free Coupon (${p.couponCode || 'HIMFREE25'})`
                : p.paymentStatus === 'paid'
                  ? 'Paid & Verified'
                  : p.paymentStatus === 'failed'
                    ? 'Failed'
                    : p.paymentStatus === 'created'
                      ? 'Checkout Started'
                      : 'Rejected';
            const reviewBtns = p.paymentStatus === 'pending_verification'
              ? `<div class="admin-item-actions">
                   <button type="button" class="btn btn-primary btn-sm" data-pay-action="verify" data-pay-id="${escapeHtml(p.id)}">Verify Payment &amp; Approve Listing</button>
                   <button type="button" class="btn btn-danger-outline btn-sm" data-pay-action="reject" data-pay-id="${escapeHtml(p.id)}">Reject</button>
                 </div>`
              : '';
            const planLabels = {
              initial_99: 'Initial Publish (₹99 · 1st Mo)',
              renewal_69: 'Monthly Renewal (₹69/mo)',
              coupon_free_2m: 'Launch Coupon (2 Mo Free)',
              free: 'Free / Founder'
            };
            const planLabel = planLabels[p.planType] || p.planType;
            return `
              <article class="admin-item-card admin-compact-card">
                <div class="admin-item-top">
                  <div>
                    <h3>${escapeHtml(p.listingTitle)} ${p.propertyCode ? `<span class="prop-id-pill">${escapeHtml(p.propertyCode)}</span>` : ''} ${p.area ? `(${escapeHtml(p.area)})` : ''}</h3>
                    <p class="admin-item-meta">
                      Plan: <strong>${escapeHtml(planLabel)}</strong> · Amount: <strong>${formatRupees(p.amountInr)}</strong> ·
                      Method: <strong>${escapeHtml((p.paymentMethod || 'upi').toUpperCase())}</strong> ·
                      Ref / UTR: <code>${escapeHtml(p.paymentRef || '—')}</code>
                      ${p.razorpayOrderId ? ` · Order: <code>${escapeHtml(p.razorpayOrderId)}</code>` : ''}
                    </p>
                    <p class="admin-item-submeta">
                      Owner: +91 ${escapeHtml(p.ownerPhone)} · Created: ${escapeHtml(formatDate(p.createdAt))}
                      ${p.validUntil ? ` · Valid Until: ${escapeHtml(formatDate(p.validUntil))}` : ''}
                      ${p.verifiedAt ? ` · Verified: ${escapeHtml(formatDate(p.verifiedAt))}${p.verifiedBy ? ` (${escapeHtml(p.verifiedBy)})` : ''}` : ''}
                    </p>
                    ${p.failureReason ? `<p class="admin-item-submeta" style="color:#991B1B;font-weight:600;">Reason: ${escapeHtml(p.failureReason)}</p>` : ''}
                  </div>
                  <span class="admin-status-badge ${stClass}">${stText}</span>
                </div>
                ${reviewBtns}
              </article>
            `;
          }).join('')
        : '<div class="admin-empty">No matching payments or coupon redemptions found.</div>';
    }
  }

  function renderUsers() {
    const q = state.userQuery.trim().toLowerCase();
    const filtered = state.dashboard.users.filter((u) => {
      const isOwner = Number(u.listingsCount || 0) > 0;
      if (state.userFilter === 'owners' && !isOwner) return false;
      if (state.userFilter === 'students' && (isOwner || u.isAdmin)) return false;
      if (state.userFilter === 'admin' && !u.isAdmin) return false;
      if (q) {
        const hay = `${u.fullName} ${u.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    dom.userFilterButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.userFilter === state.userFilter);
    });

    if (!filtered.length) {
      dom.usersList.innerHTML = `<div class="admin-empty">No users match this filter.</div>`;
      return;
    }

    dom.usersList.innerHTML = filtered.map((u) => {
      const isOwner = Number(u.listingsCount || 0) > 0;
      const roleBadge = u.isAdmin
        ? '<span class="admin-status-badge badge-featured">Founder Admin</span>'
        : isOwner
          ? `<span class="admin-status-badge badge-approved">PG Owner (${Number(u.listingsCount)} listing${Number(u.listingsCount) === 1 ? '' : 's'})</span>`
          : '<span class="admin-status-badge badge-verified">Renter / Guest</span>';

      return `
        <article class="admin-item-card admin-compact-card">
          <div class="admin-item-top">
            <div>
              <h3>${escapeHtml(u.fullName || 'User')}</h3>
              <p class="admin-item-meta">
                Mobile: <a href="tel:+91${escapeHtml(u.phone)}">+91 ${escapeHtml(u.phone)}</a> ·
                <a href="https://wa.me/91${escapeHtml(u.phone)}" target="_blank" rel="noopener">WhatsApp</a> ·
                ${u.phoneVerified ? 'OTP Verified' : 'Unverified'}
              </p>
              <p class="admin-item-submeta">
                Joined: ${escapeHtml(formatDate(u.createdAt))} · Last Login: ${escapeHtml(formatDate(u.lastLoginAt))}
                ${Number(u.paymentsCount || 0) > 0 ? ` · Paid: <strong>${formatRupees(u.totalPaidInr || 0)}</strong> (${Number(u.paymentsCount)} txn${Number(u.paymentsCount) === 1 ? '' : 's'})` : ''}
              </p>
            </div>
            <div class="admin-badge-row" style="align-items:center;">
              ${roleBadge}
              ${Number(u.paymentsCount || 0) > 0 ? `<button type="button" class="btn btn-secondary btn-sm" data-user-payments="${escapeHtml(u.phone)}">View Payments</button>` : ''}
              ${!u.isAdmin ? `<button type="button" class="btn btn-danger-outline btn-sm" data-user-delete="${escapeHtml(u.phone)}">Remove User</button>` : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderPois() {
    const pois = state.dashboard.communityPois;
    if (!pois.length) {
      dom.poisList.innerHTML = `<div class="admin-empty">No user-submitted coachings, libraries, or institutes yet.</div>`;
      return;
    }

    dom.poisList.innerHTML = pois.map((p) => `
      <article class="admin-item-card admin-compact-card">
        <div class="admin-item-top">
          <div>
            <h3>${escapeHtml(p.name)}</h3>
            <p class="admin-item-meta">
              Category: <strong>${escapeHtml(p.cat)}</strong> · Place: <strong>${escapeHtml(p.place)}</strong> ·
              Coords: ${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}
            </p>
            <p class="admin-item-submeta">
              Submitted by: +91 ${escapeHtml(p.submittedByPhone)} · ${escapeHtml(formatDate(p.createdAt))}
            </p>
          </div>
          <div>
            <button type="button" class="btn btn-danger-outline btn-sm" data-poi-delete="${escapeHtml(p.id)}">Delete Pin</button>
          </div>
        </div>
      </article>
    `).join('');
  }

  function renderLeads() {
    const leads = state.dashboard.recentLeads;
    if (!leads.length) {
      dom.leadsList.innerHTML = `<div class="admin-empty">No Call / WhatsApp lead clicks recorded yet.</div>`;
      return;
    }

    dom.leadsList.innerHTML = leads.map((lead) => `
      <article class="admin-item-card admin-compact-card">
        <div class="admin-item-top">
          <div>
            <h3>${escapeHtml(lead.listingTitle)}</h3>
            <p class="admin-item-meta">
              ${lead.area ? `<strong>${escapeHtml(lead.area)}</strong> · ` : ''}
              Owner: +91 ${escapeHtml(lead.ownerPhone || '—')} ·
              Time: ${escapeHtml(formatDate(lead.createdAt))}
            </p>
          </div>
          <span class="admin-status-badge ${lead.channel === 'whatsapp' ? 'badge-approved' : 'badge-verified'}">
            ${lead.channel === 'whatsapp' ? 'WhatsApp' : 'Call'}
          </span>
        </div>
      </article>
    `).join('');
  }

  function switchAdminTab(tab) {
    state.activeTab = tab;
    dom.tabButtons.forEach((b) => b.classList.toggle('active', b.dataset.adminTab === tab));
    Object.entries(dom.tabPanels).forEach(([key, panel]) => {
      if (!panel) return;
      panel.classList.toggle('hidden', key !== tab);
      panel.classList.toggle('active', key === tab);
    });
  }

  function openInspectModal(item) {
    if (!dom.inspectModal || !dom.inspectBody) return;
    state.inspectingListingId = item.id;
    dom.inspectTitle.textContent = item.title;
    dom.inspectSubtitle.textContent = `${item.propertyCode || item.id} · ${formatCategoryLabel(item.propertyCategory)} · Status: ${item.status}`;
    if (dom.rejectReasonInput) dom.rejectReasonInput.value = item.rejectionReason || '';

    const catDetailsHtml = Object.entries(item.categoryDetails || {}).map(([k, v]) => {
      const lbl = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      const val = Array.isArray(v) ? v.join(', ') || 'None' : String(v ?? '—');
      return `<div class="review-kv-item"><span>${escapeHtml(lbl)}</span><strong>${escapeHtml(val)}</strong></div>`;
    }).join('');

    const includedAmenities = Object.entries(item.amenities || {})
      .filter(([, val]) => Boolean(val))
      .map(([k]) => k)
      .join(', ');

    const photoMeta = Array.isArray(item.photoMeta) && item.photoMeta.length
      ? item.photoMeta
      : (Array.isArray(item.photos) ? item.photos.map((u) => ({ url: u, category: 'Property' })) : []);

    const latestPay = (state.dashboard.payments || []).find((p) => p.listingId === item.id) || null;
    const payStatusLabel = item.paymentStatus === 'paid'
      ? 'Paid & Verified'
      : item.paymentStatus === 'free_coupon'
        ? `Free Coupon (${item.couponUsed || 'HIMFREE25'})`
        : item.paymentStatus === 'pending_verification'
          ? 'Pending UPI Verification'
          : item.paymentStatus || '—';

    dom.inspectBody.innerHTML = `
      <div class="review-section-card">
        <div class="review-section-head"><h4>Payment &amp; Subscription</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Payment Status</span><strong>${escapeHtml(payStatusLabel)}</strong></div>
          <div class="review-kv-item"><span>Plan</span><strong>${escapeHtml(item.listingPlan || '—')}</strong></div>
          ${latestPay ? `
            <div class="review-kv-item"><span>Method &amp; Amount</span><strong>${escapeHtml((latestPay.paymentMethod || '').toUpperCase())} · ${formatRupees(latestPay.amountInr)}</strong></div>
            <div class="review-kv-item"><span>Payment Ref / UTR</span><strong>${escapeHtml(latestPay.paymentRef || '—')}</strong></div>
          ` : ''}
          ${item.planExpiresAt ? `<div class="review-kv-item"><span>Plan Valid Until</span><strong>${escapeHtml(formatDate(item.planExpiresAt))}</strong></div>` : ''}
        </div>
      </div>

      <div class="review-section-card">
        <div class="review-section-head"><h4>Property &amp; Category Details</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Category</span><strong>${escapeHtml(formatCategoryLabel(item.propertyCategory))}</strong></div>
          <div class="review-kv-item"><span>Price</span><strong>${formatRupees(item.rent)} ${item.priceUnit === 'night' ? '/night' : '/mo'}</strong></div>
          <div class="review-kv-item"><span>Deposit</span><strong>${formatRupees(item.deposit)}</strong></div>
          <div class="review-kv-item"><span>Units / Beds</span><strong>${Number(item.vacantBeds)} / ${Number(item.totalUnits || item.vacantBeds)} (${escapeHtml(item.availabilityStatus || 'available')})</strong></div>
          <div class="review-kv-item"><span>Available From</span><strong>${escapeHtml(item.availableFrom || 'Immediate')}</strong></div>
          <div class="review-kv-item"><span>Min Stay</span><strong>${escapeHtml(item.minStay || '1 Month')}</strong></div>
          ${catDetailsHtml}
        </div>
        ${item.description ? `<p style="margin-top:8px;font-size:0.84rem;"><strong>Description:</strong> ${escapeHtml(item.description)}</p>` : ''}
        <p style="margin-top:6px;font-size:0.82rem;"><strong>Amenities:</strong> ${escapeHtml(includedAmenities || 'None')}</p>
      </div>

      <div class="review-section-card">
        <div class="review-section-head"><h4>Location &amp; Private Address (Verification Only)</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>State &amp; Country</span><strong>${escapeHtml(item.state || 'Himachal Pradesh')}, ${escapeHtml(item.country || 'India')}</strong></div>
          <div class="review-kv-item"><span>District / City / Locality</span><strong>${escapeHtml([item.locality, item.city, item.district].filter(Boolean).join(', ') || item.area)}</strong></div>
          <div class="review-kv-item"><span>Landmark</span><strong>${escapeHtml(item.nearbyLandmark || '—')}</strong></div>
          <div class="review-kv-item"><span>Nearby College</span><strong>${escapeHtml(item.nearbyCollege || '—')}</strong></div>
          <div class="review-kv-item"><span>Private Full Address</span><strong>${escapeHtml(item.fullAddress || 'Not provided')}</strong></div>
        </div>
      </div>

      <div class="review-section-card">
        <div class="review-section-head"><h4>Owner Information</h4></div>
        <div class="review-kv-grid">
          <div class="review-kv-item"><span>Name &amp; Type</span><strong>${escapeHtml(item.ownerName)} (${escapeHtml(item.ownerType || 'Individual')})</strong></div>
          <div class="review-kv-item"><span>Mobile</span><strong>+91 ${escapeHtml(item.ownerPhone)}</strong></div>
          <div class="review-kv-item"><span>WhatsApp</span><strong>+91 ${escapeHtml(item.whatsappNumber || item.ownerPhone)}</strong></div>
          <div class="review-kv-item"><span>Email</span><strong>${escapeHtml(item.ownerEmail || '—')}</strong></div>
        </div>
      </div>

      <div class="review-section-card">
        <div class="review-section-head"><h4>Uploaded Photos (${photoMeta.length})</h4></div>
        ${photoMeta.length ? `<div class="admin-inspect-gallery">${photoMeta.map((p, idx) => `
          <a href="${escapeHtml(sanitizeMediaUrl(p.url || p))}" target="_blank" rel="noopener" class="admin-inspect-photo">
            <img src="${escapeHtml(sanitizeMediaUrl(p.url || p))}" alt="Photo ${idx + 1}" />
            <span>${escapeHtml(p.category || `Photo ${idx + 1}`)}</span>
          </a>
        `).join('')}</div>` : '<p class="muted" style="font-size:0.83rem;">No photos uploaded.</p>'}
      </div>
    `;
    dom.inspectModal.classList.remove('hidden');
  }

  async function handleListingAction(action, id, rejectionReason = null) {
    const item = state.dashboard.listings.find((l) => l.id === id);
    if (!item || !state.authUser) return;

    if (action === 'inspect') {
      openInspectModal(item);
      return;
    }

    if (action === 'edit') {
      state.editingListingId = id;
      dom.editSubtitle.textContent = `${item.title} (${item.area})`;
      dom.editRent.value = String(item.rent || 5000);
      dom.editBeds.value = String(item.vacantBeds ?? 1);
      dom.editError.classList.add('hidden');
      dom.editModal.classList.remove('hidden');
      return;
    }

    if (action === 'delete') {
      if (!window.confirm(`Permanently delete "${item.title}"? This cannot be undone.`)) return;
      try {
        const res = await callRpc('admin_delete_listing', {
          p_phone: state.authUser.phone,
          p_session_token: state.authUser.sessionToken,
          p_listing_id: id
        });
        if (!res.ok) throw new Error(res.error || 'Delete failed');
        showToast(`Deleted "${item.title}"`, 'success');
        await loadDashboard();
      } catch (err) {
        showToast(err.message || 'Could not delete listing', 'error');
      }
      return;
    }

    const patch = {
      p_phone: state.authUser.phone,
      p_session_token: state.authUser.sessionToken,
      p_listing_id: id,
      p_status: null,
      p_is_featured: null,
      p_is_verified: null,
      p_rent: null,
      p_vacant_beds: null,
      p_rejection_reason: rejectionReason
    };

    if (action === 'approve') patch.p_status = 'approved';
    if (action === 'reject') patch.p_status = 'rejected';
    if (action === 'inactive' || action === 'hide') patch.p_status = 'inactive';
    if (action === 'toggle-feature') patch.p_is_featured = !item.isFeatured;
    if (action === 'toggle-verify') patch.p_is_verified = !item.isVerified;

    try {
      const res = await callRpc('admin_update_listing', patch);
      if (!res.ok) throw new Error(res.error || 'Update failed');
      showToast(`Updated "${item.title}"`, 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'Could not update listing', 'error');
    }
  }

  function cacheDom() {
    dom.loginScreen = document.getElementById('admin-login-screen');
    dom.adminShell = document.getElementById('admin-shell');
    dom.loginForm = document.getElementById('admin-login-form');
    dom.loginName = document.getElementById('admin-login-name');
    dom.loginPhone = document.getElementById('admin-login-phone');
    dom.otpStep = document.getElementById('admin-otp-step');
    dom.otpBanner = document.getElementById('admin-otp-banner');
    dom.loginOtp = document.getElementById('admin-login-otp');
    dom.loginError = document.getElementById('admin-login-error');
    dom.btnSendOtp = document.getElementById('admin-btn-send-otp');
    dom.btnVerifyOtp = document.getElementById('admin-btn-verify-otp');
    dom.btnChangePhone = document.getElementById('admin-btn-change-phone');
    dom.btnResendOtp = document.getElementById('admin-btn-resend-otp');

    dom.headerUser = document.getElementById('admin-header-user');
    dom.btnRefresh = document.getElementById('btn-admin-refresh');
    dom.btnLogout = document.getElementById('btn-admin-logout');

    dom.toggleAutoApprove = document.getElementById('toggle-auto-approve');
    dom.toggleAutoApproveText = document.getElementById('toggle-auto-approve-text');
    dom.autoApproveDesc = document.getElementById('auto-approve-desc');
    dom.btnApproveAllPending = document.getElementById('btn-approve-all-pending');

    dom.kpiOwners = document.getElementById('kpi-owners');
    dom.kpiOwnersSub = document.getElementById('kpi-owners-sub');
    dom.kpiStudents = document.getElementById('kpi-students');
    dom.kpiStudentsSub = document.getElementById('kpi-students-sub');
    dom.kpiListingsLive = document.getElementById('kpi-listings-live');
    dom.kpiListingsSub = document.getElementById('kpi-listings-sub');
    dom.kpiModeration = document.getElementById('kpi-moderation');
    dom.kpiModerationSub = document.getElementById('kpi-moderation-sub');
    dom.kpiLeads = document.getElementById('kpi-leads');
    dom.kpiLeadsSub = document.getElementById('kpi-leads-sub');
    dom.kpiPois = document.getElementById('kpi-pois');
    dom.kpiRevenue = document.getElementById('kpi-revenue');
    dom.kpiRevenueSub = document.getElementById('kpi-revenue-sub');
    dom.kpiBookings = document.getElementById('kpi-bookings');
    dom.kpiBookingsSub = document.getElementById('kpi-bookings-sub');

    dom.tabButtons = Array.from(document.querySelectorAll('.admin-tab-btn'));
    dom.tabPanels = {
      listings: document.getElementById('admin-tab-listings'),
      bookings: document.getElementById('admin-tab-bookings'),
      issues: document.getElementById('admin-tab-issues'),
      payments: document.getElementById('admin-tab-payments'),
      users: document.getElementById('admin-tab-users'),
      pois: document.getElementById('admin-tab-pois'),
      leads: document.getElementById('admin-tab-leads')
    };

    dom.bookingFilterButtons = Array.from(document.querySelectorAll('[data-admin-booking-filter]'));
    dom.bookingSearch = document.getElementById('admin-booking-search');
    dom.adminBookingsList = document.getElementById('admin-bookings-list');
    dom.adminVerificationsList = document.getElementById('admin-verifications-list');
    dom.adminBookingIssuesList = document.getElementById('admin-booking-issues-list');
    dom.adminListingReportsList = document.getElementById('admin-listing-reports-list');

    dom.adminPricingForm = document.getElementById('admin-pricing-form');
    dom.adminFeeEnabled = document.getElementById('admin-fee-enabled');
    dom.adminOnetimePrice = document.getElementById('admin-onetime-price');
    dom.adminMonthlyPrice = document.getElementById('admin-monthly-price');
    dom.adminUpiId = document.getElementById('admin-upi-id');
    dom.adminUpiName = document.getElementById('admin-upi-name');
    dom.adminRazorpayKey = document.getElementById('admin-razorpay-key');
    dom.btnSavePricing = document.getElementById('btn-save-pricing');

    dom.adminCouponForm = document.getElementById('admin-coupon-form');
    dom.adminCouponCode = document.getElementById('admin-coupon-code');
    dom.adminCouponMonths = document.getElementById('admin-coupon-months');
    dom.adminCouponMax = document.getElementById('admin-coupon-max');
    dom.adminCouponActive = document.getElementById('admin-coupon-active');
    dom.adminCouponDesc = document.getElementById('admin-coupon-desc');
    dom.btnSaveCoupon = document.getElementById('btn-save-coupon');
    dom.adminCouponsList = document.getElementById('admin-coupons-list');
    dom.adminCouponRedemptionsList = document.getElementById('admin-coupon-redemptions-list');
    dom.adminPaymentsList = document.getElementById('admin-payments-list');
    dom.paymentFilterButtons = Array.from(document.querySelectorAll('[data-pay-filter]'));
    dom.paymentSearch = document.getElementById('admin-payment-search');
    dom.kpiPayPaid = document.getElementById('kpi-pay-paid');
    dom.kpiPayPending = document.getElementById('kpi-pay-pending');
    dom.kpiPayFailed = document.getElementById('kpi-pay-failed');
    dom.kpiSubActive = document.getElementById('kpi-sub-active');
    dom.kpiSubExpired = document.getElementById('kpi-sub-expired');

    dom.listingFilterButtons = Array.from(document.querySelectorAll('[data-status-filter]'));
    dom.listingSearch = document.getElementById('admin-listing-search');
    dom.listingsList = document.getElementById('admin-listings-list');

    dom.userFilterButtons = Array.from(document.querySelectorAll('[data-user-filter]'));
    dom.userSearch = document.getElementById('admin-user-search');
    dom.usersList = document.getElementById('admin-users-list');

    dom.poisList = document.getElementById('admin-pois-list');
    dom.adminPoiForm = document.getElementById('admin-poi-form');
    dom.adminPoiName = document.getElementById('admin-poi-name');
    dom.adminPoiCat = document.getElementById('admin-poi-cat');
    dom.adminPoiState = document.getElementById('admin-poi-state');
    dom.adminPoiPlace = document.getElementById('admin-poi-place');
    dom.adminPoiLat = document.getElementById('admin-poi-lat');
    dom.adminPoiLng = document.getElementById('admin-poi-lng');
    dom.btnAdminPoiGeocode = document.getElementById('btn-admin-poi-geocode');
    dom.btnAdminAddPoi = document.getElementById('btn-admin-add-poi');
    dom.leadsList = document.getElementById('admin-leads-list');

    dom.editModal = document.getElementById('admin-edit-modal');
    dom.editSubtitle = document.getElementById('admin-edit-subtitle');
    dom.editForm = document.getElementById('admin-edit-form');
    dom.editRent = document.getElementById('admin-edit-rent');
    dom.editBeds = document.getElementById('admin-edit-beds');
    dom.editError = document.getElementById('admin-edit-error');
    dom.btnCloseEdit = document.getElementById('btn-close-admin-edit');
    dom.btnCancelEdit = document.getElementById('btn-cancel-admin-edit');

    dom.inspectModal = document.getElementById('admin-inspect-modal');
    dom.inspectTitle = document.getElementById('admin-inspect-title');
    dom.inspectSubtitle = document.getElementById('admin-inspect-subtitle');
    dom.inspectBody = document.getElementById('admin-inspect-body');
    dom.rejectReasonInput = document.getElementById('admin-reject-reason');
    dom.btnCloseInspect = document.getElementById('btn-close-admin-inspect');
    dom.btnCancelInspect = document.getElementById('btn-cancel-admin-inspect');
    dom.btnInspectApprove = document.getElementById('btn-inspect-approve');
    dom.btnInspectReject = document.getElementById('btn-inspect-reject');
    dom.btnInspectInactive = document.getElementById('btn-inspect-inactive');

    dom.toastContainer = document.getElementById('toast-container');
  }

  function bindEvents() {
    dom.btnSendOtp.addEventListener('click', sendAdminOtp);
    dom.btnResendOtp.addEventListener('click', sendAdminOtp);
    dom.btnChangePhone.addEventListener('click', resetOtpUi);
    dom.loginForm.addEventListener('submit', verifyAdminOtp);

    dom.btnRefresh.addEventListener('click', async () => {
      dom.btnRefresh.disabled = true;
      await loadDashboard();
      dom.btnRefresh.disabled = false;
      showToast('Dashboard refreshed', 'success');
    });

    dom.btnLogout.addEventListener('click', () => {
      clearAuthUser();
      dom.adminShell.classList.add('hidden');
      dom.loginScreen.classList.remove('hidden');
      resetOtpUi();
      showToast('Signed out of Founder Admin', 'info');
    });

    dom.toggleAutoApprove.addEventListener('change', async () => {
      if (!state.authUser) return;
      const nextVal = dom.toggleAutoApprove.checked;
      dom.toggleAutoApprove.disabled = true;
      try {
        const res = await callRpc('admin_set_auto_approve', {
          p_phone: state.authUser.phone,
          p_session_token: state.authUser.sessionToken,
          p_auto_approve: nextVal
        });
        if (!res.ok) throw new Error(res.error || 'Could not update setting');
        state.dashboard.settings.autoApproveListings = Boolean(res.autoApproveListings);
        renderSettingsAndKpis();
        showToast(nextVal ? 'Auto-Approve turned ON' : 'Manual approval mode turned ON', 'success');
      } catch (err) {
        dom.toggleAutoApprove.checked = !nextVal;
        showToast(err.message || 'Setting update failed', 'error');
      } finally {
        dom.toggleAutoApprove.disabled = false;
      }
    });

    dom.btnApproveAllPending.addEventListener('click', async () => {
      if (!state.authUser) return;
      dom.btnApproveAllPending.disabled = true;
      try {
        const res = await callRpc('admin_approve_all_pending', {
          p_phone: state.authUser.phone,
          p_session_token: state.authUser.sessionToken
        });
        if (!res.ok) throw new Error(res.error || 'Bulk approve failed');
        showToast(`Approved ${res.approvedCount || 0} pending listing(s)!`, 'success');
        await loadDashboard();
      } catch (err) {
        showToast(err.message || 'Bulk approve failed', 'error');
      } finally {
        dom.btnApproveAllPending.disabled = false;
      }
    });

    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
    });

    dom.listingFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.listingFilter = btn.dataset.statusFilter;
        renderSettingsAndKpis();
        renderListings();
      });
    });

    dom.listingSearch.addEventListener('input', () => {
      state.listingQuery = dom.listingSearch.value;
      renderListings();
    });

    if (dom.bookingFilterButtons) {
      dom.bookingFilterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          state.bookingFilter = btn.dataset.adminBookingFilter || 'all';
          renderBookingsAndVerifications();
        });
      });
    }
    if (dom.bookingSearch) {
      dom.bookingSearch.addEventListener('input', () => {
        state.bookingQuery = dom.bookingSearch.value;
        renderBookingsAndVerifications();
      });
    }
    if (dom.adminBookingIssuesList) {
      dom.adminBookingIssuesList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-issue-action][data-issue-id]');
        if (!btn || !state.authUser) return;
        const status = btn.dataset.issueAction;
        const issueId = btn.dataset.issueId;
        const note = window.prompt(`Optional admin note for marking issue as "${status}":`, '') ?? '';
        btn.disabled = true;
        try {
          const res = await callRpc('admin_update_booking_issue', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_issue_id: issueId,
            p_status: status,
            p_admin_note: note.trim()
          });
          if (!res.ok) throw new Error(res.error || 'Could not update issue');
          showToast(`Issue updated to ${status}.`, 'success');
          await loadDashboard();
        } catch (err) {
          btn.disabled = false;
          showToast(err.message || 'Could not update issue', 'error');
        }
      });
    }

    if (dom.paymentFilterButtons) {
      dom.paymentFilterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          state.paymentFilter = btn.dataset.payFilter || 'all';
          renderPaymentsAndCoupons();
        });
      });
    }
    if (dom.paymentSearch) {
      dom.paymentSearch.addEventListener('input', () => {
        state.paymentQuery = dom.paymentSearch.value;
        renderPaymentsAndCoupons();
      });
    }

    dom.userFilterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.userFilter = btn.dataset.userFilter;
        renderUsers();
      });
    });

    dom.userSearch.addEventListener('input', () => {
      state.userQuery = dom.userSearch.value;
      renderUsers();
    });

    dom.listingsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action][data-id]');
      if (!btn) return;
      handleListingAction(btn.dataset.action, btn.dataset.id);
    });

    if (dom.usersList) {
      dom.usersList.addEventListener('click', async (e) => {
        const payBtn = e.target.closest('button[data-user-payments]');
        if (payBtn) {
          state.paymentFilter = 'all';
          state.paymentQuery = payBtn.dataset.userPayments || '';
          switchAdminTab('payments');
          renderPaymentsAndCoupons();
          return;
        }
        const btn = e.target.closest('button[data-user-delete]');
        if (!btn || !state.authUser) return;
        const targetPhone = btn.dataset.userDelete;
        if (!window.confirm(`Remove user account +91 ${targetPhone}?`)) return;
        try {
          const res = await callRpc('admin_delete_user', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_target_phone: targetPhone
          });
          if (!res.ok) throw new Error(res.error || 'Could not remove user');
          showToast(`Removed user +91 ${targetPhone}`, 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message || 'Could not remove user', 'error');
        }
      });
    }

    if (dom.btnAdminPoiGeocode) {
      dom.btnAdminPoiGeocode.addEventListener('click', async () => {
        const placeVal = (dom.adminPoiPlace?.value || '').trim();
        const stateVal = (dom.adminPoiState?.value || '').trim();
        const q = [placeVal, stateVal].filter(Boolean).join(', ');
        if (!placeVal) return showToast('Enter city or locality name first.', 'error');
        dom.btnAdminPoiGeocode.disabled = true;
        dom.btnAdminPoiGeocode.textContent = '...';
        try {
          const indiaQuery = /\bindia\b/i.test(q) ? q : `${q}, India`;
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=3&countrycodes=in&q=${encodeURIComponent(indiaQuery)}`);
          const hits = await res.json().catch(() => []);
          const hit = Array.isArray(hits) ? hits.find((h) => Number(h.lat) >= 6.5 && Number(h.lat) <= 37.5 && Number(h.lon) >= 68.0 && Number(h.lon) <= 97.5) : null;
          if (!hit) {
            showToast('Could not find inside India — enter coordinates manually.', 'error');
          } else {
            dom.adminPoiLat.value = Number(hit.lat).toFixed(5);
            dom.adminPoiLng.value = Number(hit.lon).toFixed(5);
            if (dom.adminPoiState && !dom.adminPoiState.value.trim() && hit.address && hit.address.state) {
              dom.adminPoiState.value = hit.address.state;
            }
            showToast(`Coordinates found: ${dom.adminPoiLat.value}, ${dom.adminPoiLng.value}`, 'success');
          }
        } catch {
          showToast('Geocode lookup failed — enter coordinates manually.', 'error');
        } finally {
          dom.btnAdminPoiGeocode.disabled = false;
          dom.btnAdminPoiGeocode.textContent = 'Find Coords';
        }
      });
    }

    if (dom.adminPoiForm) {
      dom.adminPoiForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!state.authUser) return;
        const name = dom.adminPoiName.value.trim();
        const cat = dom.adminPoiCat.value;
        const place = dom.adminPoiPlace.value.trim();
        const poiState = (dom.adminPoiState?.value || '').trim() || 'Himachal Pradesh';
        const lat = Number(dom.adminPoiLat.value);
        const lng = Number(dom.adminPoiLng.value);
        if (name.length < 3 || place.length < 2) return showToast('Enter valid name and city/locality.', 'error');
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 6.5 || lat > 37.5 || lng < 68.0 || lng > 97.5) {
          return showToast('Enter valid India coordinates or click Find Coords.', 'error');
        }

        dom.btnAdminAddPoi.disabled = true;
        try {
          const res = await callRpc('admin_add_poi', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_name: name,
            p_cat: cat,
            p_place: place,
            p_lat: lat,
            p_lng: lng,
            p_state: poiState,
            p_country: 'India'
          });
          if (!res.ok) throw new Error(res.error || 'Could not add pin');
          dom.adminPoiForm.reset();
          showToast(`Added "${name}" to live India map!`, 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message || 'Could not add map pin', 'error');
        } finally {
          dom.btnAdminAddPoi.disabled = false;
        }
      });
    }

    dom.poisList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-poi-delete]');
      if (!btn || !state.authUser) return;
      const poiId = btn.dataset.poiDelete;
      if (!window.confirm('Delete this community map pin?')) return;
      try {
        const res = await callRpc('admin_delete_poi', {
          p_phone: state.authUser.phone,
          p_session_token: state.authUser.sessionToken,
          p_poi_id: poiId
        });
        if (!res.ok) throw new Error(res.error || 'Delete failed');
        showToast('Community map pin deleted', 'success');
        await loadDashboard();
      } catch (err) {
        showToast(err.message || 'Could not delete pin', 'error');
      }
    });

    if (dom.adminPricingForm) {
      dom.adminPricingForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!state.authUser) return;
        dom.btnSavePricing.disabled = true;
        try {
          const res = await callRpc('admin_update_pricing_settings', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_listing_fee_enabled: dom.adminFeeEnabled.checked,
            p_one_time_price_inr: parseInt(dom.adminOnetimePrice.value, 10) || 99,
            p_monthly_price_inr: parseInt(dom.adminMonthlyPrice.value, 10) || 69,
            p_upi_id: dom.adminUpiId.value.trim(),
            p_upi_payee_name: dom.adminUpiName.value.trim() || 'HimNivas',
            p_razorpay_key_id: dom.adminRazorpayKey.value.trim()
          });
          if (!res.ok) throw new Error(res.error || 'Failed to save pricing');
          showToast('Payment & UPI settings saved!', 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message || 'Could not save pricing settings', 'error');
        } finally {
          dom.btnSavePricing.disabled = false;
        }
      });
    }

    if (dom.adminCouponForm) {
      dom.adminCouponForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!state.authUser) return;
        dom.btnSaveCoupon.disabled = true;
        try {
          const res = await callRpc('admin_upsert_coupon', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_code: dom.adminCouponCode.value.trim().toUpperCase(),
            p_description: dom.adminCouponDesc.value.trim(),
            p_free_months: parseInt(dom.adminCouponMonths.value, 10) || 2,
            p_max_uses: parseInt(dom.adminCouponMax.value, 10) || 25,
            p_is_active: dom.adminCouponActive.checked
          });
          if (!res.ok) throw new Error(res.error || 'Failed to save coupon');
          showToast(`Coupon ${res.code} saved!`, 'success');
          await loadDashboard();
        } catch (err) {
          showToast(err.message || 'Could not save coupon', 'error');
        } finally {
          dom.btnSaveCoupon.disabled = false;
        }
      });
    }

    if (dom.adminPaymentsList) {
      dom.adminPaymentsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-pay-action][data-pay-id]');
        if (!btn || !state.authUser) return;
        const action = btn.dataset.payAction;
        const payId = btn.dataset.payId;
        if (action === 'reject' && !window.confirm('Reject this payment and hide its listing?')) return;
        btn.disabled = true;
        try {
          const res = await callRpc('admin_review_payment', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_payment_id: payId,
            p_action: action
          });
          if (!res.ok) throw new Error(res.error || 'Payment review failed');
          showToast(action === 'verify' ? 'Payment verified & listing approved!' : 'Payment rejected & listing hidden.', 'success');
          await loadDashboard();
        } catch (err) {
          btn.disabled = false;
          showToast(err.message || 'Could not review payment', 'error');
        }
      });
    }

    const closeInspectModal = () => {
      state.inspectingListingId = null;
      if (dom.inspectModal) dom.inspectModal.classList.add('hidden');
    };
    if (dom.btnCloseInspect) dom.btnCloseInspect.addEventListener('click', closeInspectModal);
    if (dom.btnCancelInspect) dom.btnCancelInspect.addEventListener('click', closeInspectModal);
    if (dom.btnInspectApprove) {
      dom.btnInspectApprove.addEventListener('click', async () => {
        if (!state.inspectingListingId) return;
        const id = state.inspectingListingId;
        closeInspectModal();
        await handleListingAction('approve', id);
      });
    }
    if (dom.btnInspectReject) {
      dom.btnInspectReject.addEventListener('click', async () => {
        if (!state.inspectingListingId) return;
        const id = state.inspectingListingId;
        const reason = (dom.rejectReasonInput?.value || '').trim();
        closeInspectModal();
        await handleListingAction('reject', id, reason || 'Rejected by admin review.');
      });
    }
    if (dom.btnInspectInactive) {
      dom.btnInspectInactive.addEventListener('click', async () => {
        if (!state.inspectingListingId) return;
        const id = state.inspectingListingId;
        closeInspectModal();
        await handleListingAction('inactive', id);
      });
    }

    const closeEditModal = () => {
      state.editingListingId = null;
      dom.editModal.classList.add('hidden');
    };
    dom.btnCloseEdit.addEventListener('click', closeEditModal);
    dom.btnCancelEdit.addEventListener('click', closeEditModal);

    dom.editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.authUser || !state.editingListingId) return;
      const rent = Number(dom.editRent.value);
      const beds = Number(dom.editBeds.value);
      if (!Number.isFinite(rent) || rent < 300 || rent > 200000) {
        dom.editError.textContent = 'Rent must be between ₹300 and ₹2,00,000.';
        dom.editError.classList.remove('hidden');
        return;
      }
      if (!Number.isFinite(beds) || beds < 0 || beds > 500) {
        dom.editError.textContent = 'Available units/beds must be between 0 and 500.';
        dom.editError.classList.remove('hidden');
        return;
      }

      try {
        const res = await callRpc('admin_update_listing', {
          p_phone: state.authUser.phone,
          p_session_token: state.authUser.sessionToken,
          p_listing_id: state.editingListingId,
          p_rent: Math.round(rent),
          p_vacant_beds: Math.round(beds)
        });
        if (!res.ok) throw new Error(res.error || 'Update failed');
        closeEditModal();
        showToast('Listing rent & vacant beds updated!', 'success');
        await loadDashboard();
      } catch (err) {
        dom.editError.textContent = err.message || 'Could not update listing.';
        dom.editError.classList.remove('hidden');
      }
    });
  }

  async function init() {
    cacheDom();
    bindEvents();
    state.authUser = getSavedAuthUser();
    if (state.authUser) {
      const ok = await loadDashboard({ silentAuthError: true });
      if (!ok) {
        dom.loginPhone.value = state.authUser.phone;
        dom.loginName.value = state.authUser.name || 'Rakshit';
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
