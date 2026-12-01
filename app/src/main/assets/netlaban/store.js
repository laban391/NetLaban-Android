// store.js — persistent state via localStorage
const Store = (() => {
  const KEY_FAVS = 'fs_favs';
  const KEY_RESUME = 'fs_resume';

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  // --- Favorites: array of movie ids ---
  function getFavs() { return read(KEY_FAVS, []); }
  function isFav(id) { return getFavs().includes(id); }
  function toggleFav(id) {
    const favs = getFavs();
    const idx = favs.indexOf(id);
    if (idx >= 0) favs.splice(idx, 1);
    else favs.push(id);
    write(KEY_FAVS, favs);
    return idx < 0; // true if now favorite
  }

  // --- Resume times: { movieId: seconds } ---
  function getResume(id) { return read(KEY_RESUME, {})[id] || 0; }
  function setResume(id, seconds) {
    const map = read(KEY_RESUME, {});
    map[id] = Math.floor(seconds);
    write(KEY_RESUME, map);
  }
  function clearResume(id) {
    const map = read(KEY_RESUME, {});
    delete map[id];
    write(KEY_RESUME, map);
  }

  return { getFavs, isFav, toggleFav, getResume, setResume, clearResume };
})();