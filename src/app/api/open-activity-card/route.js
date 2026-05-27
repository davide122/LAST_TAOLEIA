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
  refineHint: {
    it: "Intendi uno di questi? Tocca un nome per aprire la scheda.",
    en: "Did you mean one of these? Tap a name to open the card.",
    fr: "Vouliez-vous dire l’un de ceux-ci ? Touchez un nom pour ouvrir la fiche.",
    es: "¿Te refieres a uno de estos? Toca un nombre para abrir la ficha.",
    de: "Meinst du eines davon? Tippe auf einen Namen, um die Karte zu öffnen."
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

  if (nQuery && nName === nQuery) score += 120;
  if (nQuery && nName.startsWith(nQuery)) score += 90;
  if (nQuery && nName.includes(nQuery)) score += 70;
  if (nQuery && nDesc.includes(nQuery)) score += 35;
  if (nQuery && nCat.includes(nQuery)) score += 25;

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
      return NextResponse.json(
        { message: (TEXTS.notFound[lang] || TEXTS.notFound.it)('') },
        { status: 404 }
      );
    }
    
    const client = await pool.connect();
    try {
      const categoryMatch = await findCategoryMatch(client, cleaned, tokens, lang);

      const isShortGenericQuery =
        cleaned.length <= 32 &&
        tokens.length > 0 &&
        tokens.length <= 4 &&
        !/[0-9]/.test(cleaned);

      if (categoryMatch && isShortGenericQuery) {
        const catExact = categoryMatch.category;
        const catLike = `%${categoryMatch.category}%`;
        const dispLike = categoryMatch.display ? `%${categoryMatch.display}%` : catLike;
        const { rows } = await client.query(
          `
          SELECT COALESCE(t.name, a.name) as name
          FROM activities a
          LEFT JOIN activity_translations t ON a.id = t.activity_id AND t.language_code = $1
          WHERE a.category ILIKE $2 OR a.category ILIKE $3 OR a.category ILIKE $4
          ORDER BY a.updated_at DESC NULLS LAST, COALESCE(t.name, a.name) ASC
          LIMIT 7
          `,
          [lang, catExact, catLike, dispLike]
        );

        const recommendations = rows.map(r => r.name).filter(Boolean);
        if (recommendations.length > 0) {
          const result = {
            type: 'menu',
            category: categoryMatch.display || categoryMatch.category,
            recommendations,
            timestamp: new Date().toISOString()
          };
          activityCache.set(cacheKey, { timestamp: now, data: result });
          return NextResponse.json(result);
        }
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
        return NextResponse.json(
          { message: (TEXTS.notFound[lang] || TEXTS.notFound.it)(cleaned) },
          { status: 404 }
        );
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
      const shouldShowList =
        best.__score < 45 ||
        (second && best.__score - second.__score < 10);

      if (shouldShowList) {
        const top = scored
          .slice(0, 7)
          .map(r => r.name)
          .filter(Boolean);

        const title = (TEXTS.resultsTitle[lang] || TEXTS.resultsTitle.it)(cleaned);
        const result = {
          type: 'menu',
          category: title,
          recommendations: [...top, (TEXTS.refineHint[lang] || TEXTS.refineHint.it)],
          timestamp: new Date().toISOString()
        };
        activityCache.set(cacheKey, { timestamp: now, data: result });
        return NextResponse.json(result);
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
