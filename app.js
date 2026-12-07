(() => {
  'use strict';

  /* =========================================================
     1. Play Store Screenshot Lightbox
     ========================================================= */
  const cards = Array.from(document.querySelectorAll('.ss-card'));
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbLabel = document.getElementById('lbLabel');
  const lbPrev = document.getElementById('lbPrev');
  const lbNext = document.getElementById('lbNext');
  const lbClose = document.getElementById('lbClose');

  let currentShot = 0;

  function showLightbox(index) {
    if (!lightbox || !cards.length) return;
    currentShot = (index + cards.length) % cards.length;
    const img = cards[currentShot].querySelector('img');
    if (img) {
      lbImg.src = img.src;
      lbImg.alt = img.alt;
      lbLabel.textContent = img.alt;
    }
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  }

  if (lightbox && cards.length) {
    cards.forEach((card, i) => {
      card.addEventListener('click', () => showLightbox(i));
    });
    lbPrev.addEventListener('click', () => showLightbox(currentShot - 1));
    lbNext.addEventListener('click', () => showLightbox(currentShot + 1));
    lbClose.addEventListener('click', closeLightbox);
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') showLightbox(currentShot - 1);
      if (e.key === 'ArrowRight') showLightbox(currentShot + 1);
    });
  }

  /* =========================================================
     2. Toast Helper
     ========================================================= */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  /* =========================================================
     3. Play Store Cloud Reviews (Firebase Firestore REST API)
     ========================================================= */
  const LOCAL_FALLBACK_KEY = 'pixelflow-reviews-v1';
  const USER_REVIEW_KEY = 'pixelflow-user-review-v1';
  const INITIAL_VISIBLE = 4;
  const STAR_LABELS = {
    1: 'Needs improvement',
    2: 'Fair experience',
    3: 'Good app',
    4: 'Great wallpapers!',
    5: 'Loved it!'
  };

  const fb = window.PIXELFLOW_FIREBASE || {};
  const isFirebaseConfigured = Boolean(
    fb.apiKey &&
    fb.projectId &&
    !fb.apiKey.includes('PASTE_') &&
    !fb.projectId.includes('PASTE_')
  );

  const starBtns = Array.from(document.querySelectorAll('.star-btn'));
  const ratePromptWrap = document.getElementById('ratePromptWrap');
  const ratedDoneWrap = document.getElementById('ratedDoneWrap');
  const myRatedStars = document.getElementById('myRatedStars');
  const myRatedText = document.getElementById('myRatedText');
  const rateHint = document.getElementById('rateHint');
  const reviewForm = document.getElementById('reviewForm');
  const reviewerName = document.getElementById('reviewerName');
  const reviewText = document.getElementById('reviewText');
  const cancelReview = document.getElementById('cancelReview');
  const submitReviewBtn = document.getElementById('submitReviewBtn');

  const ratingSyncBadge = document.getElementById('ratingSyncBadge');
  const avgScoreEl = document.getElementById('avgScore');
  const avgStarsEl = document.getElementById('avgStars');
  const totalReviewsEl = document.getElementById('totalReviews');
  const heroRatingValue = document.getElementById('heroRatingValue');
  const heroRatingCount = document.getElementById('heroRatingCount');
  const reviewFilters = document.getElementById('reviewFilters');
  const reviewsList = document.getElementById('reviewsList');
  const showAllReviewsBtn = document.getElementById('showAllReviewsBtn');

  if (!starBtns.length || !reviewForm) return;

  let selectedRating = 0;
  let allReviews = [];
  let activeFilter = 'all';
  let showAll = false;

  function firestoreBaseUrl() {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fb.projectId)}/databases/(default)/documents`;
  }

  function parseFirestoreDoc(doc) {
    const f = doc.fields || {};
    const ratingRaw = f.rating?.integerValue ?? f.rating?.doubleValue ?? 5;
    const createdIso = f.createdAt?.timestampValue || doc.createTime || new Date().toISOString();
    return {
      id: doc.name ? doc.name.split('/').pop() : String(Math.random()),
      name: (f.name?.stringValue || 'Android User').trim() || 'Android User',
      rating: Math.min(5, Math.max(1, Number(ratingRaw) || 5)),
      text: (f.text?.stringValue || '').trim(),
      createdAt: createdIso
    };
  }

  async function fetchCloudReviews() {
    const collected = [];
    let pageToken = '';

    do {
      const url = new URL(`${firestoreBaseUrl()}/reviews`);
      url.searchParams.set('pageSize', '300');
      url.searchParams.set('key', fb.apiKey);
      if (pageToken) url.searchParams.set('pageToken', pageToken);

      const res = await fetch(url.toString(), { method: 'GET' });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Firestore read failed (${res.status}): ${errText}`);
      }

      const data = await res.json();
      if (Array.isArray(data.documents)) {
        data.documents.forEach((doc) => collected.push(parseFirestoreDoc(doc)));
      }
      pageToken = data.nextPageToken || '';
    } while (pageToken);

    collected.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return collected;
  }

  async function createCloudReview(payload) {
    const url = `${firestoreBaseUrl()}/reviews?key=${encodeURIComponent(fb.apiKey)}`;
    const body = {
      fields: {
        name: { stringValue: payload.name },
        rating: { integerValue: String(payload.rating) },
        text: { stringValue: payload.text },
        createdAt: { timestampValue: payload.createdAt }
      }
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Firestore write failed (${res.status}): ${errText}`);
    }
    return parseFirestoreDoc(await res.json());
  }

  function loadLocalFallback() {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLocalFallback(list) {
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(list));
  }

  function paintPicker(count, className) {
    starBtns.forEach((btn) => {
      const val = Number(btn.dataset.star);
      btn.classList.toggle(className, val <= count);
    });
  }

  function starsString(rating) {
    const filled = Math.round(rating);
    return '\u2605'.repeat(filled) + '\u2606'.repeat(5 - filled);
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function renderUI() {
    const total = allReviews.length;
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    let sum = 0;
    allReviews.forEach((r) => {
      const s = Math.min(5, Math.max(1, Number(r.rating) || 5));
      counts[s] += 1;
      sum += s;
    });

    const avg = total ? sum / total : 0;

    if (avgScoreEl) avgScoreEl.textContent = total ? avg.toFixed(1) : '0.0';
    if (avgStarsEl) avgStarsEl.textContent = total ? starsString(avg) : '\u2606\u2606\u2606\u2606\u2606';
    if (totalReviewsEl) {
      totalReviewsEl.textContent = total
        ? `${total.toLocaleString()} ${total === 1 ? 'review' : 'reviews'}`
        : 'Be the first to rate';
    }

    if (heroRatingValue && heroRatingCount) {
      if (total) {
        heroRatingValue.textContent = `${avg.toFixed(1)} \u2605`;
        heroRatingCount.textContent = `${total.toLocaleString()} ${total === 1 ? 'rating' : 'ratings'}`;
      } else {
        heroRatingValue.textContent = 'New \u2605';
        heroRatingCount.textContent = 'Rate app';
      }
    }

    for (let s = 1; s <= 5; s++) {
      const bar = document.getElementById(`bar${s}`);
      if (bar) {
        bar.style.width = total ? `${(counts[s] / total) * 100}%` : '0%';
      }
    }

    if (reviewFilters) {
      reviewFilters.hidden = total === 0;
    }

    const filtered =
      activeFilter === 'all'
        ? allReviews
        : allReviews.filter((r) => r.rating === Number(activeFilter));

    const visible = showAll ? filtered : filtered.slice(0, INITIAL_VISIBLE);

    if (reviewsList) {
      reviewsList.innerHTML = '';

      if (total > 0 && filtered.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'reviews-empty';
        empty.textContent = `No ${activeFilter}-star reviews yet.`;
        reviewsList.appendChild(empty);
      } else {
        visible.forEach((rev) => {
          const card = document.createElement('div');
          card.className = 'review-card';

          const top = document.createElement('div');
          top.className = 'review-card-top';

          const authorWrap = document.createElement('div');
          authorWrap.className = 'review-author';

          const avatar = document.createElement('span');
          avatar.className = 'review-avatar';
          const displayName = (rev.name || 'Android User').trim() || 'Android User';
          avatar.textContent = displayName.charAt(0);

          const info = document.createElement('div');
          const nameEl = document.createElement('strong');
          nameEl.textContent = displayName;

          const metaEl = document.createElement('div');
          metaEl.className = 'review-meta';
          const starsSpan = document.createElement('span');
          starsSpan.className = 'review-stars';
          starsSpan.textContent = starsString(rev.rating);
          const dateSpan = document.createElement('span');
          dateSpan.textContent = formatDate(rev.createdAt || rev.date);

          metaEl.append(starsSpan, dateSpan);
          info.append(nameEl, metaEl);
          authorWrap.append(avatar, info);

          top.appendChild(authorWrap);
          card.appendChild(top);

          if (rev.text && rev.text.trim()) {
            const body = document.createElement('p');
            body.className = 'review-body';
            body.textContent = rev.text.trim();
            card.appendChild(body);
          }

          reviewsList.appendChild(card);
        });
      }
    }

    if (showAllReviewsBtn) {
      if (filtered.length > INITIAL_VISIBLE) {
        showAllReviewsBtn.hidden = false;
        showAllReviewsBtn.textContent = showAll
          ? 'Show fewer reviews'
          : `See all ${filtered.length.toLocaleString()} reviews`;
      } else {
        showAllReviewsBtn.hidden = true;
      }
    }
  }

  function getUserReview() {
    try {
      const raw = localStorage.getItem(USER_REVIEW_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveUserReview(review) {
    try {
      localStorage.setItem(USER_REVIEW_KEY, JSON.stringify(review));
    } catch {
      // Ignore storage quota errors
    }
  }

  function syncRatedLockUI() {
    const mine = getUserReview();
    if (!ratePromptWrap || !ratedDoneWrap) return;

    if (mine && mine.rating) {
      ratePromptWrap.hidden = true;
      ratedDoneWrap.hidden = false;
      if (myRatedStars) myRatedStars.textContent = starsString(mine.rating);
      if (myRatedText) {
        const cleanText = (mine.text || '').trim();
        myRatedText.textContent = cleanText ? `"${cleanText}" — ${mine.name || 'Android User'}` : '';
        myRatedText.hidden = !cleanText;
      }
    } else {
      ratePromptWrap.hidden = false;
      ratedDoneWrap.hidden = true;
    }
  }

  async function initReviews() {
    syncRatedLockUI();
    if (!isFirebaseConfigured) {
      if (ratingSyncBadge) ratingSyncBadge.textContent = 'Add Firebase keys in firebase-config.js';
      allReviews = loadLocalFallback();
      renderUI();
      return;
    }

    try {
      if (ratingSyncBadge) ratingSyncBadge.textContent = 'Syncing live reviews...';
      allReviews = await fetchCloudReviews();
      if (ratingSyncBadge) ratingSyncBadge.textContent = 'Live community reviews';
      renderUI();
    } catch (err) {
      console.error(err);
      if (ratingSyncBadge) ratingSyncBadge.textContent = 'Unable to reach Firestore';
      if (totalReviewsEl) totalReviewsEl.textContent = 'Check Firestore rules/config';
    }
  }

  function resetForm() {
    selectedRating = 0;
    paintPicker(0, 'active');
    paintPicker(0, 'hover');
    if (rateHint) rateHint.textContent = 'Tell others what you think about PixelFlow';
    if (reviewerName) reviewerName.value = '';
    if (reviewText) reviewText.value = '';
    reviewForm.hidden = true;
  }

  starBtns.forEach((btn) => {
    const val = Number(btn.dataset.star);

    btn.addEventListener('mouseenter', () => paintPicker(val, 'hover'));
    btn.addEventListener('mouseleave', () => paintPicker(0, 'hover'));

    btn.addEventListener('click', () => {
      selectedRating = val;
      paintPicker(val, 'active');
      if (rateHint) rateHint.textContent = `${val}/5 — ${STAR_LABELS[val]}`;
      reviewForm.hidden = false;
    });
  });

  if (cancelReview) {
    cancelReview.addEventListener('click', resetForm);
  }

  if (reviewFilters) {
    reviewFilters.querySelectorAll('.cat-pill').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeFilter = chip.dataset.filter || 'all';
        showAll = false;
        reviewFilters.querySelectorAll('.cat-pill').forEach((c) => {
          c.classList.toggle('active', c === chip);
        });
        renderUI();
      });
    });
  }

  if (showAllReviewsBtn) {
    showAllReviewsBtn.addEventListener('click', () => {
      showAll = !showAll;
      renderUI();
    });
  }

  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedRating || getUserReview()) return;

    const payload = {
      rating: selectedRating,
      name: (reviewerName?.value || '').trim().slice(0, 40) || 'Android User',
      text: (reviewText?.value || '').trim().slice(0, 300),
      createdAt: new Date().toISOString()
    };

    if (!isFirebaseConfigured) {
      allReviews.unshift({ id: Date.now().toString(36), ...payload });
      saveLocalFallback(allReviews);
      saveUserReview(payload);
      resetForm();
      syncRatedLockUI();
      renderUI();
      showToast('Saved locally — paste Firebase keys in firebase-config.js to publish globally');
      return;
    }

    if (submitReviewBtn) {
      submitReviewBtn.disabled = true;
      submitReviewBtn.textContent = 'Posting...';
    }

    try {
      await createCloudReview(payload);
      saveUserReview(payload);
      allReviews = await fetchCloudReviews();
      resetForm();
      syncRatedLockUI();
      activeFilter = 'all';
      if (reviewFilters) {
        reviewFilters.querySelectorAll('.cat-pill').forEach((c) => {
          c.classList.toggle('active', c.dataset.filter === 'all');
        });
      }
      renderUI();
      showToast('Thank you! Your review is now live for everyone.');
    } catch (err) {
      console.error(err);
      showToast('Could not post review. Check Firestore rules.');
    } finally {
      if (submitReviewBtn) {
        submitReviewBtn.disabled = false;
        submitReviewBtn.textContent = 'Post Review';
      }
    }
  });

  function focusRatingsFromDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const shouldFocus =
      window.location.hash === '#ratings' ||
      params.has('rate') ||
      params.has('review');

    if (!shouldFocus) return;

    const ratingsSection = document.getElementById('ratings');
    const rateBox = document.querySelector('.rate-box');
    if (ratingsSection) {
      setTimeout(() => {
        ratingsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (rateBox) {
          rateBox.classList.add('focus-ring');
          setTimeout(() => rateBox.classList.remove('focus-ring'), 2200);
        }
      }, 150);
    }
  }

  window.addEventListener('hashchange', focusRatingsFromDeepLink);
  initReviews().then(focusRatingsFromDeepLink);
})();
async function loadApkDownloadCount() {
  const counterEl = document.getElementById("download-count");
  if (!counterEl) return;

  try {
    const res = await fetch(
      "https://api.github.com/repos/darshshiroya2006-stack/pixelflow-wallpapers/releases/tags/v1.0.1"
    );
    const data = await res.json();
    const apkAsset = data.assets?.find((a) => a.name === "app-release.apk");
    if (apkAsset) {
      counterEl.textContent = apkAsset.download_count.toLocaleString();
    }
  } catch (err) {
    console.error("Failed to load download count:", err);
  }
}

loadApkDownloadCount();