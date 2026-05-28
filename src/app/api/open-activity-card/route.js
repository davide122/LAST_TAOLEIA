// src/app/api/open-activity-card/route.js

import { NextResponse } from 'next/server';
import pool from '../../../utils/db';
export const runtime = 'nodejs';
const activityCache = new Map();

const STOPWORDS = new Set([
  'il','lo','la','i','gli','le','un','uno','una','di','a','da','in','con','su','per','tra','fra',
  'questo','questa','questi','queste','quello','quella','quelli','quelle','che','chi','cui','come',
  'dove','quando','perche','perché','quale','quali','quanto','quanta','quanti','quante','e','ed','ma','se','o','oppure',
  'nel','nella','nei','nelle','del','della','dei','delle','al','allo','alla','ai','agli','alle','dal','dallo','dalla','dai','dagli','dalle',
  'the','a','an','and','or','but','if','because','as','what','which','this','that','these','those','then','so','than','such',
  'is','are','was','were','be','been','being','have','has','had','having','do','does','did','doing','at','by','with','from','to','into','on','off',
  'about','here','there','when','where','why','how','all','any','each','few','more','most','other','some','no','nor','not','only','own','same','too','very'
]);

const TEXTS = {
  notFound: {
    it: (q) => `Mi spiace, non ho trovato nulla su '${q}'.`,
    en: (q) => `Sorry, I couldn't find anything about '${q}'.`,
    fr: (q) => `Désolé, je n’ai rien trouvé sur '${q}'.`,
    es: (q) => `Lo siento, no encontré nada sobre '${q}'.`,
    de: (q) => `Entschuldigung, ich konnte nichts zu '${q}' finden.`
  },
  resultsTitle: {
    it: (q) => `Risultati per "${q}"`,
    en: (q) => `Results for "${q}"`,
    fr: (q) => `Résultats pour "${q}"`,
    es: (q) => `Resultados para "${q}"`,
    de: (q) => `Ergebnisse für "${q}"`
  },
  tooGeneral: {
    it: (q) => `Richiesta troppo generale: '${q}'.`,
    en: (q) => `Request too general: '${q}'.`,
    fr: (q) => `Demande trop générale : '${q}'.`,
    es: (q) => `Solicitud demasiado general: '${q}'.`,
    de: (q) => `Zu allgemein: '${q}'.`
  },
  ambiguous: {
    it: "Richiesta ambigua.",
    en: "Ambiguous request.",
    fr: "Demande ambiguë.",
    es: "Solicitud ambigua.",
    de: "Mehrdeutige Anfrage."
  },
  clarify: {
    it: (a, b) => (a && b ? `Intendevi '${a}' o '${b}'?` : 'Puoi essere un po’ più specifico?'),
    en: (a, b) => (a && b ? `Did you mean '${a}' or '${b}'?` : 'Could you be a bit more specific?'),
    fr: (a, b) => (a && b ? `Tu voulais dire '${a}' ou '${b}' ?` : 'Peux-tu être un peu plus précis ?'),
    es: (a, b) => (a && b ? `¿Te refieres a '${a}' o '${b}'?` : '¿Puedes ser un poco más específico?'),
    de: (a, b) => (a && b ? `Meinst du '${a}' oder '${b}'?` : 'Kannst du etwas genauer sein?')
  }
};

function stripAccents(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeText(s) {
  return stripAccents(String(s || '')).toLowerCase().trim();
}

function cleanQuery(raw) {
  return String(raw || '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTokens(raw) {
  const q = normalizeText(cleanQuery(raw));
  const tokens = q.split(/[^a-z0-9]+/g).filter(Boolean);
  const filtered = tokens.filter(t => t.length >= 3 && !STOPWORDS.has(t));
  return Array.from(new Set(filtered));
}

function buildPatterns(query, tokens) {
  const patterns = new Set();
  const q = cleanQuery(query);
  if (q) patterns.add(`%${q}%`);
  tokens.forEach(t => patterns.add(`%${t}%`));
  return Array.from(patterns);
}

function stripCommonPrefixes(s) {
  const t = String(s || '').trim();
  return t
    .replace(/^(ristorante|restaurant|hotel|bar|cafe|caffè|cafè|gelateria|lido)\s+/i, '')
    .trim();
}

function isLikelyEntityQuery(cleaned, tokens) {
  if (!cleaned) return false;
  if (cleaned.length > 60) return false;
  if (tokens.length === 0 || tokens.length > 6) return false;
  const lowered = normalizeText(cleaned);
  const verbs = ['parlami', 'dimmi', 'consigliami', 'raccontami', 'tell', 'recommend', 'show', 'open'];
  if (verbs.some(v => lowered.includes(v))) return false;
  return true;
}

function detectTopic(cleaned, tokens, categoryMatch) {
  const n = normalizeText(cleaned);
  const all = new Set([n, ...tokens, normalizeText(categoryMatch?.category), normalizeText(categoryMatch?.display)]);
  const has = (arr) => arr.some(x => all.has(x));
  if (has(['museo', 'musei', 'museum', 'museums', 'galleria', 'gallerie', 'gallery', 'galleries'])) return 'museums';
  if (has(['spiaggia', 'spiagge', 'beach', 'beaches'])) return 'beaches';
  if (has(['siti', 'storici', 'historic', 'history', 'sites', 'site'])) return 'historic_sites';
  return null;
}

async function findCategoryMatch(client, query, tokens, lang) {
  const q = cleanQuery(query);
  const nq = normalizeText(q);
  if (!nq) return null;

  const candidates = [];

  try {
    const { rows } = await client.query(
      `
      SELECT category_name, translated_name
      FROM category_translations
      WHERE language_code = $1 AND lower(translated_name) = $2
      LIMIT 1
      `,
      [lang, nq]
    );
    if (rows[0]) {
      candidates.push({
        category: rows[0].category_name,
        display: rows[0].translated_name,
        score: 100
      });
    }
  } catch (e) {}

  try {
    const { rows } = await client.query(
      `
      SELECT category, keyword
      FROM keywords
      WHERE lower(keyword) = $1
      LIMIT 3
      `,
      [nq]
    );
    rows.forEach(r => {
      candidates.push({ category: r.category, display: r.keyword, score: 95 });
    });
  } catch (e) {}

  try {
    const { rows } = await client.query(
      `
      SELECT k.category, kt.keyword
      FROM keyword_translations kt
      JOIN keywords k ON k.id = kt.keyword_id
      WHERE kt.language_code = $1 AND lower(kt.keyword) = $2
      LIMIT 3
      `,
      [lang, nq]
    );
    rows.forEach(r => {
      candidates.push({ category: r.category, display: r.keyword, score: 95 });
    });
  } catch (e) {}

  if (candidates.length === 0 && tokens.length > 0) {
    try {
      const { rows } = await client.query(
        `
        SELECT category, keyword
        FROM keywords
        WHERE lower(keyword) = ANY($1)
        LIMIT 10
        `,
        [tokens]
      );
      rows.forEach(r => {
        candidates.push({ category: r.category, display: r.keyword, score: 80 });
      });
    } catch (e) {}

    try {
      const { rows } = await client.query(
        `
        SELECT k.category, kt.keyword
        FROM keyword_translations kt
        JOIN keywords k ON k.id = kt.keyword_id
        WHERE kt.language_code = $1 AND lower(kt.keyword) = ANY($2)
        LIMIT 10
        `,
        [lang, tokens]
      );
      rows.forEach(r => {
        candidates.push({ category: r.category, display: r.keyword, score: 80 });
      });
    } catch (e) {}
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  let display = best.display;
  try {
    const { rows } = await client.query(
      `
      SELECT translated_name
      FROM category_translations
      WHERE category_name = $1 AND language_code = $2
      LIMIT 1
      `,
      [best.category, lang]
    );
    if (rows[0]?.translated_name) display = rows[0].translated_name;
  } catch (e) {}

  return { category: best.category, display };
}

function scoreActivity({ name, description, category }, query, tokens, categoryHint) {
  const nQuery = normalizeText(query);
  const nName = normalizeText(name);
  const nDesc = normalizeText(description);
  const nCat = normalizeText(category);
  const nCategoryHint = categoryHint ? normalizeText(categoryHint) : '';

  let score = 0;

  if (nQuery && nName === nQuery) score += 200;
  if (nQuery && nName.startsWith(nQuery)) score += 90;
  if (nQuery && nName.includes(nQuery)) score += 70;
  if (nQuery && nDesc.includes(nQuery)) score += 35;
  if (nQuery && nCat.includes(nQuery)) score += 25;

  const allTokensInName = tokens.length > 0 && tokens.every(t => nName.includes(t));
  if (allTokensInName) score += 45;

  tokens.forEach(t => {
    if (nName.includes(t)) score += 18;
    else if (nDesc.includes(t)) score += 8;
    else if (nCat.includes(t)) score += 10;
  });

  if (nCategoryHint && nCat.includes(nCategoryHint)) score += 12;

  return score;
}

export async function POST(req) {
  try {
    const { query, lang = 'it' } = await req.json();
    const cleaned = cleanQuery(query);
    const tokens = extractTokens(cleaned);
    const normalizedKey = `${normalizeText(cleaned)}_${lang}`;
    const cacheKey = normalizedKey;
    const now = Date.now();
    
    if (activityCache.has(cacheKey)) {
      const { timestamp, data } = activityCache.get(cacheKey);
      if (now - timestamp < 5 * 60_000) {
        return NextResponse.json(data);
      }
    }

    if (!cleaned) {
      return NextResponse.json({
        status: 'not_found',
        query: '',
        message: (TEXTS.notFound[lang] || TEXTS.notFound.it)(''),
        language_code: lang
      });
    }
    
    const client = await pool.connect();
    try {
      const categoryMatch = await findCategoryMatch(client, cleaned, tokens, lang);
      const likelyEntity = isLikelyEntityQuery(cleaned, tokens);
      const topic = detectTopic(cleaned, tokens, categoryMatch);

      const exactCandidates = [];
      const q1 = cleaned;
      const q2 = stripCommonPrefixes(cleaned);
      for (const q of Array.from(new Set([q1, q2])).filter(Boolean)) {
        const { rows } = await client.query(
          `
          SELECT
            a.id,
            COALESCE(t.name, a.name) as name,
            a.email,
            COALESCE(t.menu, a.menu) as menu,
            COALESCE(t.prices, a.prices) as prices,
            a.address,
            a.phone_number,
            a.website,
            COALESCE(t.description, a.description) as description,
            a.category,
            a.google_maps_url,
            COALESCE(t.audio_guide_text, a.audio_guide_text) as audio_guide_text,
            a.updated_at,
            a.offers,
            a.specialties,
            a.proposals,
            a.ticket_info,
            a.opening_hours
          FROM activities a
          LEFT JOIN activity_translations t ON a.id = t.activity_id AND t.language_code = $1
          WHERE lower(COALESCE(t.name, a.name)) = lower($2)
          LIMIT 3
          `,
          [lang, q]
        );
        rows.forEach(r => exactCandidates.push(r));
      }

      if (exactCandidates.length === 1) {
        const activity = exactCandidates[0];
        const { rows: imgRows } = await client.query(
          `
          SELECT
            image_url,
            description,
            is_main
          FROM activity_images
          WHERE activity_id = $1
          ORDER BY is_main DESC, id ASC
          `,
          [activity.id]
        );
        const images = imgRows.map(img => ({
          url: img.image_url,
          alt: img.description,
          main: img.is_main
        }));
        const result = { ...activity, images, language_code: lang };
        activityCache.set(cacheKey, { timestamp: now, data: result });
        return NextResponse.json(result);
      }

      const isShortGenericQuery =
        cleaned.length <= 32 &&
        tokens.length > 0 &&
        tokens.length <= 4 &&
        !/[0-9]/.test(cleaned);

      if (categoryMatch && isShortGenericQuery) {
        const possibleNames = Array.from(new Set([cleaned, categoryMatch.display, categoryMatch.category])).filter(Boolean);
        const { rows } = await client.query(
          `
          SELECT
            a.id,
            COALESCE(t.name, a.name) as name,
            a.email,
            COALESCE(t.menu, a.menu) as menu,
            COALESCE(t.prices, a.prices) as prices,
            a.address,
            a.phone_number,
            a.website,
            COALESCE(t.description, a.description) as description,
            a.category,
            a.google_maps_url,
            COALESCE(t.audio_guide_text, a.audio_guide_text) as audio_guide_text,
            a.updated_at,
            a.offers,
            a.specialties,
            a.proposals,
            a.ticket_info,
            a.opening_hours
          FROM activities a
          LEFT JOIN activity_translations t ON a.id = t.activity_id AND t.language_code = $1
          WHERE lower(COALESCE(t.name, a.name)) = ANY($2)
          LIMIT 2
          `,
          [lang, possibleNames.map(n => n.toLowerCase())]
        );

        if (rows.length === 1) {
          const activity = rows[0];
          const { rows: imgRows } = await client.query(
            `
            SELECT
              image_url,
              description,
              is_main
            FROM activity_images
            WHERE activity_id = $1
            ORDER BY is_main DESC, id ASC
            `,
            [activity.id]
          );
          const images = imgRows.map(img => ({
            url: img.image_url,
            alt: img.description,
            main: img.is_main
          }));
          const result = { ...activity, images, language_code: lang };
          activityCache.set(cacheKey, { timestamp: now, data: result });
          return NextResponse.json(result);
        }

        const payload = {
          status: 'too_general',
          query: cleaned,
          topic,
          category: categoryMatch.category,
          display: categoryMatch.display,
          message: (TEXTS.tooGeneral[lang] || TEXTS.tooGeneral.it)(cleaned),
          language_code: lang
        };
        activityCache.set(cacheKey, { timestamp: now, data: payload });
        return NextResponse.json(payload);
      }

      const patterns = buildPatterns(cleaned, tokens);

      const { rows: candidates } = await client.query(
        `
        SELECT
          a.id,
          COALESCE(t.name, a.name) as name,
          a.email,
          COALESCE(t.menu, a.menu) as menu,
          COALESCE(t.prices, a.prices) as prices,
          a.address,
          a.phone_number,
          a.website,
          COALESCE(t.description, a.description) as description,
          a.category,
          a.google_maps_url,
          COALESCE(t.audio_guide_text, a.audio_guide_text) as audio_guide_text,
          a.updated_at,
          a.offers,
          a.specialties,
          a.proposals,
          a.ticket_info,
          a.opening_hours
        FROM activities a
        LEFT JOIN activity_translations t ON a.id = t.activity_id AND t.language_code = $1
        WHERE
          COALESCE(t.name, a.name) ILIKE ANY($2)
          OR COALESCE(t.description, a.description) ILIKE ANY($2)
          OR COALESCE(a.category, '') ILIKE ANY($2)
          OR COALESCE(a.offers, '') ILIKE ANY($2)
          OR COALESCE(a.specialties, '') ILIKE ANY($2)
          OR COALESCE(a.proposals, '') ILIKE ANY($2)
        LIMIT 30
        `,
        [lang, patterns]
      );

      if (candidates.length === 0) {
        const payload = {
          status: 'not_found',
          query: cleaned,
          topic,
          message: (TEXTS.notFound[lang] || TEXTS.notFound.it)(cleaned),
          language_code: lang
        };
        activityCache.set(cacheKey, { timestamp: now, data: payload });
        return NextResponse.json(payload);
      }

      const scored = candidates
        .map(c => ({
          ...c,
          __score: scoreActivity(
            { name: c.name, description: c.description, category: c.category },
            cleaned,
            tokens,
            categoryMatch?.category || categoryMatch?.display
          )
        }))
        .sort((a, b) => b.__score - a.__score);

      const best = scored[0];
      const second = scored[1];
      const tooAmbiguous = second && best.__score - second.__score < 12;
      const tooWeak = best.__score < (likelyEntity ? 70 : 45);
      const shouldAskClarification = tooWeak || tooAmbiguous;

      if (shouldAskClarification) {
        const a = scored[0]?.name || null;
        const b = scored[1]?.name || null;
        const isGeneric = Boolean(categoryMatch && isShortGenericQuery && !likelyEntity);
        const status =
          isGeneric ? 'too_general' :
          (tooAmbiguous ? 'ambiguous' : 'not_found');

        const payload = {
          status,
          query: cleaned,
          topic,
          candidates: [a, b].filter(Boolean).slice(0, 2),
          message:
            status === 'too_general'
              ? (TEXTS.tooGeneral[lang] || TEXTS.tooGeneral.it)(cleaned)
              : (status === 'ambiguous'
                  ? (TEXTS.clarify[lang] || TEXTS.clarify.it)(a, b)
                  : (TEXTS.notFound[lang] || TEXTS.notFound.it)(cleaned)),
          language_code: lang
        };
        activityCache.set(cacheKey, { timestamp: now, data: payload });
        return NextResponse.json(payload);
      }

      const activity = best;

      // 2) Recupera le immagini correlate
      const { rows: imgRows } = await client.query(
        `
        SELECT
          image_url,
          description,
          is_main
        FROM activity_images
        WHERE activity_id = $1
        ORDER BY is_main DESC, id ASC
        `,
        [activity.id]
      );

      const images = imgRows.map(img => ({
        url:  img.image_url,
        alt:  img.description,
        main: img.is_main
      }));

      // 3) Salva nella cache e restituisci attività + immagini
      const result = {
        ...activity,
        images,
        language_code: lang
      };
      
      activityCache.set(cacheKey, {
        timestamp: now,
        data: result
      });
      
      return NextResponse.json(result);
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Errore open-activity-card:', err);
    return NextResponse.json(
      { error: "Errore durante la ricerca dell'attività" },
      { status: 500 }
    );
  }
}
