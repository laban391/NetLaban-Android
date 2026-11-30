
// app.js — App Logic & UI
(() => {
  const supabaseClient = window.supabase.createClient(
    window.NETLABAN_SUPABASE_URL,
    window.NETLABAN_SUPABASE_KEY
  );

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
  const nav = document.querySelector('.bottom-nav');

  let authMode = 'login';
  let currentProfile = null;
  let firebaseAuthApi = null;
  let firebaseUser = null;
  const verificationActions = document.getElementById('verificationActions');
  const forgotPasswordLink = document.getElementById('forgotPasswordLink');

  async function ensureCommunitySession() {
    const { data } = await supabaseClient.auth.getSession();
    if (data.session) return data.session.user;
    const { data: anonData, error } = await supabaseClient.auth.signInAnonymously();
    if (error) throw new Error('Community sign-in is unavailable. Enable Anonymous Sign-Ins in Supabase Authentication settings.');
    return anonData.user;
  }

  function showVerificationActions() {
    verificationActions.classList.remove('hidden');
    verificationActions.innerHTML = 'Your email is not verified yet. Open the verification link sent by Firebase, then <button type="button" id="checkVerificationBtn" class="action-btn">I have verified</button> <button type="button" id="resendVerificationBtn" class="action-btn">Resend email</button>';
    document.getElementById('checkVerificationBtn').onclick = async () => {
      try { const user = await firebaseAuthApi.checkVerification(); if (user?.emailVerified) { firebaseUser = user; verificationActions.classList.add('hidden'); await ensureCommunitySession(); enterApp({name:user.displayName || '',email:user.email || ''}); showToast('Email verified. Welcome to NetLaban!'); } else authMessage.textContent = 'Email is still unverified. Please open the link in your inbox.'; }
      catch (e) { authMessage.textContent = e.message || 'Could not check verification.'; }
    };
    document.getElementById('resendVerificationBtn').onclick = async () => {
      try { await firebaseAuthApi.resendVerification(); authMessage.textContent = 'A new verification email has been sent.'; }
      catch (e) { authMessage.textContent = e.message || 'Could not resend verification email.'; }
    };
  }

  function setAuthMode(mode) {
    authMode = mode;
    authTabs.forEach(tab =>
      tab.classList.toggle('active', tab.dataset.authMode === mode)
    );

    const signup = mode === 'signup';
    authNameWrap.classList.toggle('hidden', !signup);
    authName.required = signup;
    authPassword.autocomplete = signup ? 'new-password' : 'current-password';
    authHeading.textContent = signup ? 'Create your account' : 'Welcome back';
    authIntro.textContent = signup
      ? 'Join NetLaban and make your watchlist yours.'
      : 'Log in to continue to NetLaban.';
    authSubmit.textContent = signup ? 'Create account' : 'Log in';
    authMessage.textContent = '';
  }

  function enterApp(profile) {
    currentProfile = {
      name: profile.name || '',
      email: profile.email || ''
    };
    authView.classList.remove('active');
    nav.style.display = 'flex';
    showView('home');
    if (typeof renderProfile === 'function') renderProfile();
  }

  authTabs.forEach(tab =>
    tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode))
  );

  authForm.addEventListener('submit', async event => {
    event.preventDefault();
    authMessage.textContent = '';
    verificationActions.classList.add('hidden');
    authSubmit.disabled = true;
    const email = authEmail.value.trim().toLowerCase();
    const password = authPassword.value;
    try {
      firebaseAuthApi = await window.NETLABAN_FIREBASE_READY;
      if (authMode === 'signup') {
        const name = authName.value.trim();
        if (!name) { authMessage.textContent = 'Please enter your name.'; return; }
        await firebaseAuthApi.createAccount(email, password, name);
        authMessage.textContent = 'Account created. Verify your email using the link sent to your inbox, then log in.';
        setAuthMode('login');
      } else {
        const user = await firebaseAuthApi.login(email, password);
        firebaseUser = user;
        if (!user.emailVerified) {
          authMessage.textContent = 'Please verify your email before entering NetLaban.';
          showVerificationActions();
          return;
        }
        await ensureCommunitySession();
        enterApp({ name: user.displayName || '', email: user.email || email });
        showToast('Welcome back!');
        authForm.reset();
      }
    } catch (error) {
      authMessage.textContent = error.message || 'Could not complete sign-in. Please try again.';
    } finally { authSubmit.disabled = false; }
  });

  if (forgotPasswordLink) forgotPasswordLink.addEventListener('click', async event => {
    event.preventDefault();
    const email = authEmail.value.trim().toLowerCase();
    if (!email) { authMessage.textContent = 'Enter your email address first.'; authEmail.focus(); return; }
    try { firebaseAuthApi = await window.NETLABAN_FIREBASE_READY; await firebaseAuthApi.resetPassword(email); authMessage.textContent = 'Password reset link sent. Check your email.'; }
    catch (error) { authMessage.textContent = error.message || 'Could not send password reset email.'; }
  });

  const views = {
    home: document.getElementById('view-home'),
    search: document.getElementById('view-search'),
    downloads: document.getElementById('view-downloads'),
    favorites: document.getElementById('view-favorites'),
    profile: document.getElementById('view-profile'),
    player: document.getElementById('view-player')
  };

  const navBtns = document.querySelectorAll('.nav-btn');
  nav.style.display = 'none';

  (async () => {
    try {
      firebaseAuthApi = await window.NETLABAN_FIREBASE_READY;
      firebaseAuthApi.onChange(async user => {
        firebaseUser = user || null;
        if (user && user.emailVerified) {
          try { await ensureCommunitySession(); } catch (e) { console.warn(e); }
          enterApp({ name: user.displayName || '', email: user.email || '' });
        } else {
          authView.classList.add('active');
          nav.style.display = 'none';
          if (user && !user.emailVerified) { authMessage.textContent = 'Please verify your email to continue.'; showVerificationActions(); }
        }
      });
    } catch (error) {
      authView.classList.add('active'); nav.style.display = 'none';
      authMessage.textContent = 'Firebase authentication could not load. Check your connection and Firebase configuration.';
    }
  })();

  function showView(name) {
    Object.entries(views).forEach(([key, element]) => {
      element.classList.toggle('active', key === name);
    });

    navBtns.forEach(button =>
      button.classList.toggle('active', button.dataset.route === name)
    );

    window.scrollTo(0, 0);
  }

  navBtns.forEach(button => {
    button.onclick = () => {
      if (views.player.classList.contains('active')) {
        clearPlayerSource();
      }
      showView(button.dataset.route);
    };
  });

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

    if (!movies || !movies.length) {
      element.innerHTML =
        '<p style="color:#666;font-size:0.8rem;padding:8px 0">No movies found</p>';
      return;
    }

    movies.forEach(movie =>
      element.appendChild(makePosterCard(movie))
    );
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

  async function loadHome() {
    [
      'row-trending',
      'row-toprated',
      'row-upcoming',
      'row-african',
      'row-tv',
      'row-documentaries'
    ].forEach(id => renderSkeletons(id));

    const rows = await API.getHomeRows();

    renderRow('row-trending', rows.trending);
    renderRow('row-toprated', rows.topRated);
    renderRow('row-upcoming', rows.upcoming);
    renderRow('row-african', rows.african);
    renderRow('row-tv', rows.tv);
    renderRow('row-documentaries', rows.documentaries);
  }

  // Search
  const searchInput = document.getElementById('searchInput');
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
    searchTimer = setTimeout(runSearch, 500);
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

  // Worldwide catalogue
  const catalogGrid = document.getElementById('catalogGrid');
  const catalogStatus = document.getElementById('catalogStatus');
  const loadMoreBtn = document.getElementById('loadMoreBtn');
  const genreFilters = document.getElementById('genreFilters');

  let catalogPage = 1;
  let catalogTotalPages = 1;
  let activeGenre = '';

  function buildGenreFilters() {
    const allGenres = [
      { id: '', name: 'All movies' },
      ...API.genres
    ];

    allGenres.forEach(genre => {
      const button = document.createElement('button');
      button.className =
        'genre-chip' + (genre.id === '' ? ' active' : '');
      button.textContent = genre.name;
      button.dataset.genre = genre.id;

      button.onclick = () => {
        activeGenre = String(genre.id);
        catalogPage = 1;

        genreFilters.querySelectorAll('.genre-chip').forEach(item => {
          item.classList.toggle('active', item === button);
        });

        loadCatalogue(false);
      };

      genreFilters.appendChild(button);
    });
  }

  async function loadCatalogue(append = true) {
    loadMoreBtn.disabled = true;
    loadMoreBtn.textContent = 'Loading…';
    catalogStatus.textContent =
      'Loading movies from the worldwide catalogue…';

    if (!append) catalogGrid.innerHTML = '';

    try {
      const data = await API.discover(catalogPage, activeGenre);
      catalogTotalPages = data.totalPages;

      data.results.forEach(movie =>
        catalogGrid.appendChild(makePosterCard(movie))
      );

      catalogStatus.textContent =
        `Showing page ${catalogPage} of ${catalogTotalPages}. Catalogue results are supplied by TMDB.`;

      loadMoreBtn.classList.toggle(
        'hidden',
        catalogPage >= catalogTotalPages
      );
    } catch (error) {
      catalogStatus.textContent =
        'Could not load movies. Check your internet connection and try again.';
      loadMoreBtn.classList.remove('hidden');
    } finally {
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Load more movies';
    }
  }

  loadMoreBtn.onclick = () => {
    if (catalogPage < catalogTotalPages) {
      catalogPage++;
      loadCatalogue(true);
    }
  };

  buildGenreFilters();
  loadCatalogue(false);

  // Favorites
  const favGrid = document.getElementById('favGrid');
  const favEmpty = document.getElementById('favEmpty');

  function renderFavorites() {
    const favorites = JSON.parse(
      localStorage.getItem('fs_favs') || '[]'
    );

    favGrid.innerHTML = '';

    if (!favorites.length) {
      favEmpty.classList.remove('hidden');
      return;
    }

    favEmpty.classList.add('hidden');

    favorites.forEach(movie =>
      favGrid.appendChild(makePosterCard(movie))
    );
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

    currentProfile = {
      name: user.displayName || '',
      email: user.email || ''
    };

    profileName.value = currentProfile.name;
    profileEmail.value = currentProfile.email;
    profileDisplayName.textContent =
      currentProfile.name || 'My account';
    profileAvatar.textContent =
      (currentProfile.name || 'N').trim().charAt(0).toUpperCase() || 'N';

    setProfileEditing(false);
  }

  profileForm.addEventListener('submit', async event => {
    event.preventDefault();
    const name = profileName.value.trim();
    const newEmail = profileEmail.value.trim().toLowerCase();
    if (!name || !newEmail) { showToast('Enter your name and email address'); return; }
    try {
      firebaseAuthApi = firebaseAuthApi || await window.NETLABAN_FIREBASE_READY;
      if (!firebaseUser) throw new Error('Please log in again to update your profile.');
      const oldEmail = (firebaseUser.email || '').toLowerCase();
      await firebaseAuthApi.updateName(name);
      if (newEmail !== oldEmail) {
        await firebaseAuthApi.changeEmail(newEmail);
        showToast('Verification link sent to your new email. Your email changes after you confirm it.');
      } else { showToast('Account details updated'); }
      await firebaseAuthApi.checkVerification();
      firebaseUser = firebaseAuthApi.auth.currentUser;
      await renderProfile();
      setProfileEditing(false);
    } catch (error) { showToast(error.message || 'Could not save profile details'); }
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
      if (firebaseAuthApi) await firebaseAuthApi.logout();
      await supabaseClient.auth.signOut();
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

  const nexStreamFrame = document.createElement('iframe');
  nexStreamFrame.className = 'nexstream-frame hidden';
  nexStreamFrame.title = 'Third-party movie player';
  nexStreamFrame.allow =
    'autoplay; fullscreen; picture-in-picture; encrypted-media';
  nexStreamFrame.allowFullscreen = true;
  nexStreamFrame.loading = 'eager';
  nexStreamFrame.referrerPolicy = 'strict-origin-when-cross-origin';

  playerWrap.appendChild(nexStreamFrame);

  const NEXSTREAM_API_KEY =
    'nx_c37e0f54bcf98203abdab2d0f9edbdbe';

  let currentMovie = null;
  let muxHls = null;
  let nexStreamActive = false;
  let nexStreamLoadTimer = null;
  let returnedFromExternalPage = false;
  let selectedSeasonNumber = 1;
  let selectedEpisodeNumber = 1;
  let reviewChannel = null;
  let reviewLoadToken = 0;

  // Native Android Picture-in-Picture support. The bridge is absent in
  // ordinary browsers, so normal web playback remains unaffected.
  function setNativePipEligible(active) {
    try {
      if (window.NetLabanNative &&
          typeof window.NetLabanNative.setPipEligible === 'function') {
        window.NetLabanNative.setPipEligible(Boolean(active));
      }
    } catch (_) {}
  }

  videoPlayer.addEventListener('playing', () => setNativePipEligible(true));
  videoPlayer.addEventListener('pause', () => {
    if (!nexStreamActive) setNativePipEligible(false);
  });
  videoPlayer.addEventListener('ended', () => setNativePipEligible(false));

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

  // NEW: Android Back-button handler.
  // Keeps the NexStream player open instead of navigating away.
  window.netlabanHandleAndroidBack = () => {
    if (
      !nexStreamActive ||
      !views.player.classList.contains('active')
    ) {
      return false;
    }

    returnedFromExternalPage = true;
    handleAppReturn();

    playerStatus.textContent =
      'You are back in NetLaban. If playback paused, press play in the player.';

    return true;
  };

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
    if (!nexStreamActive) return;

    if (nexStreamLoadTimer) {
      clearTimeout(nexStreamLoadTimer);
    }

    playerStatus.textContent =
      'NexStream player loaded. If an advertisement opens, return to NetLaban; playback may resume in the player.';
  });

  function clearPlayerSource() {
    nexStreamActive = false;
    setNativePipEligible(false);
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

  async function loadSeasonEpisodes(seasonNumber) {
    if (!currentMovie || currentMovie.mediaType !== 'tv') return;
    selectedSeasonNumber = Number(seasonNumber);
    selectedEpisodeNumber = 1;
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
    const token = ++reviewLoadToken;
    if (reviewChannel) {
      await supabaseClient.removeChannel(reviewChannel);
      reviewChannel = null;
    }
    reviewList.innerHTML = '';
    reviewStatus.textContent = 'Loading community comments…';
    try {
      const { data, error } = await supabaseClient
        .from('movie_reviews')
        .select('*')
        .eq('movie_id', String(movie.id))
        .eq('media_type', movie.mediaType)
        .order('created_at', { ascending: true });
      if (error) throw error;
      if (token !== reviewLoadToken) return;
      renderReviews(data || []);
      reviewStatus.textContent = data?.length ? `${data.length} community post${data.length === 1 ? '' : 's'}.` : 'Be the first to share a review.';
      reviewChannel = supabaseClient.channel(`reviews-${movie.mediaType}-${movie.id}`)
        .on('postgres_changes', {event:'*',schema:'public',table:'movie_reviews',filter:`movie_id=eq.${movie.id}`}, () => {
          if (currentMovie && String(currentMovie.id) === String(movie.id)) loadReviews(currentMovie);
        }).subscribe();
    } catch (error) {
      reviewStatus.textContent = 'Community chat is not configured yet. Run the Supabase setup SQL included with this project.';
    }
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
      date.textContent = new Date(post.created_at).toLocaleString();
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
    const content = String(body || '').trim();
    if (!content || !currentMovie) return;
    if (!firebaseUser || !firebaseUser.emailVerified) { showToast('Please log in with a verified email to post.'); return; }
    let communityUser;
    try { communityUser = await ensureCommunitySession(); } catch (error) { showToast(error.message); return; }
    const button = event.submitter || reviewSubmit;
    if (button) button.disabled = true;
    try {
      const { error } = await supabaseClient.from('movie_reviews').insert({
        movie_id: String(currentMovie.id),
        media_type: currentMovie.mediaType,
        movie_title: currentMovie.title,
        user_id: communityUser.id,
        user_name: firebaseUser.displayName || currentProfile?.name || 'NetLaban viewer',
        body: content,
        parent_id: parentId
      });
      if (error) throw error;
      if (!parentId) reviewText.value = '';
      await loadReviews(currentMovie);
      showToast(parentId ? 'Reply posted' : 'Comment posted');
    } catch (error) {
      showToast(error.message || 'Could not post. Check community setup.');
    } finally {
      if (button) button.disabled = false;
    }
  }

  reviewForm.addEventListener('submit', event => submitReview(event, reviewText.value));

  async function openMovie(movie) {
    currentMovie = movie;
    selectedSeasonNumber = 1;
    selectedEpisodeNumber = 1;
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

    const favorites = JSON.parse(
      localStorage.getItem('fs_favs') || '[]'
    );

    const isFavorite = favorites.some(
      item => item.id === movie.id && item.source === movie.source
    );

    favBtn.textContent = isFavorite
      ? '💔 Remove Favorite'
      : '❤️ Add to Favorites';

    favBtn.className = isFavorite
      ? 'action-btn outline'
      : 'action-btn';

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

        if (!currentMovie || currentMovie.id !== movie.id) return;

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
          const defaultSeason = details.seasons.find(season => season.season_number === 1) || details.seasons[0];
          selectedSeasonNumber = defaultSeason.season_number;
          await loadSeasonEpisodes(selectedSeasonNumber);
          watchNowBtn.textContent = `▶ Play S${selectedSeasonNumber} E1`;
        } else {
          seriesEpisodesSection.classList.add('hidden');
        }
      } catch (error) {
        detailMeta.textContent =
          `${movie.year || 'Release date unknown'} · ⭐ ${movie.rating || 'NR'} · ${movie.mediaType === 'tv' ? 'TV series' : 'Movie'} · Catalogue listing`;
        loadSimilarTitles(movie);
        loadReviews(movie);
      }
    }
  }

  watchNowBtn.addEventListener('click', () => {
    if (!currentMovie) return;

    clearPlayerSource();

    if (
      currentMovie.source === 'tmdb' &&
      currentMovie.id &&
      (currentMovie.mediaType === 'tv' ||
        currentMovie.mediaType === 'movie')
    ) {
      videoPlayer.classList.add('hidden');
      nexStreamFrame.classList.remove('hidden');

      const mediaId = encodeURIComponent(
        String(currentMovie.id)
      );

      const embedPath =
        currentMovie.mediaType === 'tv'
          ? `tv/${mediaId}/${selectedSeasonNumber}/${selectedEpisodeNumber}`
          : `movie/${mediaId}`;

      const requestedSrc =
        `https://api.codespecters.com/embed/${embedPath}?apikey=${encodeURIComponent(NEXSTREAM_API_KEY)}`;

      playerStatus.textContent =
        currentMovie.mediaType === 'tv'
          ? `Connecting to NexStream season ${selectedSeasonNumber}, episode ${selectedEpisodeNumber}… If the provider is slow, give it a moment.`
          : 'Connecting to NexStream… If the provider is slow, give it a moment.';

      nexStreamActive = true;
      setNativePipEligible(true);
      nexStreamFrame.src = requestedSrc;

      nexStreamLoadTimer = setTimeout(() => {
        if (nexStreamActive) {
          playerStatus.textContent =
            'Still waiting for NexStream. Check your connection; if an advert opened, return here and press play in the player.';
        }
      }, 25000);

      return;
    }

    if (
      currentMovie.source !== 'mux' ||
      !currentMovie.playbackId
    ) return;

    videoPlayer.classList.remove('hidden');

    const streamUrl =
      `https://stream.mux.com/${encodeURIComponent(currentMovie.playbackId)}.m3u8`;

    playerStatus.textContent = 'Loading your video…';

    if (window.Hls && window.Hls.isSupported()) {
      muxHls = new window.Hls({ enableWorker: true });
      muxHls.loadSource(streamUrl);
      muxHls.attachMedia(videoPlayer);

      muxHls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        playerStatus.textContent =
          'Video is ready. Press play to watch.';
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
      playerStatus.textContent =
        'Video is ready. Press play to watch.';
    } else {
      playerStatus.textContent =
        'This browser does not support HLS playback.';
      return;
    }

    videoPlayer.onerror = () => {
      playerStatus.textContent =
        'Video playback failed. Check the Mux asset and playback ID.';
    };
  });

  favBtn.onclick = () => {
    if (!currentMovie) return;

    const favorites = JSON.parse(
      localStorage.getItem('fs_favs') || '[]'
    );

    const index = favorites.findIndex(
      item =>
        item.id === currentMovie.id &&
        item.source === currentMovie.source
    );

    if (index >= 0) {
      favorites.splice(index, 1);
      showToast('Removed from favorites');
      favBtn.textContent = '❤️ Add to Favorites';
      favBtn.className = 'action-btn';
    } else {
      favorites.push(currentMovie);
      showToast('Added to favorites');
      favBtn.textContent = '💔 Remove Favorite';
      favBtn.className = 'action-btn outline';
    }

    localStorage.setItem(
      'fs_favs',
      JSON.stringify(favorites)
    );

    renderFavorites();
  };

  backBtn.onclick = () => {
    clearPlayerSource();
    if (reviewChannel) { supabaseClient.removeChannel(reviewChannel); reviewChannel = null; }
    videoPlayer.classList.remove('hidden');
    showView('home');
  };

  // Initialize
  loadHome();
})();
