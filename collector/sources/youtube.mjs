// Fonte (opcional): visualizações do trailer oficial no YouTube — API oficial, exige chave
// (YOUTUBE_API_KEY, Google Cloud Console → YouTube Data API v3). Cada busca custa 100 unidades
// da cota diária gratuita (10.000), então limite o nº de filmes (padrão: 12).
import { normTitle } from '../lib/titles.mjs';

export async function collectYoutube({ titles, http, env, limit = 12 }) {
  const key = env.YOUTUBE_API_KEY;
  if (!key) throw new Error('defina YOUTUBE_API_KEY para ativar esta fonte');
  const out = new Map();
  for (const t of titles.slice(0, limit)) {
    try {
      const q = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '1', regionCode: 'BR', relevanceLanguage: 'pt', q: `${t.replace(/\(.*?\)/g, '').trim()} trailer oficial`, key });
      const search = await http.json(`https://www.googleapis.com/youtube/v3/search?${q}`);
      const id = search.items?.[0]?.id?.videoId;
      if (!id) continue;
      const stats = await http.json(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: 'statistics', id, key })}`);
      const views = Number(stats.items?.[0]?.statistics?.viewCount ?? 0);
      out.set(normTitle(t), { views, videoId: id });
    } catch (e) {
      console.warn(`  YouTube: falha em "${t}": ${e.message}`);
      if (/403|quota/i.test(e.message)) break;
    }
  }
  return out;
}
