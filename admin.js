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
    userFilter: 'all',
    userQuery: '',
    editingListingId: null,
    dashboard: {
      settings: { autoApproveListings: true, listingFeeEnabled: true, oneTimePriceInr: 99, monthlyPriceInr: 69, upiId: '', upiPayeeName: 'HimNivas', razorpayKeyId: '' },
      stats: {},
      listings: [],
      users: [],
      communityPois: [],
      recentLeads: [],
      payments: [],
      coupons: []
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
        coupons: Array.isArray(data.coupons) ? data.coupons : []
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
      dom.kpiRevenueSub.textContent = `${s.pendingPaymentsCount ?? 0} pending UPI · ${s.couponUsesCount ?? 0}/${s.couponMaxUses ?? 25} coupon used`;
    }

    // Update filter pill counts
    const listings = state.dashboard.listings;
    const counts = {
      all: listings.length,
      pending: listings.filter((l) => l.status === 'pending').length,
      approved: listings.filter((l) => l.status === 'approved').length,
      hidden: listings.filter((l) => l.status === 'hidden').length,
      featured: listings.filter((l) => l.isFeatured).length,
      full: listings.filter((l) => Number(l.vacantBeds) <= 0).length
    };
    const labels = {
      all: 'All',
      pending: 'Pending',
      approved: 'Approved',
      hidden: 'Hidden',
      featured: 'Featured',
      full: 'Full (0 Beds)'
    };
    dom.listingFilterButtons.forEach((btn) => {
      const key = btn.dataset.statusFilter;
      btn.textContent = `${labels[key] || key} (${counts[key] ?? 0})`;
      btn.classList.toggle('active', state.listingFilter === key);
    });
  }

  function renderListings() {
    const q = state.listingQuery.trim().toLowerCase();
    const filtered = state.dashboard.listings.filter((item) => {
      if (state.listingFilter === 'pending' && item.status !== 'pending') return false;
      if (state.listingFilter === 'approved' && item.status !== 'approved') return false;
      if (state.listingFilter === 'hidden' && item.status !== 'hidden') return false;
      if (state.listingFilter === 'featured' && !item.isFeatured) return false;
      if (state.listingFilter === 'full' && Number(item.vacantBeds) > 0) return false;
      if (q) {
        const hay = `${item.title} ${item.area} ${item.ownerName} ${item.ownerPhone} ${item.createdByPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      dom.listingsList.innerHTML = `<div class="admin-empty">No listings match this filter.</div>`;
      return;
    }

    dom.listingsList.innerHTML = filtered.map((item) => {
      const photo = Array.isArray(item.photos) && item.photos[0] ? item.photos[0] : './icon.png';
      const statusClass = item.status === 'approved' ? 'badge-approved' : item.status === 'hidden' ? 'badge-hidden' : 'badge-pending';
      const statusLabel = item.status === 'approved' ? 'Live / Approved' : item.status === 'hidden' ? 'Hidden' : 'Pending Approval';
      const approveBtn = item.status !== 'approved'
        ? `<button type="button" class="btn btn-primary btn-sm" data-action="approve" data-id="${escapeHtml(item.id)}">Approve</button>`
        : '';
      const hideBtn = item.status !== 'hidden'
        ? `<button type="button" class="btn btn-secondary btn-sm" data-action="hide" data-id="${escapeHtml(item.id)}">Hide</button>`
        : `<button type="button" class="btn btn-secondary btn-sm" data-action="approve" data-id="${escapeHtml(item.id)}">Unhide</button>`;
      const featureBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-feature" data-id="${escapeHtml(item.id)}">${item.isFeatured ? 'Unfeature' : 'Make Featured'}</button>`;
      const verifyBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="toggle-verify" data-id="${escapeHtml(item.id)}">${item.isVerified ? 'Remove Verified' : 'Mark Verified'}</button>`;
      const editBtn = `<button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${escapeHtml(item.id)}">Edit Rent/Beds</button>`;
      const delBtn = `<button type="button" class="btn btn-danger-outline btn-sm" data-action="delete" data-id="${escapeHtml(item.id)}">Delete</button>`;

      return `
        <article class="admin-item-card">
          <div class="admin-item-main">
            <img src="${escapeHtml(photo)}" alt="${escapeHtml(item.title)}" class="admin-thumb" loading="lazy" />
            <div class="admin-item-body">
              <div class="admin-item-top">
                <h3>${escapeHtml(item.title)}</h3>
                <div class="admin-badge-row">
                  <span class="admin-status-badge ${statusClass}">${statusLabel}</span>
                  ${item.isFeatured ? '<span class="admin-status-badge badge-featured">Featured</span>' : ''}
                  ${item.isVerified ? '<span class="admin-status-badge badge-verified">HimNivas Verified</span>' : ''}
                  ${item.couponUsed ? `<span class="admin-status-badge badge-verified">Coupon: ${escapeHtml(item.couponUsed)}</span>` : ''}
                  ${item.paymentStatus === 'pending_verification' ? '<span class="admin-status-badge badge-pending">UPI Pending</span>' : ''}
                  ${item.planExpiresAt ? `<span class="admin-status-badge badge-hidden">Renews: ${escapeHtml(formatDate(item.planExpiresAt))}</span>` : ''}
                  ${Number(item.vacantBeds) <= 0 ? '<span class="admin-status-badge badge-full">Full (0 beds)</span>' : ''}
                </div>
              </div>
              <p class="admin-item-meta">
                <strong>${escapeHtml(item.area)}</strong> · ${escapeHtml(item.gender)} · ${escapeHtml(item.roomType)} ·
                Rent: <strong>${formatRupees(item.rent)}/mo</strong> (Deposit: ${formatRupees(item.deposit)}) ·
                Vacant Beds: <strong>${Number(item.vacantBeds)}</strong> ·
                Leads: <strong>${Number(item.contactClicks || 0)}</strong>
              </p>
              <p class="admin-item-meta">
                Owner: <strong>${escapeHtml(item.ownerName || 'Owner')}</strong>
                (<a href="tel:+91${escapeHtml(item.ownerPhone)}">+91 ${escapeHtml(item.ownerPhone)}</a> ·
                <a href="https://wa.me/91${escapeHtml(item.ownerPhone)}" target="_blank" rel="noopener">WhatsApp</a>) ·
                Listed: ${escapeHtml(formatDate(item.createdAt))}
              </p>
              <p class="admin-item-submeta">${escapeHtml(item.electricity)} · ${escapeHtml(item.gateRule)}</p>
            </div>
          </div>
          <div class="admin-item-actions">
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

  function renderPaymentsAndCoupons() {
    const cfg = state.dashboard.settings || {};
    if (dom.adminFeeEnabled) dom.adminFeeEnabled.checked = cfg.listingFeeEnabled !== false;
    if (dom.adminOnetimePrice) dom.adminOnetimePrice.value = String(cfg.oneTimePriceInr ?? 99);
    if (dom.adminMonthlyPrice) dom.adminMonthlyPrice.value = String(cfg.monthlyPriceInr ?? 69);
    if (dom.adminUpiId) dom.adminUpiId.value = cfg.upiId || '';
    if (dom.adminUpiName) dom.adminUpiName.value = cfg.upiPayeeName || 'HimNivas';
    if (dom.adminRazorpayKey) dom.adminRazorpayKey.value = cfg.razorpayKeyId || '';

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

    const payments = state.dashboard.payments || [];
    if (dom.adminPaymentsList) {
      dom.adminPaymentsList.innerHTML = payments.length
        ? payments.map((p) => {
            const stClass = p.paymentStatus === 'paid' || p.paymentStatus === 'free_coupon'
              ? 'badge-approved'
              : p.paymentStatus === 'rejected'
                ? 'badge-full'
                : 'badge-pending';
            const stText = p.paymentStatus === 'pending_verification'
              ? 'Pending UPI Verification'
              : p.paymentStatus === 'free_coupon'
                ? `Free Coupon (${p.couponCode || 'HIMFREE25'})`
                : p.paymentStatus === 'paid'
                  ? 'Paid & Verified'
                  : 'Rejected';
            const reviewBtns = p.paymentStatus === 'pending_verification'
              ? `<div class="admin-item-actions">
                   <button type="button" class="btn btn-primary btn-sm" data-pay-action="verify" data-pay-id="${escapeHtml(p.id)}">Verify Payment &amp; Approve Listing</button>
                   <button type="button" class="btn btn-danger-outline btn-sm" data-pay-action="reject" data-pay-id="${escapeHtml(p.id)}">Reject &amp; Hide</button>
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
                    <h3>${escapeHtml(p.listingTitle)} ${p.area ? `(${escapeHtml(p.area)})` : ''}</h3>
                    <p class="admin-item-meta">
                      Plan: <strong>${escapeHtml(planLabel)}</strong> · Amount: <strong>${formatRupees(p.amountInr)}</strong> ·
                      Method: <strong>${escapeHtml(p.paymentMethod.toUpperCase())}</strong> ·
                      Ref / UTR: <code>${escapeHtml(p.paymentRef || '—')}</code>
                    </p>
                    <p class="admin-item-submeta">
                      Owner: +91 ${escapeHtml(p.ownerPhone)} · Created: ${escapeHtml(formatDate(p.createdAt))}
                      ${p.validUntil ? ` · Active Until: ${escapeHtml(formatDate(p.validUntil))}` : ''}
                    </p>
                  </div>
                  <span class="admin-status-badge ${stClass}">${stText}</span>
                </div>
                ${reviewBtns}
              </article>
            `;
          }).join('')
        : '<div class="admin-empty">No owner listing payments or coupon redemptions yet.</div>';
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
          : '<span class="admin-status-badge badge-verified">Student</span>';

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
              <p class="admin-item-submeta">Joined: ${escapeHtml(formatDate(u.createdAt))} · Last Login: ${escapeHtml(formatDate(u.lastLoginAt))}</p>
            </div>
            <div class="admin-badge-row" style="align-items:center;">
              ${roleBadge}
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
      dom.leadsList.innerHTML = `<div class="admin-empty">No student Call / WhatsApp lead clicks recorded yet.</div>`;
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

  async function handleListingAction(action, id) {
    const item = state.dashboard.listings.find((l) => l.id === id);
    if (!item || !state.authUser) return;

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
      p_vacant_beds: null
    };

    if (action === 'approve') patch.p_status = 'approved';
    if (action === 'hide') patch.p_status = 'hidden';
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

    dom.tabButtons = Array.from(document.querySelectorAll('.admin-tab-btn'));
    dom.tabPanels = {
      listings: document.getElementById('admin-tab-listings'),
      payments: document.getElementById('admin-tab-payments'),
      users: document.getElementById('admin-tab-users'),
      pois: document.getElementById('admin-tab-pois'),
      leads: document.getElementById('admin-tab-leads')
    };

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
    dom.adminPaymentsList = document.getElementById('admin-payments-list');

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
        const q = (dom.adminPoiPlace?.value || '').trim();
        if (!q) return showToast('Enter Himachal town name first.', 'error');
        dom.btnAdminPoiGeocode.disabled = true;
        dom.btnAdminPoiGeocode.textContent = '...';
        try {
          const hpQuery = /himachal|hp\b/i.test(q) ? q : `${q}, Himachal Pradesh, India`;
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=in&q=${encodeURIComponent(hpQuery)}`);
          const hits = await res.json().catch(() => []);
          const hit = Array.isArray(hits) ? hits.find((h) => Number(h.lat) >= 30.25 && Number(h.lat) <= 33.45 && Number(h.lon) >= 75.45 && Number(h.lon) <= 79.15) : null;
          if (!hit) {
            showToast('Could not find inside Himachal Pradesh — enter coordinates manually.', 'error');
          } else {
            dom.adminPoiLat.value = Number(hit.lat).toFixed(5);
            dom.adminPoiLng.value = Number(hit.lon).toFixed(5);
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
        const lat = Number(dom.adminPoiLat.value);
        const lng = Number(dom.adminPoiLng.value);
        if (name.length < 3 || place.length < 2) return showToast('Enter valid name and town.', 'error');
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return showToast('Enter valid coordinates or click Find Coords.', 'error');

        dom.btnAdminAddPoi.disabled = true;
        try {
          const res = await callRpc('admin_add_poi', {
            p_phone: state.authUser.phone,
            p_session_token: state.authUser.sessionToken,
            p_name: name,
            p_cat: cat,
            p_place: place,
            p_lat: lat,
            p_lng: lng
          });
          if (!res.ok) throw new Error(res.error || 'Could not add pin');
          dom.adminPoiForm.reset();
          showToast(`Added "${name}" to Himachal map!`, 'success');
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
      if (!Number.isFinite(rent) || rent < 500 || rent > 100000) {
        dom.editError.textContent = 'Rent must be between ₹500 and ₹1,00,000.';
        dom.editError.classList.remove('hidden');
        return;
      }
      if (!Number.isFinite(beds) || beds < 0 || beds > 100) {
        dom.editError.textContent = 'Vacant beds must be between 0 and 100.';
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
