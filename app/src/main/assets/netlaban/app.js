// app.js — App Logic & UI (Firebase Authentication + Firestore community)
(() => {
  const authView = document.getElementById('view-auth');
  const authForm = document.getElementById('authForm');
  const authTabs = document.querySelectorAll('.auth-tab');
  const authNameWrap = document.getElementById('authNameWrap');
  const authName = document.getElementById('authName');
  const authEmail = document.getElementById('authEmail');
  const authPassword = document.getElementById('authPassword');
  const authHeading = document.getElementById('authHeading');
  const authIntro = document.getElementById('authIntro');
  const authSubmit = document.getElementById('authSubmit');
  const authMessage = document.getElementById('authMessage');
  const googleSignInBtn = document.getElementById('googleSignInBtn');
  const forgotPasswordBtn = document.getElementById('forgotPasswordBtn');
  const verificationView = document.getElementById('view-email-verification');
  const verificationEmail = document.getElementById('verificationEmail');
  const verificationStatus = document.getElementById('verificationStatus');
  const checkVerificationBtn = document.getElementById('checkVerificationBtn');
  const resendVerificationBtn = document.getElementById('resendVerificationBtn');
  const backToLoginBtn = document.getElementById('backToLoginBtn');
  const nav = document.querySelector('.bottom-nav');
  let firebase = null;
  let firebaseUser = null;
  let authMode = 'signup';
  let currentProfile = null;
  let reviewChannel = null;
  let reviewLoadToken = 0;
  function finishAuthStartup() { document.body.classList.remove("auth-pending"); }

  function setAuthMode(mode) {
    document.body.classList.add('auth-locked');
    authMode = mode;
    authTabs.forEach(tab => tab.classList.toggle('active', tab.dataset.authMode === mode));
    const signup = mode === 'signup';
    authNameWrap.classList.toggle('hidden', !signup);
    authName.required = signup;
    authPassword.autocomplete = signup ? 'new-password' : 'current-password';
    authHeading.textContent = signup ? 'Create your account' : 'Welcome back';
    authIntro.textContent = signup ? 'Join NetLaban and make your watchlist yours.' : 'Log in to continue to NetLaban.';
    authSubmit.textContent = signup ? 'Create account' : 'Log in';
    authMessage.textContent = '';
    verificationView.classList.remove('active');
    authView.classList.add('active');
  }
  function enterApp(profile) {
    document.body.classList.remove('auth-locked');
    currentProfile = { name: profile.name || '', email: profile.email || '' };
    authView.classList.remove('active');
    verificationView.classList.remove('active');
    nav.style.display = 'flex';
    showView('home');
    if (typeof renderProfile === 'function') renderProfile();
    if (typeof loadContinueItems === 'function') loadContinueItems();
  }
  function showVerificationPage(email) {
    authView.classList.remove('active');
    verificationView.classList.add('active');
    nav.style.display = 'none';
    verificationEmail.textContent = email || firebaseUser?.email || 'your email address';
    verificationStatus.textContent = '';
    window.scrollTo(0, 0);
  }
  checkVerificationBtn.addEventListener('click', async () => {
    checkVerificationBtn.disabled = true;
    verificationStatus.textContent = 'Checking your email confirmation…';
    try {
      firebaseUser = await firebase.refreshUser();
      if (firebaseUser?.emailVerified) {
        verificationStatus.textContent = 'Email confirmed! Opening NetLaban…';
        enterApp({ name: firebaseUser.displayName, email: firebaseUser.email });
        showToast('Welcome to NetLaban! Your email is verified.');
      } else {
        verificationStatus.textContent = 'Not confirmed yet. Open the confirmation email and tap the verify button, then try again.';
      }
    } catch (error) {
      verificationStatus.textContent = 'We could not check yet. Please check your internet connection and try again.';
    } finally {
      checkVerificationBtn.disabled = false;
    }
  });
  resendVerificationBtn.addEventListener('click', async () => {
    resendVerificationBtn.disabled = true;
    verificationStatus.textContent = 'Sending a new confirmation email…';
    try {
      await firebase.sendVerification();
      verificationStatus.textContent = 'A new email has been sent. Check your inbox and Spam/Junk folder.';
    } catch (error) {
      verificationStatus.textContent = error.code === 'auth/too-many-requests'
        ? 'Too many requests. Please wait a little before asking for another email.'
        : 'We could not send the email. Check your connection and try again later.';
    } finally {
      resendVerificationBtn.disabled = false;
    }
  });
  backToLoginBtn.addEventListener('click', async () => {
    try { if (firebase?.logout) await firebase.logout(); } catch (_) {}
    firebaseUser = null;
    setAuthMode('login');
    authForm.reset();
    verificationView.classList.remove('active');
    authView.classList.add('active');
    nav.style.display = 'none';
  });
  authTabs.forEach(tab => tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode)));
  nav.style.display = 'none';

  authForm.addEventListener('submit', async event => {
    event.preventDefault(); authMessage.textContent=''; authSubmit.disabled=true;
    try {
      firebase = firebase || await window.NETLABAN_FIREBASE_READY;
      const email=authEmail.value.trim().toLowerCase(), password=authPassword.value;
      if (authMode === 'signup') {
        const name=authName.value.trim(); if(!name) throw new Error('Please enter your full name.');
        firebaseUser=await firebase.createAccount(email,password,name);
        showVerificationPage(firebaseUser.email);
      } else {
        firebaseUser=await firebase.login(email,password);
        if(!firebaseUser.emailVerified) { showVerificationPage(firebaseUser.email); verificationStatus.textContent='Your account still needs email confirmation. Check your inbox and Spam/Junk folder.'; return; }
        enterApp({name:firebaseUser.displayName,email:firebaseUser.email}); showToast('Welcome back!'); authForm.reset();
      }
    } catch(error) { authMessage.textContent=error.message || 'Could not complete sign-in. Please try again.'; }
    finally { authSubmit.disabled=false; }
  });
  const nativeGoogleRequests = new Map();
  window.netLabanGoogleSignInResult = (requestId, idToken, errorMessage) => {
    const pending = nativeGoogleRequests.get(requestId);
    if (!pending) return;
    nativeGoogleRequests.delete(requestId);
    if (idToken) pending.resolve(idToken);
    else pending.reject(new Error(errorMessage || 'Google sign-in was cancelled or failed.'));
  };
  googleSignInBtn.addEventListener('click', async () => {
    googleSignInBtn.disabled=true; authMessage.textContent='';
    try {
      firebase=firebase||await window.NETLABAN_FIREBASE_READY;
      if (window.NetLabanGoogle?.signIn) {
        const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const idToken = await new Promise((resolve,reject) => {
          nativeGoogleRequests.set(requestId,{resolve,reject});
          window.NetLabanGoogle.signIn(requestId);
        });
        firebaseUser = await firebase.googleLoginWithIdToken(idToken);
      } else {
        firebaseUser = await firebase.googleLogin();
      }
      enterApp({name:firebaseUser.displayName,email:firebaseUser.email});
      showToast('Signed in with Google.');
    } catch(error) { authMessage.textContent=error.message || 'Google sign-in failed. Try again.'; }
    finally { googleSignInBtn.disabled=false; }
  });
  forgotPasswordBtn.addEventListener('click', async () => {
    const email=authEmail.value.trim().toLowerCase();
    if(!email) { authMessage.textContent='Enter your email address first.'; return; }
    try { firebase=firebase||await window.NETLABAN_FIREBASE_READY; await firebase.resetPassword(email); authMessage.textContent='Password reset link sent. Check your email.'; }
    catch(error) { authMessage.textContent=error.message || 'Could not send password reset email.'; }
  });

  const views = {
    home: document.getElementById('view-home'),
    search: document.getElementById('view-search'),
    downloads: document.getElementById('view-downloads'),
    watchlist: document.getElementById('view-watchlist'),
    profile: document.getElementById('view-profile'),
    player: document.getElementById('view-player')
  };

  const navBtns = document.querySelectorAll('.nav-btn');
  nav.style.display = 'none';

  (async () => {
    try {
      firebase = await window.NETLABAN_FIREBASE_READY;
      firebase.onAuthStateChanged(user => {
        finishAuthStartup();
        firebaseUser=user || null;
        if(user && (user.emailVerified || user.providerData.some(p=>p.providerId==='google.com'))) {
          enterApp({name:user.displayName||'',email:user.email||''});
        } else {
          document.body.classList.add('auth-locked');
          nav.style.display='none';
          if(user && !user.emailVerified) showVerificationPage(user.email);
          else { verificationView.classList.remove('active'); authView.classList.add('active'); }
        }
      });
    } catch(error) { finishAuthStartup(); authMessage.textContent='Firebase could not load. Check your connection and Firebase setup.'; }
  })();

  function showView(name) {
    if(name==='watchlist')renderFavorites();
    const wasPlayerVisible=views.player.classList.contains('active');
    if(wasPlayerVisible&&name!=='player'&&currentMovie)setPersistentPlayerMode('mini');
    else if(name==='player')setPersistentPlayerMode('full');
    Object.entries(views).forEach(([key,element])=>element.classList.toggle('active',key===name));
    try {
      window.NetLabanNative?.setPlayerViewVisible?.(name==='player');
    } catch (_) {}
    navBtns.forEach(button=>button.classList.toggle('active',button.dataset.route===name));
    window.scrollTo(0,0);
  }
  navBtns.forEach(button=>{button.onclick=()=>showView(button.dataset.route);});

  // Toast messages
  let toastTimer;

  window.showToast = message => {
    const element = document.getElementById('toast');
    element.textContent = message;
    element.classList.remove('hidden');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => element.classList.add('hidden'),
      2000
    );
  };

  function readWatchlist(){
    try{return JSON.parse(localStorage.getItem('fs_watchlist')||localStorage.getItem('fs_favs')||'[]');}
    catch(_){return [];}
  }
  function sameWatchlistItem(a,b){
    return String(a?.id)===String(b?.id)&&(a?.mediaType||'movie')===(b?.mediaType||'movie');
  }
  function saveWatchlist(items){
    localStorage.setItem('fs_watchlist',JSON.stringify(items));
    localStorage.setItem('fs_favs',JSON.stringify(items));
  }
  function isInWatchlist(movie){return readWatchlist().some(item=>sameWatchlistItem(item,movie));}
  function updateFeaturedWatchlistButton(movie){
    const button=document.getElementById('featuredWatchlistBtn');
    if(button){const saved=isInWatchlist(movie);button.textContent=saved?'✓ In Watchlist':'＋ Watchlist';button.classList.toggle('is-saved',saved);}
  }
  function updateDetailWatchlistButton(){
    if(!currentMovie||!favBtn)return;
    const saved=isInWatchlist(currentMovie);
    favBtn.textContent=saved?'✓ Remove from Watchlist':'＋ Add to Watchlist';
    favBtn.className=saved?'action-btn outline':'action-btn';
  }
  function toggleFavorite(movie){
    if(!movie)return;
    const items=readWatchlist(),index=items.findIndex(item=>sameWatchlistItem(item,movie));
    if(index>=0)items.splice(index,1);else items.push({...movie});
    saveWatchlist(items);renderFavorites();updateFeaturedWatchlistButton(movie);
    if(currentMovie&&sameWatchlistItem(currentMovie,movie))updateDetailWatchlistButton();
    window.showToast?.(index>=0?'Removed from Watchlist':'Added to Watchlist');
  }

  // Movie cards
  function makePosterCard(movie) {
    const card = document.createElement('div');
    card.className = 'poster-card';

    const image = document.createElement('img');
    image.loading = 'lazy';
    image.src =
      movie.poster ||
      'https://placehold.co/300x450/171717/ffffff?text=No+Poster';
    image.alt = movie.title;

    const title = document.createElement('div');
    title.className = 'pc-title';
    title.textContent = movie.title;

    card.appendChild(image);
    card.appendChild(title);
    card.onclick = () => openMovie(movie);

    return card;
  }

  function renderRow(containerId, movies) {
    const element = document.getElementById(containerId);
    element.innerHTML = '';
    element.dataset.rendering = containerId === 'row-trending' ? 'true' : 'false';

    if (!movies || !movies.length) {
      element.innerHTML =
        '<p style="color:#666;font-size:0.8rem;padding:8px 0">No movies found</p>';
      return;
    }

    movies.forEach((movie,index) => {
      const card=makePosterCard(movie);
      if(containerId==='row-trending'){
        card.classList.add('ranked-poster');
        const rank=document.createElement('span');rank.className='poster-rank';rank.textContent=String(index+1);
        const rating=document.createElement('span');rating.className='poster-rating';rating.textContent='★ '+(movie.rating||'NR');
        const quality=document.createElement('span');quality.className='poster-quality';quality.textContent='HD';
        const quick=document.createElement('button');quick.type='button';quick.className='poster-quick-play';quick.textContent='▶';quick.setAttribute('aria-label','Open '+movie.title);
        quick.addEventListener('click',event=>{event.stopPropagation();openMovie(movie);});
        card.insertBefore(rank,card.firstChild);card.append(rating,quality,quick);
      }
      element.appendChild(card);
    });
  }


  function renderSkeletons(containerId, count = 5) {
    const element = document.getElementById(containerId);
    element.innerHTML = '';

    for (let i = 0; i < count; i++) {
      const skeleton = document.createElement('div');
      skeleton.className = 'skeleton';
      element.appendChild(skeleton);
    }
  }

  let heroPool = [];
  let heroShownIds = new Set();
  let heroTimer = null;
  let heroIndex = 0;
  let heroTouchStartX = null;

  function pickNextUnshownHero() {
    if (!heroPool.length) return null;
    let remaining = heroPool.filter(item => !heroShownIds.has(`${item.mediaType}:${item.id}`));
    if (!remaining.length) {
      heroShownIds.clear();
      remaining = heroPool.slice();
    }
    const next = remaining[Math.floor(Math.random() * remaining.length)];
    heroShownIds.add(`${next.mediaType}:${next.id}`);
    return next;
  }

  function showHeroTitle(movie, index = 0) {
    if (!movie) return;
    const hero = document.getElementById('featuredHero');
    const heroTitle = document.getElementById('featuredTitle');
    const heroMeta = document.getElementById('featuredMeta');
    const heroDesc = document.getElementById('featuredDesc');
    const heroPlay = document.getElementById('featuredPlayBtn');
    const dots = [...hero.querySelectorAll('.featured-dots i')];
    const watchlistButton = document.getElementById('featuredWatchlistBtn');
    if (watchlistButton) watchlistButton.onclick = () => toggleFavorite(movie);
    heroIndex = index;
    hero.classList.add('hero-changing');
    window.setTimeout(() => {
      heroTitle.textContent = movie.title || 'Discover your next favourite';
      heroMeta.textContent = `${movie.mediaType === 'tv' ? 'SERIES' : 'MOVIE'} · ${movie.year || 'NOW SHOWING'} · ★ ${movie.rating || 'NR'}`;
      heroDesc.textContent = movie.desc || 'A story worth discovering.';
      const backdrop = movie.backdrop || movie.poster;
      if (backdrop) {
        hero.style.backgroundImage = `linear-gradient(90deg,rgba(5,7,12,.98) 0%,rgba(5,7,12,.72) 48%,rgba(5,7,12,.12) 100%),url("${backdrop}")`;
        hero.classList.add('has-image');
      }
      heroPlay.textContent = '▶ Play Now';
      heroPlay.onclick = () => openMovie(movie);
      const watchlistButton=document.getElementById('featuredWatchlistBtn');
      if(watchlistButton)watchlistButton.onclick=()=>toggleFavorite(movie);
      updateFeaturedWatchlistButton(movie);
      dots.forEach((dot, i) => {
        dot.classList.toggle('active', i === index % Math.max(1, dots.length));
      });
      hero.classList.remove('hero-changing');
    }, 150);
  }

  function startHeroSlideshow() {
    if (heroTimer) clearInterval(heroTimer);
    if (heroPool.length < 2) return;
    heroShownIds.clear();
    const first = pickNextUnshownHero();
    showHeroTitle(first, 0);
    heroTimer = setInterval(() => {
      const next = pickNextUnshownHero();
      showHeroTitle(next, heroIndex + 1);
    }, 4600);
  }

  async function loadHome() {
    const rows = await API.getHomeRows();
    const seen = new Set();
    heroPool = [ ...(rows.trending || []), ...(rows.topRated || []), ...(rows.upcoming || []), ...(rows.tv || []), ...(rows.documentaries || []) ]
      .filter(movie => {
        const key = `${movie.mediaType}:${movie.id}`;
        if (!movie.backdrop || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    startHeroSlideshow();
    const hero = document.getElementById('featuredHero');
    let touchStart = null;
    hero.addEventListener('touchstart', event => { touchStart = event.changedTouches[0]?.clientX ?? null; }, {passive:true});
    hero.addEventListener('touchend', event => {
      if (touchStart === null) return;
      const delta = event.changedTouches[0].clientX - touchStart;
      touchStart = null;
      if (Math.abs(delta) < 45 || heroPool.length < 2) return;
      const next = pickNextUnshownHero();
      showHeroTitle(next, heroIndex + 1);
      if (heroTimer) { clearInterval(heroTimer); heroTimer = setInterval(() => showHeroTitle(pickNextUnshownHero(), heroIndex + 1), 4600); }
    }, {passive:true});
  }

  // Search
  const searchInput = document.getElementById('searchInput');
  const homeSearchOpen = document.getElementById('homeSearchOpen');
  homeSearchOpen?.addEventListener('click', () => {
    showView('search');
    requestAnimationFrame(() => searchInput?.focus());
  });
  const searchResults = document.getElementById('searchResults');
  const searchEmpty = document.getElementById('searchEmpty');
  let searchTimer;

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);

    const query = searchInput.value.trim();

    if (!query) {
      searchResults.innerHTML = '';
      searchEmpty.classList.remove('hidden');
      return;
    }

    searchEmpty.classList.add('hidden');
    searchTimer = setTimeout(runSearch, 450);
  });

  let searchPage = 1;
  let searchTotalPages = 1;

  async function runSearch(append = false) {
    const query = searchInput.value.trim();
    if (!query) return;

    if (!append) {
      searchPage = 1;
      searchResults.innerHTML = '';
    }

    searchEmpty.classList.add('hidden');

    try {
      const data = await API.search(query, searchPage);
      searchTotalPages = data.totalPages;

      if (!append) searchResults.innerHTML = '';

      data.results.forEach(movie =>
        searchResults.appendChild(makePosterCard(movie))
      );

      if (!data.results.length && !append) {
        searchEmpty.textContent = 'No matching titles found';
        searchEmpty.classList.remove('hidden');
      }

      let more = document.getElementById('searchMore');

      if (!more) {
        more = document.createElement('button');
        more.id = 'searchMore';
        more.className = 'action-btn load-more';
        more.textContent = 'Load more results';

        searchResults.after(more);

        more.onclick = async () => {
          if (searchPage < searchTotalPages) {
            searchPage++;
            await runSearch(true);
          }
        };
      }

      more.classList.toggle(
        'hidden',
        searchPage >= searchTotalPages
      );
    } catch (error) {
      searchEmpty.textContent =
        'Could not load catalogue. Check your internet connection and try again.';
      searchEmpty.classList.remove('hidden');
    }
  }

  // Unified category catalogue with compact category dropdown and infinite scrolling.
  const catalogGrid = document.getElementById('catalogGrid');
  const catalogStatus = document.getElementById('catalogStatus');
  const homeCategorySelect = document.getElementById('homeCategorySelect');

  let activeCategory = homeCategorySelect?.value || 'trending';
  let catalogPage = 1;
  let catalogTotalPages = 1;
  let catalogLoading = false;
  let catalogRequestToken = 0;

  async function loadCatalogue(append = true) {
    if (catalogLoading || (append && catalogPage > catalogTotalPages)) return;
    const requestToken = catalogRequestToken;
    const requestedPage = append ? catalogPage : 1;
    catalogLoading = true;
    catalogStatus.textContent = append ? 'Loading more titles…' : 'Loading titles…';

    if (!append) {
      catalogGrid.innerHTML = '';
      catalogPage = 1;
      catalogTotalPages = 1;
    }

    try {
      const data = await API.discoverCategory(activeCategory, requestedPage);
      if (requestToken !== catalogRequestToken) return;

      catalogTotalPages = data.totalPages || 1;
      data.results.forEach(movie => catalogGrid.appendChild(makePosterCard(movie)));
      catalogPage = requestedPage + 1;

      if (!data.results.length || requestedPage >= catalogTotalPages) {
        catalogPage = catalogTotalPages + 1;
        catalogStatus.textContent = 'You have reached the end of this category.';
      } else {
        catalogStatus.textContent = 'Scroll down to discover more.';
      }
    } catch (error) {
      if (requestToken === catalogRequestToken) {
        catalogStatus.textContent = 'Could not load titles. Scroll down to retry.';
      }
    } finally {
      if (requestToken === catalogRequestToken) catalogLoading = false;
    }
  }

  function selectCatalogueCategory(category) {
    activeCategory = category || 'trending';
    catalogRequestToken++;
    catalogLoading = false;
    catalogPage = 1;
    catalogTotalPages = 1;
    loadCatalogue(false);
  }

  homeCategorySelect?.addEventListener('change', () => {
    selectCatalogueCategory(homeCategorySelect.value);
  });

  let catalogueScrollTick = false;
  window.addEventListener('scroll', () => {
    if (catalogueScrollTick || catalogLoading || catalogPage > catalogTotalPages) return;
    if (!document.getElementById('view-home')?.classList.contains('active')) return;
    catalogueScrollTick = true;
    window.requestAnimationFrame(() => {
      catalogueScrollTick = false;
      const nearBottom = window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 700;
      if (nearBottom) loadCatalogue(true);
    });
  }, { passive: true });

  loadCatalogue(false);

  // Favorites
  const favGrid = document.getElementById('favGrid');
  const favEmpty = document.getElementById('favEmpty');

  function renderFavorites() {
    const items=readWatchlist();
    favGrid.innerHTML='';
    if(!items.length){
      favEmpty.textContent='Your Watchlist is empty. Add movies and series using the Watchlist button.';
      favEmpty.classList.remove('hidden');return;
    }
    favEmpty.classList.add('hidden');
    items.forEach(movie=>{
      const card=makePosterCard(movie);
      const remove=document.createElement('button');
      remove.type='button';remove.className='watchlist-remove';remove.textContent='Remove';
      remove.addEventListener('click',event=>{event.stopPropagation();toggleFavorite(movie);});
      card.appendChild(remove);favGrid.appendChild(card);
    });
  }

  // Profile
  const profileForm = document.getElementById('profileForm');
  const profileName = document.getElementById('profileName');
  const profileEmail = document.getElementById('profileEmail');
  const profileDisplayName =
    document.getElementById('profileDisplayName');
  const profileAvatar = document.getElementById('profileAvatar');
  const editProfileBtn =
    document.getElementById('editProfileBtn');
  const profileEditActions =
    document.getElementById('profileEditActions');
  const cancelProfileEdit =
    document.getElementById('cancelProfileEdit');

  function setProfileEditing(editing) {
    profileName.readOnly = !editing;
    profileEmail.readOnly = !editing;
    profileEditActions.classList.toggle('hidden', !editing);
    editProfileBtn.classList.toggle('hidden', editing);

    if (editing) profileName.focus();
  }

  editProfileBtn.addEventListener('click', () =>
    setProfileEditing(true)
  );

  cancelProfileEdit.addEventListener('click', () => {
    renderProfile();
    setProfileEditing(false);
  });

  async function renderProfile() {
    const user = firebaseUser;
    if (!user) return;
    currentProfile = { name:user.displayName||'', email:user.email||'' };
    profileName.value=currentProfile.name; profileEmail.value=currentProfile.email;
    profileDisplayName.textContent=currentProfile.name||'My account';
    profileAvatar.textContent=(currentProfile.name||'N').trim().charAt(0).toUpperCase()||'N';
    setProfileEditing(false);
  }
  profileForm.addEventListener('submit', async event => {
    event.preventDefault();
    const name=profileName.value.trim(), newEmail=profileEmail.value.trim().toLowerCase();
    if(!name || !newEmail) { showToast('Enter your name and email address'); return; }
    if(!firebaseUser) { showToast('Please log in again'); return; }
    try {
      await firebase.updateName(name);
      if(newEmail !== (firebaseUser.email||'').toLowerCase()) {
        await firebase.changeEmail(newEmail);
        showToast('A verification link was sent to your new email. Open it to complete the change.');
      } else showToast('Account details updated');
      firebaseUser=await firebase.refreshUser(); await renderProfile();
    } catch(error) { showToast(error.message||'Could not save profile details'); }
  });

  // Downloads
  function renderDownloads() {
    const downloads = [];
    const count = document.getElementById('downloadCount');
    const list = document.getElementById('downloadsList');

    count.textContent = String(downloads.length);

    if (!downloads.length) {
      list.innerHTML =
        '<div class="downloads-empty">' +
        '<div class="download-empty-icon">⇩</div>' +
        '<h3>No downloads yet</h3>' +
        '<p>Your offline movies will appear here when downloadable, licensed movie sources are connected.</p>' +
        '</div>';
      return;
    }
  }

  renderProfile();

  const logoutBtn = document.getElementById('logoutBtn');

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      if (firebase) await firebase.logout();
      firebaseUser = null;
      currentProfile = null;
      authView.classList.add('active');
      nav.style.display = 'none';
      setAuthMode('login');
      authForm.reset();
      authMessage.textContent = 'You have been logged out.';
      window.scrollTo(0, 0);
    });
  }

  renderDownloads();

  // Movie player
  const videoPlayer = document.getElementById('videoPlayer');
  const playerStatus = document.getElementById('playerStatus');
  const detailTitle = document.getElementById('detailTitle');
  const detailMeta = document.getElementById('detailMeta');
  const detailDesc = document.getElementById('detailDesc');
  const favBtn = document.getElementById('favBtn');
  const backBtn = document.getElementById('backBtn');
  const watchNowBtn = document.getElementById('watchNowBtn');
  const playerWrap = document.querySelector('.player-wrap');
  const playerFullscreenExit = document.getElementById('playerFullscreenExit');
  const returnLandscapeBtn = document.getElementById('returnLandscapeBtn');

  function setPlayerFullscreen(active) {
    document.body.classList.toggle('player-fullscreen', Boolean(active));
    try {
      if (window.NetLabanNative && typeof window.NetLabanNative.setPlayerFullscreen === 'function') {
        window.NetLabanNative.setPlayerFullscreen(Boolean(active));
      } else if (active) {
        // Fullscreen the persistent player container, not only the video frame.
        // The Exit button is a sibling of .player-wrap and must remain visible.
        const fullscreenTarget = document.getElementById('persistentPlayer') || playerWrap;
        if (fullscreenTarget?.requestFullscreen) {
          fullscreenTarget.requestFullscreen().then(() => {
            try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (_) {}
          }).catch(error => {
            console.warn('[NetLaban] Fullscreen request failed:', error);
            document.body.classList.remove('player-fullscreen');
          });
        }
      } else {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        try { screen.orientation?.unlock?.(); } catch (_) {}
      }
    } catch (_) {}
  }

  // Leaving immersive mode must never unload the movie or change its position.
  playerFullscreenExit?.addEventListener('click', () => {
    setPlayerFullscreen(false);
    showView('player');
  });

  returnLandscapeBtn?.addEventListener('click', () => {
    if (views.player.classList.contains('active')) setPlayerFullscreen(true);
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && !window.NetLabanNative) {
      document.body.classList.remove('player-fullscreen');
    }
  });
  const similarTitles = document.getElementById('similarTitles');
  const seriesEpisodesSection = document.getElementById('seriesEpisodesSection');
  const seasonSelect = document.getElementById('seasonSelect');
  const episodeList = document.getElementById('episodeList');
  const seriesEpisodeStatus = document.getElementById('seriesEpisodeStatus');
  const reviewForm = document.getElementById('reviewForm');
  const reviewText = document.getElementById('reviewText');
  const reviewSubmit = document.getElementById('reviewSubmit');
  const reviewStatus = document.getElementById('reviewStatus');
  const reviewList = document.getElementById('reviewList');

  // Match the known-working FreeStream embed configuration.
  if (typeof window.IframeShield !== 'undefined') {
    window.IframeShield.allowDomain('api.codespecters.com');
    window.IframeShield.allowDomain('image.tmdb.org');
    window.IframeShield.allowDomain('api.themoviedb.org');
  }

  // Use the same persistent, statically-declared iframe pattern as the
  // known-working FreeStream page. The iframe itself is never recreated.
  const nexStreamFrame = document.getElementById('nexStreamFrame');
  nexStreamFrame.src = 'about:blank';

  const NEXSTREAM_API_KEY =
    'nx_54a5057e383853c9f8d5e78702195590';

  let currentMovie = null;
  // Invalidates pending catalogue/trailer requests when the viewer explicitly starts playback.
  let playerActionVersion = 0;
  let muxHls = null;
  let nexStreamActive = false;
  let nexStreamLoadTimer = null;
  let returnedFromExternalPage = false;

  let selectedSeasonNumber = 1;
  let selectedEpisodeNumber = 1;
  let continueItems = [];
  let pendingResumeTime = 0;
  const continueSection = document.getElementById('continueWatchingSection');
  const continueList = document.getElementById('continueWatchingList');
  const continueModal = document.getElementById('continueModal');
  const continueModalGrid = document.getElementById('continueModalGrid');
  const continueSeeAll = document.getElementById('continueSeeAll');
  const continueModalClose = document.getElementById('continueModalClose');

  function continueStorageKey() {
    return 'netlaban_continue_v2:' + (firebaseUser?.uid || 'guest');
  }

  function saveContinueItems() {
    try { localStorage.setItem(continueStorageKey(), JSON.stringify(continueItems)); }
    catch (error) { console.warn('[NetLaban] Could not save Continue Watching:', error); }
  }

  function loadContinueItems() {
    try {
      const saved = JSON.parse(localStorage.getItem(continueStorageKey()) || '[]');
      continueItems = Array.isArray(saved) ? saved.filter(item => item && item.id && item.title) : [];
    } catch (_) { continueItems = []; }
    renderContinueWatching();
  }

  function addContinueItem(movie, currentTime = 0, duration = 0, season = selectedSeasonNumber, episode = selectedEpisodeNumber, progressKnown = false) {
    if (!movie || !movie.id) return null;
    const mediaType = movie.mediaType === 'tv' ? 'tv' : 'movie';
    const key = String(movie.id) + ':' + mediaType + (mediaType === 'tv' ? ':' + season + ':' + episode : '');
    let item = continueItems.find(entry => entry.key === key);
    if (!item) {
      item = {
        key, id: movie.id, mediaType, title: movie.title || 'Untitled',
        poster: movie.poster || movie.backdrop || '',
        backdrop: movie.backdrop || movie.poster || '',
        year: movie.year || '', rating: movie.rating || '',
        desc: movie.desc || '', source: movie.source || '',
        playbackId: movie.playbackId || '',
        season: mediaType === 'tv' ? Number(season) || 1 : 0,
        episode: mediaType === 'tv' ? Number(episode) || 1 : 0,
        currentTime: 0, duration: 0, progress: 0,
        progressKnown: false, updatedAt: Date.now()
      };
      continueItems.unshift(item);
    }
    item.title = movie.title || item.title;
    item.poster = movie.poster || item.poster;
    item.backdrop = movie.backdrop || item.backdrop;
    item.source = movie.source || item.source;
    item.playbackId = movie.playbackId || item.playbackId;
    if (progressKnown && Number.isFinite(duration) && duration > 0) {
      const nextTime = Math.max(0, Number(currentTime) || 0);
      const nextProgress = Math.max(0, Math.min(100, nextTime / duration * 100));
      if (item.progressKnown && Math.abs((item.progress || 0) - nextProgress) < 2 && Date.now() - (item.updatedAt || 0) < 10000) return item;
      item.currentTime = nextTime;
      item.duration = duration;
      item.progress = nextProgress;
      item.progressKnown = true;
      if (item.progress >= 95) {
        continueItems = continueItems.filter(entry => entry.key !== key);
        saveContinueItems();
        renderContinueWatching();
        return null;
      }
    }
    item.updatedAt = Date.now();
    continueItems.sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0));
    continueItems = continueItems.slice(0, 30);
    saveContinueItems();
    renderContinueWatching();
    return item;
  }

  function makeContinueCard(item) {
    const card = document.createElement('article');
    card.className = 'continue-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', 'Continue ' + item.title);
    const image = document.createElement('img');
    image.loading = 'lazy';
    image.src = item.backdrop || item.poster || 'https://placehold.co/480x270/171717/ffffff?text=NetLaban';
    image.alt = item.title;
    const shade = document.createElement('div');
    shade.className = 'continue-card-shade';
    const copy = document.createElement('div');
    copy.className = 'continue-card-copy';
    const title = document.createElement('strong');
    title.textContent = item.title;
    const meta = document.createElement('small');
    if (item.mediaType === 'tv') {
      meta.textContent = 'Series · S' + (item.season || 1) + ' E' + (item.episode || 1);
    } else if (item.progressKnown) {
      meta.textContent = 'Movie · ' + Math.floor(item.progress) + '% watched';
    } else {
      meta.textContent = 'Movie · Started';
    }
    copy.append(title, meta);
    if (item.progressKnown) {
      const track = document.createElement('div');
      track.className = 'continue-progress';
      const fill = document.createElement('i');
      fill.style.width = Math.max(0, Math.min(100, item.progress)) + '%';
      track.appendChild(fill);
      copy.appendChild(track);
    }
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'continue-card-play';
    play.textContent = '▶';
    play.setAttribute('aria-label', 'Continue ' + item.title);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'continue-card-remove';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove ' + item.title + ' from Continue Watching');
    const resume = () => {
      if (continueModal) continueModal.classList.add('hidden');
      const saved = { ...item };
      pendingResumeTime = saved.progressKnown ? saved.currentTime || 0 : 0;
      openMovie(saved, saved);
    };
    card.addEventListener('click', event => {
      if (event.target === remove) return;
      resume();
    });
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); resume(); }
    });
    remove.addEventListener('click', event => {
      event.stopPropagation();
      continueItems = continueItems.filter(entry => entry.key !== item.key);
      saveContinueItems();
      renderContinueWatching();
    });
    card.append(image, shade, copy, play, remove);
    return card;
  }

  function renderContinueWatching() {
    if (!continueSection || !continueList) return;
    continueList.innerHTML = '';
    if (!continueItems.length) {
      continueSection.classList.add('hidden');
      if (continueModalGrid) continueModalGrid.innerHTML = '';
      return;
    }
    continueSection.classList.remove('hidden');
    continueItems.forEach(item => continueList.appendChild(makeContinueCard(item)));
    if (continueModalGrid) {
      continueModalGrid.innerHTML = '';
      continueItems.forEach(item => continueModalGrid.appendChild(makeContinueCard(item)));
    }
  }

  continueSeeAll?.addEventListener('click', () => continueModal?.classList.remove('hidden'));
  continueModalClose?.addEventListener('click', () => continueModal?.classList.add('hidden'));
  continueModal?.addEventListener('click', event => {
    if (event.target === continueModal) continueModal.classList.add('hidden');
  });
  loadContinueItems();

  function setNativePipEligible(active) {
    try {
      if (window.NetLabanNative && typeof window.NetLabanNative.setPipEligible === 'function') {
        window.NetLabanNative.setPipEligible(Boolean(active));
      }
    } catch (_) {}
  }

  function handleAppReturn() {
    if (
      !nexStreamActive ||
      !currentMovie ||
      !nexStreamFrame.src ||
      nexStreamFrame.src === 'about:blank'
    ) return;

    if (returnedFromExternalPage) {
      playerStatus.textContent =
        'Welcome back. Your NexStream player is still connected; use its play button if playback paused.';
      returnedFromExternalPage = false;
    }

    try {
      nexStreamFrame.contentWindow &&
        nexStreamFrame.contentWindow.focus();
    } catch (_) {
      // Cross-origin focus may be restricted.
    }
  }

  // One persistent player node; media elements are never reparented.
  const persistentPlayer=document.getElementById('persistentPlayer'),playerSlot=document.getElementById('playerSlot');
  const persistentMiniTitle=document.getElementById('persistentMiniTitle'),persistentMiniSubtitle=document.getElementById('persistentMiniSubtitle');
  const persistentProgress=document.getElementById('persistentProgress'),persistentPlayPause=document.getElementById('persistentPlayPause'),persistentClose=document.getElementById('persistentClose');
  let playerIsMinimized=false,miniDrag=null,miniPosition=null;
  function syncPersistentPlayerFullPosition(){if(!persistentPlayer.classList.contains('mode-full'))return;const r=playerSlot.getBoundingClientRect();Object.assign(persistentPlayer.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});}
  function clampPersistentPosition(left,top){const r=persistentPlayer.getBoundingClientRect();return{left:Math.max(8,Math.min(left,innerWidth-r.width-8)),top:Math.max(8,Math.min(top,innerHeight-r.height-8))};}
  function applyPersistentMiniPosition(position){persistentPlayer.style.right='auto';persistentPlayer.style.bottom='auto';persistentPlayer.style.left=position.left+'px';persistentPlayer.style.top=position.top+'px';}
  function setPersistentPlayerMode(mode){
    if(!currentMovie)return;persistentPlayer.classList.remove('player-hidden');
    if(mode==='mini'){persistentPlayer.classList.remove('mode-full');persistentPlayer.classList.add('mode-mini');playerIsMinimized=true;persistentMiniTitle.textContent=currentMovie.title||'Now playing';persistentMiniSubtitle.textContent=currentMovie.mediaType==='tv'?'Series · Continue watching':'Movie · Continue watching';persistentPlayer.style.left='';persistentPlayer.style.top='';persistentPlayer.style.width='';persistentPlayer.style.height='';if(miniPosition){const p=clampPersistentPosition(miniPosition.left,miniPosition.top);applyPersistentMiniPosition(p);}}
    else{persistentPlayer.classList.remove('mode-mini');persistentPlayer.classList.add('mode-full');playerIsMinimized=false;persistentPlayer.style.left='';persistentPlayer.style.top='';persistentPlayer.style.width='';persistentPlayer.style.height='';requestAnimationFrame(syncPersistentPlayerFullPosition);}
  }
  function closePlayer(){if(reviewChannel){reviewChannel();reviewChannel=null;}clearPlayerSource();persistentPlayer.classList.remove('mode-mini','mode-full');persistentPlayer.classList.add('player-hidden');playerIsMinimized=false;miniPosition=null;currentMovie=null;showView('home');}
  persistentPlayer.classList.add('player-hidden');persistentPlayer.classList.add('mode-full');
  window.addEventListener('resize',()=>{if(playerIsMinimized){const p=clampPersistentPosition(miniPosition?.left??innerWidth-persistentPlayer.offsetWidth-12,miniPosition?.top??innerHeight-persistentPlayer.offsetHeight-92);miniPosition=p;applyPersistentMiniPosition(p);}else syncPersistentPlayerFullPosition();});
  window.addEventListener('scroll',syncPersistentPlayerFullPosition,true);
  persistentPlayPause.addEventListener('click',e=>{e.stopPropagation();if(nexStreamActive){showView('player');return;}if(videoPlayer.paused)videoPlayer.play().catch(()=>{});else videoPlayer.pause();});
  persistentClose.addEventListener('click',e=>{e.stopPropagation();closePlayer();});
  function beginPersistentDrag(e){if(!playerIsMinimized||e.button>0||e.target.closest('button'))return;const r=persistentPlayer.getBoundingClientRect();miniDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};persistentPlayer.setPointerCapture?.(e.pointerId);e.preventDefault();}
  function movePersistentDrag(e){if(!miniDrag||e.pointerId!==miniDrag.id)return;const dx=e.clientX-miniDrag.x,dy=e.clientY-miniDrag.y;if(!miniDrag.moved&&Math.hypot(dx,dy)>6)miniDrag.moved=true;if(miniDrag.moved){const p=clampPersistentPosition(miniDrag.left+dx,miniDrag.top+dy);miniPosition=p;applyPersistentMiniPosition(p);}}
  function endPersistentDrag(e){if(!miniDrag||e.pointerId!==miniDrag.id)return;const dragged=miniDrag.moved;miniDrag=null;if(!dragged)showView('player');}
  persistentPlayer.addEventListener('pointerdown',beginPersistentDrag);persistentPlayer.addEventListener('pointermove',movePersistentDrag);persistentPlayer.addEventListener('pointerup',endPersistentDrag);persistentPlayer.addEventListener('pointercancel',endPersistentDrag);
  videoPlayer.addEventListener('play',()=>{persistentPlayPause.textContent='Ⅱ';persistentPlayPause.setAttribute('aria-label','Pause playback');if(currentMovie)addContinueItem(currentMovie,videoPlayer.currentTime||0,videoPlayer.duration||0,selectedSeasonNumber,selectedEpisodeNumber,Number.isFinite(videoPlayer.duration)&&videoPlayer.duration>0);});
  videoPlayer.addEventListener('pause',()=>{persistentPlayPause.textContent='▶';persistentPlayPause.setAttribute('aria-label','Resume playback');});
  videoPlayer.addEventListener('timeupdate',()=>{const d=videoPlayer.duration,p=Number.isFinite(d)&&d>0?videoPlayer.currentTime/d*100:0;persistentProgress.style.width=Math.max(0,Math.min(100,p))+'%';if(currentMovie&&Number.isFinite(d)&&d>0)addContinueItem(currentMovie,videoPlayer.currentTime,d,selectedSeasonNumber,selectedEpisodeNumber,true);});
  window.netlabanHandleAndroidBack=()=>{if(currentMovie&&views.player.classList.contains('active')){showView('home');return true;}return false;};

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && nexStreamActive) {
      returnedFromExternalPage = true;
    } else if (!document.hidden) {
      handleAppReturn();
    }
  });

  window.addEventListener('focus', handleAppReturn);
  window.addEventListener('pageshow', handleAppReturn);

  nexStreamFrame.addEventListener('load', () => {
    // The title was saved on the explicit Watch Now action. Do not reset its
    // progress here: iframe load is not proof of playback progress. 
    if (!nexStreamActive) return;

    if (nexStreamLoadTimer) {
      clearTimeout(nexStreamLoadTimer);
    }

    playerStatus.textContent =
      'Codespecters player page loaded. If the video does not start automatically, use the Play control inside the player.';
  });

  function clearPlayerSource() {
    setNativePipEligible(false);
    nexStreamActive = false;
    returnedFromExternalPage = false;

    if (nexStreamLoadTimer) {
      clearTimeout(nexStreamLoadTimer);
      nexStreamLoadTimer = null;
    }

    videoPlayer.pause();
    nexStreamFrame.src = 'about:blank';
    nexStreamFrame.classList.add('hidden');

    if (muxHls) {
      muxHls.destroy();
      muxHls = null;
    }

    videoPlayer.removeAttribute('src');
    videoPlayer.load();
  }


  async function loadSimilarTitles(movie) {
    similarTitles.innerHTML = '<p class="catalog-note">Finding similar titles…</p>';
    try {
      const data = await API.getSimilar(movie);
      similarTitles.innerHTML = '';
      if (!data.results.length) {
        similarTitles.innerHTML = '<p class="catalog-note">No similar titles found yet.</p>';
        return;
      }
      data.results.slice(0, 12).forEach(item => similarTitles.appendChild(makePosterCard(item)));
    } catch (_) {
      similarTitles.innerHTML = '<p class="catalog-note">Similar titles could not be loaded.</p>';
    }
  }

  async function loadSeasonEpisodes(seasonNumber, preferredEpisode = 1) {
    if (!currentMovie || currentMovie.mediaType !== 'tv') return;
    selectedSeasonNumber = Number(seasonNumber);
    selectedEpisodeNumber = Number(preferredEpisode) || 1;
    seasonSelect.value = String(selectedSeasonNumber);
    watchNowBtn.textContent = `▶ Play S${selectedSeasonNumber} E1`;
    seriesEpisodeStatus.textContent = `Loading season ${selectedSeasonNumber} episodes…`;
    episodeList.innerHTML = '';
    try {
      const episodes = await API.getSeasonEpisodes(currentMovie.id, selectedSeasonNumber);
      if (!currentMovie || currentMovie.mediaType !== 'tv') return;
      episodeList.innerHTML = '';
      if (!episodes.length) {
        seriesEpisodeStatus.textContent = 'No episode list is available for this season.';
        return;
      }
      if (!episodes.some(ep => ep.episodeNumber === selectedEpisodeNumber)) selectedEpisodeNumber = episodes[0].episodeNumber;
      seriesEpisodeStatus.textContent = `${episodes.length} episode${episodes.length === 1 ? '' : 's'} in season ${selectedSeasonNumber}.`;
      episodes.forEach(ep => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'episode-card' + (ep.episodeNumber === selectedEpisodeNumber ? ' active' : '');
        const title = document.createElement('strong');
        title.textContent = `E${ep.episodeNumber}. ${ep.title}`;
        const description = document.createElement('span');
        description.textContent = ep.overview || 'Episode description unavailable.';
        button.append(title, description);
        button.onclick = () => {
          selectedEpisodeNumber = ep.episodeNumber;
          episodeList.querySelectorAll('.episode-card').forEach(el => el.classList.toggle('active', el === button));
          watchNowBtn.textContent = `▶ Play S${selectedSeasonNumber} E${selectedEpisodeNumber}`;
          playerStatus.textContent = `Selected season ${selectedSeasonNumber}, episode ${selectedEpisodeNumber}. Press play to open the episode.`;
        };
        episodeList.appendChild(button);
      });
    } catch (error) {
      seriesEpisodeStatus.textContent = 'Could not load this season. Check your connection and try again.';
    }
  }

  seasonSelect.addEventListener('change', () => loadSeasonEpisodes(seasonSelect.value));

  async function loadReviews(movie) {
    const token=++reviewLoadToken;
    if(reviewChannel) { reviewChannel(); reviewChannel=null; }
    reviewList.innerHTML=''; reviewStatus.textContent='Loading community comments…';
    try {
      const posts=await firebase.getReviews(movie.id,movie.mediaType);
      if(token!==reviewLoadToken) return;
      renderReviews(posts);
      reviewStatus.textContent=posts.length?`${posts.length} community post${posts.length===1?'':'s'}.`:'Be the first to share a review.';
      reviewChannel=firebase.watchReviews(movie.id,movie.mediaType,updated=>{
        if(token!==reviewLoadToken) return;
        renderReviews(updated);
        reviewStatus.textContent=updated.length?`${updated.length} community post${updated.length===1?'':'s'}.`:'Be the first to share a review.';
      },()=>{reviewStatus.textContent='Could not refresh community comments.';});
    } catch(error) { reviewStatus.textContent='Community chat could not load. Check Firebase Firestore setup.'; }
  }

  function renderReviews(posts) {
    reviewList.innerHTML = '';
    const roots = posts.filter(post => !post.parent_id);
    const replies = posts.filter(post => post.parent_id);
    if (!roots.length) {
      reviewList.innerHTML = '<p class="catalog-note">No comments yet.</p>';
      return;
    }
    roots.forEach(post => {
      const card = document.createElement('article');
      card.className = 'review-card';
      const heading = document.createElement('div');
      heading.className = 'review-heading';
      const author = document.createElement('strong');
      author.textContent = post.user_name || 'NetLaban viewer';
      const date = document.createElement('time');
      date.textContent = (post.created_at?.toDate ? post.created_at.toDate() : new Date(post.created_at || Date.now())).toLocaleString();
      heading.append(author, date);
      const body = document.createElement('p');
      body.textContent = post.body;
      card.append(heading, body);
      replies.filter(reply => reply.parent_id === post.id).forEach(reply => {
        const replyEl = document.createElement('div');
        replyEl.className = 'review-reply';
        const replyAuthor = document.createElement('strong');
        replyAuthor.textContent = reply.user_name || 'Viewer';
        const replyBody = document.createElement('p');
        replyBody.textContent = reply.body;
        replyEl.append(replyAuthor, replyBody);
        card.appendChild(replyEl);
      });
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'reply-toggle';
      replyBtn.textContent = '↳ Reply';
      replyBtn.onclick = () => {
        if (card.querySelector('.reply-form')) return;
        const form = document.createElement('form');
        form.className = 'reply-form';
        const input = document.createElement('textarea');
        input.rows = 2;
        input.maxLength = 1200;
        input.placeholder = 'Write a reply…';
        input.required = true;
        const send = document.createElement('button');
        send.className = 'action-btn';
        send.type = 'submit';
        send.textContent = 'Send reply';
        form.append(input, send);
        form.onsubmit = event => submitReview(event, input.value, post.id);
        card.appendChild(form);
        input.focus();
      };
      card.appendChild(replyBtn);
      reviewList.appendChild(card);
    });
  }

  async function submitReview(event, body, parentId=null) {
    event.preventDefault();
    const content=String(body||'').trim(); if(!content||!currentMovie) return;
    const user=firebaseUser;
    if(!user) { showToast('Please log in to post.'); return; }
    const button=event.submitter||reviewSubmit; if(button) button.disabled=true;
    try {
      await firebase.addReview({
        movie_id:String(currentMovie.id), media_type:currentMovie.mediaType,
        movie_title:currentMovie.title, user_id:user.uid,
        user_name:user.displayName||currentProfile?.name||'NetLaban viewer',
        body:content, parent_id:parentId||null
      });
      if(!parentId) reviewText.value='';
      showToast(parentId?'Reply posted':'Comment posted');
    } catch(error) { showToast(error.message||'Could not post. Check Firestore rules.'); }
    finally { if(button) button.disabled=false; }
  }

  reviewForm.addEventListener('submit', event => submitReview(event, reviewText.value));

  async function openMovie(movie, resumeItem = null) {
    const openMovieVersion = ++playerActionVersion;
    if(playerIsMinimized)setPersistentPlayerMode('full');
    persistentPlayer.classList.remove('player-hidden');
    currentMovie = movie;
    selectedSeasonNumber = Number(resumeItem?.season) || 1;
    selectedEpisodeNumber = Number(resumeItem?.episode) || 1;
    seriesEpisodesSection.classList.add('hidden');
    seasonSelect.innerHTML = '';
    episodeList.innerHTML = '';
    similarTitles.innerHTML = '';
    clearPlayerSource();

    videoPlayer.classList.add('hidden');
    nexStreamFrame.classList.add('hidden');
    videoPlayer.onerror = null;

    detailTitle.textContent = movie.title;
    detailMeta.textContent =
      movie.source === 'mux'
        ? 'Video stream'
        : 'Loading movie information…';

    detailDesc.textContent =
      movie.desc || 'No description available.';

    updateDetailWatchlistButton();

    const isMuxPlayable =
      movie.source === 'mux' && Boolean(movie.playbackId);

    const isNexStreamEligible =
      movie.source === 'tmdb' &&
      Boolean(movie.id) &&
      (movie.mediaType === 'tv' || movie.mediaType === 'movie');

    const canPlay = isMuxPlayable || isNexStreamEligible;

    watchNowBtn.disabled = !canPlay;
    watchNowBtn.textContent = canPlay
      ? '▶ Watch Now'
      : 'Not available to watch yet';

    playerStatus.textContent = isMuxPlayable
      ? 'Your video is ready. Tap Watch Now to start playback.'
      : isNexStreamEligible
        ? 'Playback is available for this title. Third-party provider availability may vary.'
        : 'This title is listed for discovery. It can play when NetLaban has an authorized video source.';

    showView('player');

    if (movie.source !== 'mux') {
      try {
        const details = await API.getDetails(movie);

        if (openMovieVersion !== playerActionVersion || !currentMovie || currentMovie.id !== movie.id) return;

        currentMovie = { ...movie, ...details };

        const kind =
          movie.mediaType === 'tv' ? 'TV series' : 'Movie';

        const genreText = details.genres?.length
          ? ` · ${details.genres.join(', ')}`
          : '';

        const runtimeText = details.runtime
          ? ` · ${details.runtime} min`
          : '';

        detailMeta.textContent =
          `${details.year || 'Release date unknown'} · ⭐ ${details.rating || 'NR'} · ${kind}${runtimeText}${genreText} · Catalogue listing`;

        detailDesc.textContent =
          [details.tagline, details.desc]
            .filter(Boolean)
            .join('\n\n') || 'No description available.';

        loadSimilarTitles(currentMovie);
        loadReviews(currentMovie);
        if (movie.mediaType === 'tv' && details.seasons?.length) {
          seriesEpisodesSection.classList.remove('hidden');
          details.seasons.forEach(season => {
            const option = document.createElement('option');
            option.value = String(season.season_number);
            option.textContent = season.name || `Season ${season.season_number}`;
            seasonSelect.appendChild(option);
          });
          const defaultSeason = details.seasons.find(season => season.season_number === selectedSeasonNumber) || details.seasons.find(season => season.season_number === 1) || details.seasons[0];
          selectedSeasonNumber = defaultSeason.season_number;
          await loadSeasonEpisodes(selectedSeasonNumber, selectedEpisodeNumber);
          watchNowBtn.textContent = `▶ Play S${selectedSeasonNumber} E1`;
        } else {
          seriesEpisodesSection.classList.add('hidden');
        }
      } catch (error) {
        if (openMovieVersion !== playerActionVersion) return;
        detailMeta.textContent =
          `${movie.year || 'Release date unknown'} · ⭐ ${movie.rating || 'NR'} · ${movie.mediaType === 'tv' ? 'TV series' : 'Movie'} · Catalogue listing`;
        loadSimilarTitles(movie);
        loadReviews(movie);
      }
    }

    // Start only after TV seasons and episode defaults have finished loading.
    // Starting earlier increments playerActionVersion and cancels the details request.
    if (resumeItem && currentMovie && currentMovie.source === 'mux') {
      watchNowBtn.click();
    }

    if (
      isNexStreamEligible &&
      openMovieVersion === playerActionVersion &&
      currentMovie &&
      String(currentMovie.id) === String(movie.id) &&
      currentMovie.mediaType === movie.mediaType
    ) {
      watchNowBtn.click();
    }
  }

  watchNowBtn.addEventListener('click', () => {
    // Give immediate feedback before touching the player. This also makes
    // silent early exits visible instead of leaving the old status on screen.
    playerStatus.textContent = 'Starting playback…';

    const selectedMovie = currentMovie;
    if (!selectedMovie) {
      playerStatus.textContent = 'No movie is selected. Go back and open a title again.';
      return;
    }

    try {
      ++playerActionVersion;
      setPlayerFullscreen(false);
      clearPlayerSource();

      // TMDB catalogue items are playable through the configured embed route.
      // Do not require the optional "source" field: older saved catalogue
      // entries may contain the ID and media type but omit that field.
      const isCatalogueTitle =
        selectedMovie.source !== 'mux' &&
        Boolean(selectedMovie.id) &&
        (selectedMovie.mediaType === 'tv' ||
          selectedMovie.mediaType === 'movie');

      if (isCatalogueTitle) {
        videoPlayer.classList.add('hidden');
        nexStreamFrame.classList.remove('hidden');

        const mediaId = encodeURIComponent(String(selectedMovie.id));
        const embedPath =
          selectedMovie.mediaType === 'tv'
            ? `tv/${mediaId}/${selectedSeasonNumber}/${selectedEpisodeNumber}`
            : `movie/${mediaId}`;

        const requestedSrc =
          `https://api.codespecters.com/embed/${embedPath}?apikey=${encodeURIComponent(NEXSTREAM_API_KEY)}&autoplay=1`;

        playerStatus.textContent =
          selectedMovie.mediaType === 'tv'
            ? `Connecting to Codespecters — season ${selectedSeasonNumber}, episode ${selectedEpisodeNumber}…`
            : 'Connecting to Codespecters…';

        nexStreamActive = true;
        addContinueItem(selectedMovie, 0, 0, selectedSeasonNumber, selectedEpisodeNumber, false);
        setNativePipEligible(true);
        nexStreamFrame.src = requestedSrc;

        nexStreamLoadTimer = setTimeout(() => {
          if (nexStreamActive) {
            playerStatus.textContent =
              'The provider has not confirmed playback. Check title availability and provider access, then use the Play control if it appears.';
          }
        }, 25000);
        return;
      }

      if (selectedMovie.source !== 'mux' || !selectedMovie.playbackId) {
        playerStatus.textContent =
          'This title has no supported playback source. Return to the catalogue and choose a movie or series.';
        return;
      }
      videoPlayer.classList.remove('hidden');
      setNativePipEligible(true);

      const streamUrl =
        `https://stream.mux.com/${encodeURIComponent(selectedMovie.playbackId)}.m3u8`;

      playerStatus.textContent = 'Loading your video…';

      if (window.Hls && window.Hls.isSupported()) {
        muxHls = new window.Hls({ enableWorker: true });
        muxHls.loadSource(streamUrl);
        muxHls.attachMedia(videoPlayer);

        muxHls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          if (pendingResumeTime > 0) { videoPlayer.currentTime = pendingResumeTime; pendingResumeTime = 0; }
          playerStatus.textContent = 'Video is ready. Press play to watch.';
        });

        muxHls.on(window.Hls.Events.ERROR, (_event, data) => {
          if (data && data.fatal) {
            playerStatus.textContent =
              'Video playback failed. Check that the Mux asset is ready and publicly playable.';
          }
        });
      } else if (
        videoPlayer.canPlayType('application/vnd.apple.mpegurl')
      ) {
        videoPlayer.src = streamUrl;
        if (pendingResumeTime > 0) videoPlayer.addEventListener('loadedmetadata', () => { videoPlayer.currentTime = pendingResumeTime; pendingResumeTime = 0; }, { once: true });
        playerStatus.textContent = 'Video is ready. Press play to watch.';
      } else {
        playerStatus.textContent =
          'This browser does not support HLS playback.';
        return;
      }

      videoPlayer.onerror = () => {
        playerStatus.textContent =
          'Video playback failed. Check the Mux asset and playback ID.';
      };
    } catch (error) {
      console.error('[NetLaban] Watch Now failed:', error);
      const reason = error && error.message ? String(error.message) : 'Unknown playback error';
      playerStatus.textContent = 'Playback setup error: ' + reason.slice(0, 160);
    }
  });

  favBtn.onclick=()=>{if(currentMovie)toggleFavorite(currentMovie);};

  backBtn.onclick=()=>{if(reviewChannel){reviewChannel();reviewChannel=null;}showView('home');};

  // Native player adjustments: system media volume and per-window screen brightness.
  const volumeControl=document.getElementById('playerVolume');
  const brightnessControl=document.getElementById('playerBrightness');
  const volumeValue=document.getElementById('playerVolumeValue');
  const brightnessValue=document.getElementById('playerBrightnessValue');
  if(volumeControl){
    try{
      const v=window.NetLabanNative?.getMusicVolume?.(),m=window.NetLabanNative?.getMusicVolumeMax?.()||15;
      if(Number.isFinite(v))volumeControl.value=String(Math.round(v/m*100));
    }catch(_){}
    const applyVolume=()=>{
      const p=Number(volumeControl.value);
      if(volumeValue)volumeValue.textContent=p+'%';
      try{if(window.NetLabanNative?.setMusicVolume)window.NetLabanNative.setMusicVolume(p);else videoPlayer.volume=p/100;}
      catch(_){videoPlayer.volume=p/100;}
    };
    volumeControl.addEventListener('input',applyVolume);
    volumeControl.addEventListener('change',applyVolume);
    if(volumeValue)volumeValue.textContent=volumeControl.value+'%';
  }
  if(brightnessControl){
    brightnessControl.addEventListener('input',()=>{
      const p=Number(brightnessControl.value);
      if(brightnessValue)brightnessValue.textContent=p+'%';
      try{if(window.NetLabanNative?.setScreenBrightness)window.NetLabanNative.setScreenBrightness(p/100);}
      catch(_){}
    });
  }

  // Hide all adjustment icons while the movie is playing; briefly reveal them on player interaction.
  const adjustmentLayer=document.querySelector('#persistentPlayer .player-adjustments');
  const playerSurface=document.querySelector('#persistentPlayer .player-wrap');
  let adjustmentLayerTimer=null;
  const showAdjustmentLayer=()=>{
    if(!adjustmentLayer||playerIsMinimized)return;
    adjustmentLayer.classList.add('is-visible');
    clearTimeout(adjustmentLayerTimer);
    adjustmentLayerTimer=setTimeout(()=>{
      adjustmentLayer.classList.remove('is-visible');
      adjustmentLayer.querySelectorAll('.player-adjustment').forEach(p=>p.classList.remove('is-open'));
      adjustmentLayer.querySelectorAll('.player-adjustment-toggle').forEach(b=>b.setAttribute('aria-expanded','false'));
    },2600);
  };
  playerSurface?.addEventListener('pointerdown',showAdjustmentLayer,{passive:true});
  playerSurface?.addEventListener('touchstart',showAdjustmentLayer,{passive:true});
  const playerModeObserver=new MutationObserver(()=>{
    const player=document.getElementById('persistentPlayer');
    if(player?.classList.contains('mode-full')&&!player.classList.contains('player-hidden'))showAdjustmentLayer();
    else if(player?.classList.contains('mode-mini')){clearTimeout(adjustmentLayerTimer);adjustmentLayer?.classList.remove('is-visible');}
  });
  const playerElement=document.getElementById('persistentPlayer');
  if(playerElement){playerModeObserver.observe(playerElement,{attributes:true,attributeFilter:['class']});if(playerElement.classList.contains('mode-full')&&!playerElement.classList.contains('player-hidden'))showAdjustmentLayer();}

  // Side controls stay as small icons and expand only while being used.
  const adjustmentPairs=[
    [document.getElementById('volumeAdjustment'),document.getElementById('volumeAdjustmentToggle'),volumeControl],
    [document.getElementById('brightnessAdjustment'),document.getElementById('brightnessAdjustmentToggle'),brightnessControl]
  ];
  adjustmentPairs.forEach(([panel,toggle,slider])=>{
    if(!panel||!toggle)return;
    let hideTimer=null;
    const close=()=>{
      panel.classList.remove('is-open');
      toggle.setAttribute('aria-expanded','false');
    };
    const scheduleClose=()=>{
      clearTimeout(hideTimer);
      hideTimer=setTimeout(close,2600);
    };
    toggle.addEventListener('click',()=>{
      showAdjustmentLayer();
      const opening=!panel.classList.contains('is-open');
      adjustmentPairs.forEach(([other,otherToggle])=>{
        if(other!==panel&&other){other.classList.remove('is-open');otherToggle?.setAttribute('aria-expanded','false');}
      });
      clearTimeout(hideTimer);
      panel.classList.toggle('is-open',opening);
      toggle.setAttribute('aria-expanded',String(opening));
      if(opening)scheduleClose();
    });
    if(slider){
      ['input','pointerdown','touchstart'].forEach(evt=>slider.addEventListener(evt,()=>{
        showAdjustmentLayer();
        clearTimeout(hideTimer);
        panel.classList.add('is-open');
        toggle.setAttribute('aria-expanded','true');
      },{passive:true}));
      ['change','pointerup','touchend','blur'].forEach(evt=>slider.addEventListener(evt,scheduleClose));
    }
    panel.addEventListener('pointerenter',()=>clearTimeout(hideTimer));
    panel.addEventListener('pointerleave',scheduleClose);
  });

  // Initialize
  renderFavorites();
  loadHome();
})();
