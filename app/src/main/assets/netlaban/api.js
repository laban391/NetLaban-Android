// NetLaban catalogue: TMDB supplies movie and TV metadata only. Actual playback
// is connected separately to explicitly authorized video assets.
const API = (() => {
  const TMDB_KEY = 'bc0ff32c32895dd9b6b919ef6789e4a7';
  const BASE = 'https://api.themoviedb.org/3';
  const IMG = 'https://image.tmdb.org/t/p/w500';
  const BACKDROP = 'https://image.tmdb.org/t/p/w1280';
  const genres = [
    {id:28,name:'Action'},{id:12,name:'Adventure'},{id:16,name:'Animation'},{id:35,name:'Comedy'},
    {id:80,name:'Crime'},{id:99,name:'Documentary'},{id:18,name:'Drama'},{id:10751,name:'Family'},
    {id:14,name:'Fantasy'},{id:36,name:'History'},{id:27,name:'Horror'},{id:10402,name:'Music'},
    {id:9648,name:'Mystery'},{id:10749,name:'Romance'},{id:878,name:'Sci-Fi'},{id:10770,name:'TV Movie'},
    {id:53,name:'Thriller'},{id:10752,name:'War'},{id:37,name:'Western'}
  ];
  function normalize(m) {
    return {id:m.id,title:m.title || m.name || 'Untitled',year:(m.release_date || m.first_air_date || '').slice(0,4),
      poster:m.poster_path ? IMG+m.poster_path : '', backdrop:m.backdrop_path ? BACKDROP+m.backdrop_path : '',
      desc:m.overview || 'No description available.',rating:m.vote_average ? m.vote_average.toFixed(1) : 'NR',
      mediaType:m.media_type || 'movie', popularity:m.popularity || 0, source:'tmdb'};
  }
  async function request(path, params={}) {
    const url = new URL(BASE + path);
    url.searchParams.set('api_key', TMDB_KEY);
    url.searchParams.set('language','en-US');
    Object.entries(params).forEach(([k,v]) => { if(v !== undefined && v !== null && v !== '') url.searchParams.set(k,v); });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Catalogue request failed (${res.status})`);
    return res.json();
  }
  async function list(path, page=1, params={}) {
    const data = await request(path,{...params,page});
    const inferredType = path.includes('/tv') ? 'tv' : 'movie';
    return {results:(data.results||[]).map(item => normalize({...item,media_type:item.media_type || inferredType})).filter(m=>m.poster),page:data.page||page,totalPages:data.total_pages||1,totalResults:data.total_results||0};
  }
  async function getHomeRows() {
    const [trending,topRated,upcoming,african,tv,documentaries] = await Promise.all([
      list('/trending/movie/week'),
      list('/movie/top_rated'),
      list('/movie/upcoming'),
      list('/discover/movie',1,{sort_by:'popularity.desc',include_adult:false,with_origin_country:'NG|ZA|KE|GH'}),
      list('/trending/tv/week'),
      list('/discover/movie',1,{sort_by:'popularity.desc',include_adult:false,with_genres:99})
    ]);
    return {trending:trending.results,topRated:topRated.results,upcoming:upcoming.results,african:african.results,tv:tv.results,documentaries:documentaries.results};
  }
  async function search(query,page=1) {
    const data = await request('/search/multi',{query,page,include_adult:false});
    return {results:(data.results||[]).filter(m=>['movie','tv'].includes(m.media_type)).map(normalize).filter(m=>m.poster),page:data.page||page,totalPages:data.total_pages||1,totalResults:data.total_results||0};
  }
  async function discover(page=1,genreId='') {
    return list('/discover/movie',page,{sort_by:'popularity.desc',include_adult:false,with_genres:genreId});
  }

  const movieGenreIds = {
    action:28, adventure:12, animation:16, comedy:35, crime:80,
    documentary:99, drama:18, family:10751, fantasy:14, history:36,
    horror:27, music:10402, mystery:9648, romance:10749, scifi:878,
    thriller:53, war:10752, western:37
  };
  const tvGenreIds = {
    action:10759, animation:16, comedy:35, crime:80, documentary:99,
    drama:18, family:10751, kids:10762, mystery:9648, news:10763,
    reality:10764, scifi:10765, soap:10766, talk:10767,
    war:10768, western:37
  };

  async function discoverCategory(category='trending',page=1) {
    switch (category) {
      case 'movies':
        return list('/discover/movie',page,{sort_by:'popularity.desc',include_adult:false});
      case 'series':
        return list('/discover/tv',page,{sort_by:'popularity.desc',include_adult:false});
      case 'top-rated':
        return list('/movie/top_rated',page);
      case 'upcoming':
        return list('/movie/upcoming',page);
      case 'african':
        return list('/discover/movie',page,{sort_by:'popularity.desc',include_adult:false,with_origin_country:'NG|ZA|KE|GH|EG'});
      case 'documentaries':
        return list('/discover/movie',page,{sort_by:'popularity.desc',include_adult:false,with_genres:99});
      case 'trending':
        return list('/trending/all/week',page);
      default: {
        if (!category.startsWith('genre-')) return list('/trending/all/week',page);
        const genre = category.slice(6);
        const requests = [];
        if (movieGenreIds[genre]) requests.push(list('/discover/movie',page,{sort_by:'popularity.desc',include_adult:false,with_genres:movieGenreIds[genre]}));
        if (tvGenreIds[genre]) requests.push(list('/discover/tv',page,{sort_by:'popularity.desc',include_adult:false,with_genres:tvGenreIds[genre]}));
        if (!requests.length) return {results:[],page,totalPages:1,totalResults:0};
        const results = await Promise.all(requests);
        const merged = results.flatMap(item=>item.results)
          .sort((a,b)=>(Number(b.popularity)||0)-(Number(a.popularity)||0));
        return {
          results:merged,
          page,
          totalPages:Math.max(...results.map(item=>item.totalPages)),
          totalResults:results.reduce((sum,item)=>sum+item.totalResults,0)
        };
      }
    }
  }


  async function getDetails(movie) {
    const type = movie.mediaType === 'tv' ? 'tv' : 'movie';
    const data = await request(`/${type}/${encodeURIComponent(movie.id)}`);
    return {
      ...movie,
      title: data.title || data.name || movie.title,
      year: (data.release_date || data.first_air_date || movie.year || '').slice(0,4),
      desc: data.overview || movie.desc,
      rating: data.vote_average ? data.vote_average.toFixed(1) : movie.rating,
      genres: (data.genres || []).map(g => g.name),
      genreIds: (data.genres || []).map(g => g.id),
      runtime: data.runtime || (data.episode_run_time || [])[0] || null,
      tagline: data.tagline || '',
      numberOfSeasons: data.number_of_seasons || 0,
      numberOfEpisodes: data.number_of_episodes || 0,
      seasons: (data.seasons || []).filter(season => season.season_number >= 0)
    };
  }

  async function getSimilar(movie, page=1) {
    const type = movie.mediaType === 'tv' ? 'tv' : 'movie';
    const data = await request(`/${type}/${encodeURIComponent(movie.id)}/similar`, {page});
    return {
      results:(data.results||[]).map(item => normalize({...item,media_type:type})).filter(item=>item.poster && String(item.id)!==String(movie.id)),
      totalPages:data.total_pages||1
    };
  }

  async function getSeasonEpisodes(seriesId, seasonNumber) {
    const data = await request(`/tv/${encodeURIComponent(seriesId)}/season/${encodeURIComponent(seasonNumber)}`);
    return (data.episodes || []).map(ep => ({
      id: ep.id,
      episodeNumber: ep.episode_number,
      seasonNumber: ep.season_number,
      title: ep.name || `Episode ${ep.episode_number}`,
      overview: ep.overview || '',
      still: ep.still_path ? `https://image.tmdb.org/t/p/w500${ep.still_path}` : '',
      runtime: ep.runtime || null,
      airDate: ep.air_date || ''
    }));
  }

  return {getHomeRows,search,discover,discoverCategory,getDetails,getSimilar,getSeasonEpisodes,genres};
})();
