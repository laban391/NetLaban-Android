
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
  let pendingEmailChange = '';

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
    authSubmit.disabled = true;

    const email = authEmail.value.trim().toLowerCase();
    const password = authPassword.value;

    try {
      if (authMode === 'signup') {
        const name = authName.value.trim();

        if (!name) {
          authMessage.textContent = 'Please enter your name.';
          return;
        }

        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } }
        });

        if (error) throw error;

        if (data.session) {
          enterApp({ name, email });
          showToast('Welcome to NetLaban!');
        } else {
          authMessage.textContent =
            'Check your email for the confirmation message, then log in to NetLaban.';
        }
      } else {
        const { data, error } =
          await supabaseClient.auth.signInWithPassword({ email, password });

        if (error) throw error;

        const user = data.user;
        enterApp({
          name: user.user_metadata?.full_name || user.user_metadata?.name || '',
          email: user.email || email
        });
        showToast('Welcome back!');
      }

      authForm.reset();
    } catch (error) {
      authMessage.textContent =
        error.message || 'Could not complete sign-in. Please try again.';
    } finally {
      authSubmit.disabled = false;
    }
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

  supabaseClient.auth.getSession().then(({ data }) => {
    const user = data.session?.user;

    if (user) {
      enterApp({
        name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        email: user.email || ''
      });
    } else {
      authView.classList.add('active');
      nav.style.display = 'none';
    }
  }).catch(() => {
    authView.classList.add('active');
    nav.style.display = 'none';
  });

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      const user = session.user;
      currentProfile = {
        name: user.user_metadata?.full_name || user.user_metadata?.name || '',
        email: user.email || ''
      };
    }
  });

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

  // Mux test video
  const muxTestMovie = {
    id: 'netlaban-mux-test',
    title: 'NetLaban Streaming Test',
    year: '',
    poster: '',
    backdrop: '',
    desc: 'This is the test video uploaded to your Mux account. Use it to verify playback inside NetLaban.',
    rating: '—',
    mediaType: 'video',
    source: 'mux',
    playbackId: 'AYk8LOIxMkTQ52xnbIvSG8w36I5AnABShavDHNAr9Yc'
  };

  function renderMuxTestMovie() {
    const row = document.getElementById('row-mux-test');
    if (row) row.appendChild(makePosterCard(muxTestMovie));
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

  const emailCodePanel = document.createElement('div');
  emailCodePanel.className = 'email-code-panel hidden';
  emailCodePanel.innerHTML =
    '<label for="emailChangeCode">Verification code sent to your new email</label>' +
    '<input id="emailChangeCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="Enter verification code">' +
    '<button id="verifyEmailChangeBtn" class="action-btn" type="button">Verify email</button>' +
    '<p class="profile-help">Your email will update after the code is verified.</p>';

  profileForm.appendChild(emailCodePanel);

  const emailChangeCode =
    emailCodePanel.querySelector('#emailChangeCode');
  const verifyEmailChangeBtn =
    emailCodePanel.querySelector('#verifyEmailChangeBtn');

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
    const { data } = await supabaseClient.auth.getUser();
    const user = data.user;

    if (!user) return;

    currentProfile = {
      name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        '',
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

    if (!name || !newEmail) {
      showToast('Enter your name and email address');
      return;
    }

    const { data: userData, error: userError } =
      await supabaseClient.auth.getUser();

    if (userError || !userData.user) {
      showToast('Please log in again to update your profile');
      return;
    }

    const oldEmail = (userData.user.email || '').toLowerCase();

    try {
      if (newEmail !== oldEmail) {
        const { error } = await supabaseClient.auth.updateUser({
          email: newEmail,
          data: { full_name: name }
        });

        if (error) throw error;

        pendingEmailChange = newEmail;
        emailCodePanel.classList.remove('hidden');
        emailChangeCode.value = '';
        profileEmail.readOnly = true;
        profileName.readOnly = true;
        profileEditActions.classList.add('hidden');
        editProfileBtn.classList.add('hidden');

        showToast('Verification code requested. Check your new email.');
      } else {
        const { error } = await supabaseClient.auth.updateUser({
          data: { full_name: name }
        });

        if (error) throw error;

        await renderProfile();
        showToast('Account details updated');
      }
    } catch (error) {
      showToast(error.message || 'Could not save profile details');
    }
  });

  verifyEmailChangeBtn.addEventListener('click', async () => {
    const token = emailChangeCode.value.trim();

    if (!pendingEmailChange || !token) {
      showToast('Enter the verification code from your email');
      return;
    }

    verifyEmailChangeBtn.disabled = true;

    try {
      const { error } = await supabaseClient.auth.verifyOtp({
        email: pendingEmailChange,
        token,
        type: 'email_change'
      });

      if (error) throw error;

      pendingEmailChange = '';
      emailCodePanel.classList.add('hidden');

      await renderProfile();
      showToast('Email address verified and updated');
    } catch (error) {
      showToast(error.message || 'That verification code could not be confirmed');
    } finally {
      verifyEmailChangeBtn.disabled = false;
    }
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
      await supabaseClient.auth.signOut();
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

  async function openMovie(movie) {
    currentMovie = movie;
    clearPlayerSource();

    videoPlayer.classList.add('hidden');
    nexStreamFrame.classList.add('hidden');
    videoPlayer.onerror = null;

    detailTitle.textContent = movie.title;
    detailMeta.textContent =
      movie.source === 'mux'
        ? 'Mux video stream · Test asset'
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
      ? 'Your Mux test video is ready. Tap Watch Now to start playback.'
      : isNexStreamEligible
        ? 'NexStream playback is available to test for this title. Third-party ads and provider availability may vary.'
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
      } catch (error) {
        detailMeta.textContent =
          `${movie.year || 'Release date unknown'} · ⭐ ${movie.rating || 'NR'} · ${movie.mediaType === 'tv' ? 'TV series' : 'Movie'} · Catalogue listing`;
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
          ? `tv/${mediaId}/1/1`
          : `movie/${mediaId}`;

      const requestedSrc =
        `https://api.codespecters.com/embed/${embedPath}?apikey=${encodeURIComponent(NEXSTREAM_API_KEY)}`;

      playerStatus.textContent =
        currentMovie.mediaType === 'tv'
          ? 'Connecting to NexStream episode 1, season 1… If the provider is slow, give it a moment.'
          : 'Connecting to NexStream… If the provider is slow, give it a moment.';

      nexStreamActive = true;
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
    videoPlayer.classList.remove('hidden');
    showView('home');
  };

  // Initialize
  renderMuxTestMovie();
  loadHome();
})();
