(() => {
  'use strict';

  const AUTH_STORAGE_KEY = 'himnivas_auth_user_v1';
  const cfg = window.HIMNIVAS_CONFIG || {};
  const SUPABASE_URL = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  const SUPABASE_KEY = String(cfg.supabaseAnonKey || '').trim();

  const state = {
    catalog: null,
    appliedCoupon: null,
    selectedPlan: null,
    pendingPlanAfterLogin: null,
    targetListingId: null,
    orderType: 'subscription',
    otpPhone: '',
    otpName: ''
  };

  const dom = {
    authBtn: document.getElementById('pr-auth-btn'),
    campaignBanner: document.getElementById('pr-campaign-banner'),
    campaignBadge: document.getElementById('pr-campaign-badge'),
    campaignTitle: document.getElementById('pr-campaign-title'),
    campaignSubtitle: document.getElementById('pr-campaign-subtitle'),
    campaignRemaining: document.getElementById('pr-campaign-remaining'),
    campaignCtaCol: document.getElementById('pr-campaign-cta-col'),
    copyHim25Btn: document.getElementById('pr-copy-him25-btn'),
    couponBar: document.getElementById('pr-coupon-bar'),
    couponInput: document.getElementById('pr-coupon-input'),
    couponApplyBtn: document.getElementById('pr-coupon-apply-btn'),
    couponClearBtn: document.getElementById('pr-coupon-clear-btn'),
    couponFeedback: document.getElementById('pr-coupon-feedback'),
    ownerSlotBar: document.getElementById('pr-owner-slot-bar'),
    gridIndividual: document.getElementById('pr-grid-individual'),
    gridProfessional: document.getElementById('pr-grid-professional'),
    gridFree: document.getElementById('pr-grid-free'),
    successBox: document.getElementById('pr-payment-success'),
    successDetails: document.getElementById('pr-success-details'),
    successAddPropLink: document.getElementById('pr-success-add-prop-link'),
    checkoutModal: document.getElementById('pr-checkout-modal'),
    checkoutClose: document.getElementById('pr-checkout-close'),
    checkoutTitle: document.getElementById('pr-checkout-title'),
    checkoutSub: document.getElementById('pr-checkout-sub'),
    checkoutSummary: document.getElementById('pr-checkout-summary'),
    checkoutError: document.getElementById('pr-checkout-error'),
    checkoutPayBtn: document.getElementById('pr-checkout-pay-btn'),
    loginModal: document.getElementById('pr-login-modal'),
    loginClose: document.getElementById('pr-login-close'),
    loginName: document.getElementById('pr-login-name'),
    loginPhone: document.getElementById('pr-login-phone'),
    loginOtp: document.getElementById('pr-login-otp'),
    otpRow: document.getElementById('pr-otp-row'),
    otpHint: document.getElementById('pr-otp-hint'),
    loginError: document.getElementById('pr-login-error'),
    sendOtpBtn: document.getElementById('pr-send-otp-btn'),
    verifyOtpBtn: document.getElementById('pr-verify-otp-btn')
  };

  function getAuthUser() {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && /^[6-9]\d{9}$/.test(String(parsed.phone || '')) && String(parsed.sessionToken || '').length >= 16) {
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  }

  function saveAuthUser(user) {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInrFromPaise(paise) {
    const val = Number(paise || 0) / 100;
    if (Number.isInteger(val)) {
      return `₹${val.toLocaleString('en-IN')}`;
    }
    return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function durationLabel(days) {
    const d = Number(days || 0);
    if (d === 30) return '/ month';
    if (d === 180) return '/ 6 months';
    if (d === 365) return '/ year';
    if (d > 0) return `/ ${d} days`;
    return '';
  }

  async function callRpc(fnName, args = {}) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }

  async function callEdge(slug, payload = {}) {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${slug}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  const PAYMENT_PENDING_MESSAGE = 'We have not received confirmation of this payment yet. If you have paid, please do not pay again: your plan starts automatically once the bank confirms it.';

  async function loadCatalog() {
    const user = getAuthUser();
    let res = null;
    try {
      res = await callRpc('get_public_pricing_catalog', {
        p_phone: user?.phone || '',
        p_session_token: user?.sessionToken || ''
      });
    } catch (err) {
      console.warn('Pricing could not be loaded:', err);
    }
    if (!res || !res.ok || !res.data?.ok) {
      if (!state.catalog) {
        dom.gridIndividual.innerHTML = '<p style="color:var(--pr-muted);">Prices could not be loaded. Please check your connection and refresh the page.</p>';
      }
      return;
    }
    state.catalog = res.data;

    if (user && res.data.sessionValid === false) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }

    renderAuthHeader();
    renderCampaignBanner();
    renderCouponBarState();
    renderOwnerSlotBar();
    renderAllPlans();
  }

  function renderAuthHeader() {
    const user = state.catalog?.sessionValid ? getAuthUser() : null;
    if (user) {
      dom.authBtn.textContent = `${user.name || 'Owner'} · +91 ${user.phone.slice(-4)}`;
    } else {
      dom.authBtn.textContent = 'Sign In (Owner)';
    }
  }

  function renderCampaignBanner() {
    const c = state.catalog?.campaign;
    if (!c || c.bannerEnabled === false) {
      dom.campaignBanner.classList.add('hidden');
      return;
    }

    dom.campaignBanner.classList.remove('hidden');
    if (c.offerEnded) {
      dom.campaignBanner.classList.add('is-ended');
      dom.campaignBadge.textContent = 'OFFER ENDED';
      dom.campaignTitle.textContent = '🎉 HIMNIVAS LAUNCH OFFER FULLY CLAIMED!';
      dom.campaignSubtitle.textContent = 'Thank you to our first 25 property owners. Our regular pricing plans are now available.';
      dom.campaignRemaining.textContent = '25 / 25 launch offers claimed';
      dom.campaignCtaCol.classList.add('hidden');
      return;
    }

    dom.campaignBanner.classList.remove('is-ended');
    dom.campaignCtaCol.classList.remove('hidden');
    dom.campaignBadge.textContent = 'LIMITED-TIME LAUNCH OFFER';
    dom.campaignTitle.textContent = `Get an EXTRA ${c.discountPercent}% OFF on all paid packages.`;
    dom.campaignSubtitle.textContent = 'Available for the first 25 successful purchases.';
    if (c.manualPaused) {
      dom.campaignRemaining.textContent = 'This promotional offer is currently paused.';
    } else {
      dom.campaignRemaining.textContent = `Only ${c.remainingSlots} of ${c.maxUses} launch offers remaining!`;
    }
  }

  function renderCouponBarState() {
    const c = state.catalog?.campaign;
    const endedOrOff = !c || c.offerEnded || !c.isActive;
    if (endedOrOff) {
      state.appliedCoupon = null;
      dom.couponInput.value = '';
      dom.couponInput.disabled = true;
      dom.couponApplyBtn.disabled = true;
      dom.couponClearBtn.classList.add('hidden');
      dom.couponFeedback.className = 'pr-coupon-feedback muted';
      dom.couponFeedback.textContent = c?.offerEnded
        ? 'All 25 launch offers have been claimed.'
        : 'This promotional offer is currently unavailable.';
      return;
    }

    dom.couponInput.disabled = false;
    dom.couponApplyBtn.disabled = false;
    if (c.alreadyRedeemedByOwner) {
      state.appliedCoupon = null;
      dom.couponFeedback.className = 'pr-coupon-feedback err';
      dom.couponFeedback.textContent = 'This coupon has already been redeemed by your account.';
    }
  }

  function renderOwnerSlotBar() {
    const u = state.catalog?.ownerSlotUsage;
    if (!state.catalog?.sessionValid || !u) {
      dom.ownerSlotBar.classList.add('hidden');
      return;
    }
    dom.ownerSlotBar.classList.remove('hidden');
    dom.ownerSlotBar.innerHTML = `
      <div>
        <strong>Current Account Plan: ${esc(u.planName)}</strong>
        <span style="color:var(--pr-muted);margin-left:8px;">
          ${Number(u.usedSlots)} / ${Number(u.propertyLimit)} properties used &middot; ${Number(u.remainingSlots)} remaining
        </span>
      </div>
      <a href="./?tab=dashboard" class="pr-btn pr-btn-secondary" style="padding:7px 12px;font-size:0.8rem;">View Owner Dashboard</a>
    `;
  }

  function buildPaidCardHtml(plan) {
    const hasCoupon = Boolean(state.appliedCoupon && state.appliedCoupon.valid && plan.couponEligible);
    const hasRegularDiscount = Number(plan.originalPricePaise) > Number(plan.sellingPricePaise);
    const discountedPaise = plan.him25PricePaise;
    const isHighlighted = plan.badgeText === 'BEST VALUE' || plan.badgeText === 'POPULAR';

    const priceHtml = hasCoupon
      ? `
        <div class="pr-price-block">
          <div class="pr-regular-line">Regular price: <strong>${formatInrFromPaise(plan.sellingPricePaise)}</strong> ${durationLabel(plan.durationDays)}</div>
          <div class="pr-price-compare" style="margin-top:4px;">
            ${hasRegularDiscount ? `<span class="pr-strike">${formatInrFromPaise(plan.originalPricePaise)}</span>` : ''}
            ${plan.discountBadgeText ? `<span class="pr-save-pill">${esc(plan.discountBadgeText)}</span>` : ''}
          </div>
          <div class="pr-him25-applied-box">
            <span class="pr-him25-badge">${esc(state.appliedCoupon.code)} APPLIED — EXTRA ${Number(state.appliedCoupon.discountPercent || 50)}% OFF</span>
            <div class="pr-him25-final">${formatInrFromPaise(discountedPaise)}</div>
          </div>
        </div>
      `
      : `
        <div class="pr-price-block">
          <div class="pr-price-main">
            <span class="pr-price-amount">${formatInrFromPaise(plan.sellingPricePaise)}</span>
            <span class="pr-price-unit">${durationLabel(plan.durationDays)}</span>
          </div>
          <div class="pr-price-compare">
            ${hasRegularDiscount ? `<span class="pr-strike">${formatInrFromPaise(plan.originalPricePaise)}</span>` : ''}
            ${plan.discountBadgeText ? `<span class="pr-save-pill">${esc(plan.discountBadgeText)}</span>` : ''}
          </div>
        </div>
      `;

    const featuresHtml = (Array.isArray(plan.features) ? plan.features : [])
      .map((f) => `<li>${esc(f)}</li>`)
      .join('');

    const isUpgradeOrRenew = state.orderType === 'upgrade' || state.orderType === 'renewal';
    const ctaLabel = isUpgradeOrRenew
      ? (hasCoupon ? 'Proceed to Payment' : 'Select & Pay')
      : (hasCoupon ? 'Continue with HIM25 & List Property' : 'Select Plan & List Property');

    return `
      <article class="pr-card ${isHighlighted ? 'is-highlighted' : ''}" data-plan-card="${esc(plan.planCode)}">
        <div class="pr-card-top">
          <h3 class="pr-plan-name">${esc(plan.name)}</h3>
          ${plan.badgeText ? `<span class="pr-highlight-pill">${esc(plan.badgeText)}</span>` : ''}
        </div>
        ${priceHtml}
        <ul class="pr-features">${featuresHtml}</ul>
        <button type="button" class="pr-btn pr-btn-primary js-choose-plan" data-plan-code="${esc(plan.planCode)}">
          ${ctaLabel}
        </button>
      </article>
    `;
  }

  function renderAllPlans() {
    const plans = state.catalog?.plans || [];
    const indiv = plans.filter((p) => p.category === 'individual');
    const pro = plans.filter((p) => p.category === 'professional');
    const free = plans.find((p) => p.category === 'free');

    dom.gridIndividual.innerHTML = indiv.map(buildPaidCardHtml).join('');
    dom.gridProfessional.innerHTML = pro.map(buildPaidCardHtml).join('');

    if (free) {
      dom.gridFree.innerHTML = `
        <article class="pr-card pr-free-card" data-plan-card="free">
          <div>
            <div class="pr-card-top" style="margin-bottom:8px;">
              <h3 class="pr-plan-name">${esc(free.name)}</h3>
              <span class="pr-highlight-pill">₹0 · Admin Approval</span>
            </div>
            <div style="font-size:1.8rem;font-weight:800;margin-bottom:10px;">₹0 <span class="pr-price-unit">(Up to ${Number(free.propertyLimit)} configured property)</span></div>
            <ul class="pr-features">
              <li>Basic property listing</li>
              <li>Unlimited days, no expiry</li>
              <li>Standard visibility</li>
              <li>Admin approval required</li>
              <li>${Number(free.propertyLimit)} property limit</li>
            </ul>
          </div>
          <div>
            <a href="./?tab=onboard&plan=free" class="pr-btn pr-btn-secondary">List Property Free</a>
          </div>
        </article>
      `;
    } else {
      dom.gridFree.innerHTML = '<p style="color:var(--pr-muted);">Free Listing is currently disabled by admin.</p>';
    }

    document.querySelectorAll('.js-choose-plan').forEach((btn) => {
      btn.addEventListener('click', () => onChoosePaidPlan(btn.dataset.planCode));
    });
  }

  async function applyCouponCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      dom.couponFeedback.className = 'pr-coupon-feedback err';
      dom.couponFeedback.textContent = 'Invalid coupon code.';
      return;
    }

    const user = state.catalog?.sessionValid ? getAuthUser() : null;
    dom.couponApplyBtn.disabled = true;
    dom.couponApplyBtn.textContent = 'Checking...';

    const res = await callEdge('validate-coupon', {
      code,
      planCode: 'six_months',
      phone: user?.phone || '',
      sessionToken: user?.sessionToken || ''
    });

    dom.couponApplyBtn.disabled = false;
    dom.couponApplyBtn.textContent = 'Apply';

    if (!res.ok || !res.data?.valid) {
      state.appliedCoupon = null;
      dom.couponClearBtn.classList.add('hidden');
      dom.couponFeedback.className = 'pr-coupon-feedback err';
      dom.couponFeedback.textContent = res.data?.error || 'Invalid coupon code.';
      renderAllPlans();
      return;
    }

    state.appliedCoupon = res.data;
    dom.couponInput.value = res.data.code;
    dom.couponClearBtn.classList.remove('hidden');
    dom.couponFeedback.className = 'pr-coupon-feedback ok';
    dom.couponFeedback.textContent = res.data.message || `${res.data.code} applied successfully! You saved an additional 50%.`;
    renderAllPlans();
  }

  function onChoosePaidPlan(planCode) {
    const plan = (state.catalog?.plans || []).find((p) => p.planCode === planCode);
    if (!plan) return;

    const isUpgradeOrRenew = state.orderType === 'upgrade' || state.orderType === 'renewal';
    const couponCode = (state.appliedCoupon && state.appliedCoupon.valid && plan.couponEligible)
      ? state.appliedCoupon.code
      : '';

    if (!isUpgradeOrRenew && !state.targetListingId) {
      try {
        localStorage.setItem('himnivas_selected_plan_v1', JSON.stringify({
          planCode: plan.planCode,
          couponCode,
          ts: Date.now()
        }));
      } catch {
        // ignore storage errors
      }
      const nextUrl = `./?tab=onboard&plan=${encodeURIComponent(plan.planCode)}${couponCode ? `&coupon=${encodeURIComponent(couponCode)}` : ''}`;
      window.location.href = nextUrl;
      return;
    }

    const user = state.catalog?.sessionValid ? getAuthUser() : null;
    if (!user) {
      state.pendingPlanAfterLogin = planCode;
      openLoginModal();
      return;
    }

    openCheckoutModal(plan);
  }

  function openCheckoutModal(plan) {
    state.selectedPlan = plan;
    const useCoupon = Boolean(state.appliedCoupon && state.appliedCoupon.valid && plan.couponEligible);
    const regularPaise = Number(plan.sellingPricePaise);
    const discountPaise = useCoupon ? (regularPaise - Number(plan.him25PricePaise)) : 0;
    const finalPaise = useCoupon ? Number(plan.him25PricePaise) : regularPaise;

    dom.checkoutTitle.textContent = `${plan.name} Package`;
    dom.checkoutSub.textContent = `${plan.propertyLimit} property limit · ${plan.durationDays} days validity from payment`;
    dom.checkoutError.classList.add('hidden');
    dom.checkoutPayBtn.disabled = false;
    dom.checkoutPayBtn.textContent = `Proceed to Pay ${formatInrFromPaise(finalPaise)}`;

    dom.checkoutSummary.innerHTML = `
      <div class="pr-summary-row"><span>Package</span><strong>${esc(plan.name)}</strong></div>
      <div class="pr-summary-row"><span>Property Limit</span><strong>${Number(plan.propertyLimit)} ${Number(plan.propertyLimit) === 1 ? 'property' : 'properties'}</strong></div>
      <div class="pr-summary-row"><span>Regular Selling Price</span><strong>${formatInrFromPaise(regularPaise)}</strong></div>
      ${useCoupon ? `<div class="pr-summary-row" style="color:var(--pr-green);"><span>Launch Coupon (${esc(state.appliedCoupon.code)} - ${Number(state.appliedCoupon.discountPercent || 50)}%)</span><strong>- ${formatInrFromPaise(discountPaise)}</strong></div>` : ''}
      <div class="pr-summary-row pr-summary-total"><span>Total Payable</span><strong>${formatInrFromPaise(finalPaise)}</strong></div>
    `;

    dom.checkoutModal.classList.remove('hidden');
  }

  async function verifyCashfreeOrderOnPricing(orderId, paymentOrderId = null) {
    const user = getAuthUser();
    if (!user || !orderId) return { ok: false, error: 'Sign in required to verify payment.' };
    const verRes = await callEdge('verify-subscription-payment', {
      action: 'verify',
      phone: user.phone,
      sessionToken: user.sessionToken,
      orderId,
      paymentOrderId
    });
    return verRes;
  }

  function showPricingPaymentSuccess(verData, fallbackPlan = null) {
    dom.checkoutModal.classList.add('hidden');
    dom.successBox.classList.remove('hidden');
    const planLabel = verData?.planName || fallbackPlan?.name || 'Subscription';
    const paidLabel = verData?.amountPaise ? formatInrFromPaise(verData.amountPaise) : '';
    const refId = verData?.paymentId || verData?.orderId || '';
    const until = verData?.expiresAt
      ? new Date(verData.expiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '';
    const status = verData?.subscriptionStatus === 'active'
      ? `Status: Active${until ? ` until ${until}` : ''}. All plan features are switched on.`
      : 'Status: Paid.';
    dom.successDetails.textContent = `Plan: ${planLabel}${paidLabel ? ` · Paid ${paidLabel}` : ''}${refId ? ` · Ref: ${refId}` : ''}. ${status}`;
    dom.successAddPropLink.href = `./?tab=onboard&plan=${encodeURIComponent(verData?.planCode || fallbackPlan?.planCode || 'monthly')}`;
    dom.successBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function launchCashfreeCheckout() {
    const plan = state.selectedPlan;
    const user = getAuthUser();
    if (!plan || !user) return;

    if (typeof window.Cashfree !== 'function') {
      dom.checkoutError.textContent = 'Cashfree Checkout SDK failed to load. Please refresh and check your connection.';
      dom.checkoutError.classList.remove('hidden');
      return;
    }

    dom.checkoutError.classList.add('hidden');
    dom.checkoutPayBtn.disabled = true;
    dom.checkoutPayBtn.textContent = 'Preparing Cashfree Order...';

    const couponCode = (state.appliedCoupon && state.appliedCoupon.valid && plan.couponEligible)
      ? state.appliedCoupon.code
      : '';

    const returnUrl = `${window.location.origin}${window.location.pathname}?cf_order_id={order_id}`;

    const orderRes = await callEdge('create-subscription-order', {
      phone: user.phone,
      sessionToken: user.sessionToken,
      planCode: plan.planCode,
      couponCode,
      listingId: state.targetListingId,
      orderType: state.orderType,
      returnUrl
    });

    if (!orderRes.ok || !orderRes.data?.ok || !orderRes.data?.paymentSessionId) {
      dom.checkoutPayBtn.disabled = false;
      dom.checkoutPayBtn.textContent = 'Proceed to Cashfree Payment';
      dom.checkoutError.textContent = orderRes.data?.error || 'Could not initiate Cashfree payment.';
      dom.checkoutError.classList.remove('hidden');
      await loadCatalog();
      return;
    }

    const od = orderRes.data;
    dom.checkoutPayBtn.textContent = 'Opening Cashfree...';

    try {
      const cashfree = window.Cashfree({ mode: od.mode || state.catalog?.cashfreeMode || 'sandbox' });
      const result = await cashfree.checkout({
        paymentSessionId: od.paymentSessionId,
        redirectTarget: '_modal'
      });

      if (result && result.redirect) {
        return;
      }

      dom.checkoutPayBtn.disabled = true;
      dom.checkoutPayBtn.textContent = 'Verifying Payment...';

      const verRes = await verifyCashfreeOrderOnPricing(od.orderId, od.paymentOrderId);
      if (verRes.ok && verRes.data?.ok) {
        showPricingPaymentSuccess(verRes.data, plan);
        await loadCatalog();
        return;
      }

      if (result && result.error) {
        const errMsg = result.error.message || 'Payment cancelled or failed.';
        const isCancelled = /abort|cancel|close|drop/i.test(errMsg);
        await callEdge('verify-subscription-payment', {
          action: isCancelled ? 'cancel' : 'fail',
          phone: user.phone,
          sessionToken: user.sessionToken,
          orderId: od.orderId,
          paymentOrderId: od.paymentOrderId,
          reason: errMsg
        });
        dom.checkoutPayBtn.disabled = false;
        dom.checkoutPayBtn.textContent = `Proceed to Pay ${formatInrFromPaise(od.amountPaise)}`;
        dom.checkoutError.textContent = isCancelled
          ? 'Checkout cancelled. Any held coupon slot has been released.'
          : errMsg;
        dom.checkoutError.classList.remove('hidden');
        await loadCatalog();
        return;
      }

      if (verRes.data?.pending) {
        // UPI can take a few minutes to confirm, so the order must not be cancelled here
        dom.checkoutPayBtn.disabled = false;
        dom.checkoutPayBtn.textContent = `Proceed to Pay ${formatInrFromPaise(od.amountPaise)}`;
        dom.checkoutError.textContent = PAYMENT_PENDING_MESSAGE;
        dom.checkoutError.classList.remove('hidden');
        await loadCatalog();
        return;
      }

      dom.checkoutPayBtn.disabled = false;
      dom.checkoutPayBtn.textContent = `Proceed to Pay ${formatInrFromPaise(od.amountPaise)}`;
      dom.checkoutError.textContent = verRes.data?.error || 'Payment verification failed.';
      dom.checkoutError.classList.remove('hidden');
      await loadCatalog();
    } catch (err) {
      dom.checkoutPayBtn.disabled = false;
      dom.checkoutPayBtn.textContent = `Proceed to Pay ${formatInrFromPaise(od.amountPaise)}`;
      dom.checkoutError.textContent = (err && err.message) || 'Could not complete Cashfree checkout.';
      dom.checkoutError.classList.remove('hidden');
    }
  }

  function openLoginModal() {
    dom.loginError.classList.add('hidden');
    dom.otpRow.classList.add('hidden');
    dom.verifyOtpBtn.classList.add('hidden');
    dom.sendOtpBtn.classList.remove('hidden');
    dom.loginModal.classList.remove('hidden');
  }

  async function sendOtp() {
    const name = dom.loginName.value.trim();
    const phone = dom.loginPhone.value.replace(/\D/g, '');
    dom.loginError.classList.add('hidden');
    if (name.length < 2) {
      dom.loginError.textContent = 'Enter your full name.';
      dom.loginError.classList.remove('hidden');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      dom.loginError.textContent = 'Enter a valid 10-digit Indian mobile number.';
      dom.loginError.classList.remove('hidden');
      return;
    }

    dom.sendOtpBtn.disabled = true;
    const res = await callEdge('auth-otp', { action: 'send', name, phone });
    dom.sendOtpBtn.disabled = false;

    if (!res.ok || !res.data?.ok) {
      dom.loginError.textContent = res.data?.error || 'Could not send OTP.';
      dom.loginError.classList.remove('hidden');
      return;
    }

    state.otpPhone = phone;
    state.otpName = name;
    dom.otpRow.classList.remove('hidden');
    dom.verifyOtpBtn.classList.remove('hidden');
    dom.sendOtpBtn.classList.add('hidden');
    dom.otpHint.textContent = 'OTP sent to your mobile number.';
  }

  async function verifyOtp() {
    const otp = dom.loginOtp.value.replace(/\D/g, '');
    dom.loginError.classList.add('hidden');
    if (!/^\d{6}$/.test(otp)) {
      dom.loginError.textContent = 'Enter the 6-digit OTP.';
      dom.loginError.classList.remove('hidden');
      return;
    }

    dom.verifyOtpBtn.disabled = true;
    const res = await callEdge('auth-otp', { action: 'verify', phone: state.otpPhone, otp });
    dom.verifyOtpBtn.disabled = false;

    if (!res.ok || !res.data?.ok) {
      dom.loginError.textContent = res.data?.error || 'Invalid OTP.';
      dom.loginError.classList.remove('hidden');
      return;
    }

    saveAuthUser({
      name: res.data.name || state.otpName,
      phone: res.data.phone || state.otpPhone,
      phoneVerified: true,
      sessionToken: res.data.sessionToken
    });

    dom.loginModal.classList.add('hidden');
    await loadCatalog();

    // Re-check any applied coupon against this owner account
    if (state.appliedCoupon?.code) {
      await applyCouponCode(state.appliedCoupon.code);
    }

    if (state.pendingPlanAfterLogin) {
      const code = state.pendingPlanAfterLogin;
      state.pendingPlanAfterLogin = null;
      onChoosePaidPlan(code);
    }
  }

  function bindEvents() {
    dom.authBtn.addEventListener('click', () => {
      if (state.catalog?.sessionValid && getAuthUser()) {
        window.location.href = './?tab=dashboard';
        return;
      }
      openLoginModal();
    });
    dom.loginClose.addEventListener('click', () => dom.loginModal.classList.add('hidden'));
    dom.checkoutClose.addEventListener('click', () => dom.checkoutModal.classList.add('hidden'));
    dom.sendOtpBtn.addEventListener('click', sendOtp);
    dom.verifyOtpBtn.addEventListener('click', verifyOtp);
    dom.checkoutPayBtn.addEventListener('click', launchCashfreeCheckout);

    dom.couponApplyBtn.addEventListener('click', () => applyCouponCode(dom.couponInput.value));
    dom.couponClearBtn.addEventListener('click', () => {
      state.appliedCoupon = null;
      dom.couponInput.value = '';
      dom.couponClearBtn.classList.add('hidden');
      dom.couponFeedback.className = 'pr-coupon-feedback muted';
      dom.couponFeedback.textContent = 'Coupon removed.';
      renderAllPlans();
    });

    dom.copyHim25Btn.addEventListener('click', () => {
      dom.couponInput.value = 'HIM25';
      applyCouponCode('HIM25');
      dom.couponBar.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    // Support URL params ?plan=annual&coupon=HIM25&listingId=...&orderType=upgrade & Cashfree ?cf_order_id=...
    const params = new URLSearchParams(window.location.search);
    if (params.get('listingId')) state.targetListingId = params.get('listingId');
    if (params.get('orderType')) state.orderType = params.get('orderType');
    const urlCoupon = (params.get('coupon') || '').trim().toUpperCase();
    const urlPlan = (params.get('plan') || '').trim().toLowerCase();
    const cfOrderId = (params.get('cf_order_id') || '').trim();

    loadCatalog().then(async () => {
      if (cfOrderId && state.catalog?.sessionValid) {
        const verRes = await verifyCashfreeOrderOnPricing(cfOrderId);
        params.delete('cf_order_id');
        const cleanQuery = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`);
        if (verRes.ok && verRes.data?.ok) {
          showPricingPaymentSuccess(verRes.data);
          await loadCatalog();
        } else {
          dom.couponFeedback.className = 'pr-coupon-feedback err';
          dom.couponFeedback.textContent = verRes.data?.pending
            ? PAYMENT_PENDING_MESSAGE
            : (verRes.data?.error || 'Cashfree payment could not be verified.');
        }
      }
      if (urlCoupon) {
        dom.couponInput.value = urlCoupon;
        await applyCouponCode(urlCoupon);
      }
      if (urlPlan) {
        const card = document.querySelector(`[data-plan-card="${CSS.escape(urlPlan)}"]`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  bindEvents();
})();
