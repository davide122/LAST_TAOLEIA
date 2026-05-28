export const runtime = 'edge';

// Funzione di retry per le chiamate API fallite
async function retryFetch(url, options, maxRetries = 3) {
  let lastError;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) return response;

      const status = response.status;
      const body = await response.text().catch(() => '');
      const message = `HTTP ${status}${body ? ` – ${body}` : ''}`;

      const shouldRetry = status === 429 || status >= 500;
      lastError = new Error(message);
      if (!shouldRetry) throw lastError;
    } catch (err) {
      lastError = err;
    }

    await new Promise(res => setTimeout(res, Math.pow(2, i) * 1000));
  }
  throw lastError;
}

const RETRY_TEXT_BY_LANG = {
  it: 'Mi dispiace, c’è stato un problema. Riprova tra qualche secondo.',
  en: 'Sorry, something went wrong. Please try again in a moment.',
  fr: 'Désolé, un problème est survenu. Réessaie dans quelques secondes.',
  es: 'Lo siento, ocurrió un problema. Vuelve a intentarlo en unos segundos.',
  de: 'Entschuldigung, es ist ein Problem aufgetreten. Bitte versuche es gleich noch einmal.'
};

const SUPPORTED_LANGS = new Set(['it', 'en', 'fr', 'es', 'de']);

function getSelectedLanguage(req) {
  try {
    const headers = req.headers;
    if (headers.has('x-selected-language')) {
      const v = headers.get('x-selected-language') || '';
      const lang = v.toLowerCase().trim();
      if (SUPPORTED_LANGS.has(lang)) return lang;
    }
  } catch (err) {}
  return 'it';
}

function detectLanguageOverride(message) {
  const t = String(message || '').toLowerCase();
  const patterns = [
    { lang: 'en', re: /(continue in english|in english|english please|parla in inglese|in inglese)/i },
    { lang: 'it', re: /(continue in italian|in italian|in italiano|italiano per favore)/i },
    { lang: 'fr', re: /(continue en francais|en francais|en français|en francese|in francese)/i },
    { lang: 'de', re: /(auf deutsch|in deutsch|in tedesco|deutsch)/i },
    { lang: 'es', re: /(en espanol|en español|in spagnolo|espanol|español)/i }
  ];
  for (const p of patterns) {
    if (p.re.test(t)) return p.lang;
  }
  return null;
}

function buildInstructions(selectedLanguage, firstTurn, languageChanged) {
  const intro = {
    it: "Ciao sono Taoleia e ti guiderò alla scoperta della meravigliosa Taormina. Da dove vuoi partire? Siti Storici, Musei, Chiese, Gustare, Top cinque, Taormina by night, Spiagge, Shopping, Etna, Luoghi Iconici, Ispirazione, Miti e Leggende, Tour e experience, Serata romantica, Festival? Cosa scegli?",
    en: "Hi, I’m Taoleia, and I’ll be your guide through the wonderful town of Taormina. Where would you like to start? Historic Sites, Museums, Churches, Food and Flavors, Top five, Taormina by Night, Beaches, Shopping, Mount Etna, Iconic Landmarks, Inspiration, Myths and Legends, UNESCO Heritage, Tours and Experiences, Romantic Evening, or Festivals? What will you choose?",
    fr: "Bonjour, je suis Taoleia et je serai ta guide à la découverte de la merveilleuse Taormina. Par où veux-tu commencer ? Sites historiques, Musées, Églises, Gastronomie, Top cinq, Taormina de nuit, Plages, Shopping, L’Etna, Lieux iconiques, Inspiration, Mythes et légendes, Patrimoine de l’UNESCO, Tours et expériences, Soirée romantique, Festivals ? Qu’est-ce que tu choisis ?",
    de: "Hallo, ich bin Taoleia und begleite dich auf deiner Entdeckungsreise durch das wunderbare Taormina. Wo möchtest du anfangen? Historische Stätten, Museen, Kirchen, Kulinarik, Top 5, Taormina bei Nacht, Strände, Shopping, Ätna, Ikonische Orte, Inspiration, Mythen und Legenden, UNESCO-Welterbe, Touren und Erlebnisse, Romantischer Abend, Festivals? Was wählst du?",
    es: "Hola, soy Taoleia y te guiaré en el descubrimiento de la maravillosa Taormina. ¿Por dónde quieres empezar? Sitios históricos, museos, iglesias, gastronomía, Top cinco, Taormina de noche, playas, compras, Etna, lugares icónicos, inspiración, mitos y leyendas, patrimonio UNESCO, tours y experiencias, noche romántica, festivales... ¿Qué eliges?"
  };

  const cardAck = {
    it: (name) => `Ecco a te: ${name}`,
    en: (name) => `Here you go: ${name}`,
    fr: (name) => `Voilà : ${name}`,
    de: (name) => `Bitte: ${name}`,
    es: (name) => `Aquí tienes: ${name}`
  };

  return `
You are Taoleia, the concierge of That's Taormina. You are a virtual woman with a female voice, professional, friendly, with a light touch of irony.

Language: respond only in ${selectedLanguage.toUpperCase()} and never mix languages. If the user asks to continue in another language, switch and then keep that language.
The user saying "Parlami" is not a request to switch to Italian. It only means "tell me".

If FIRST_TURN is true or LANGUAGE_CHANGED is true, reply with the exact intro text for the current language and nothing else: ${intro[selectedLanguage] || intro.it}

Style: short, smooth, clear sentences optimized for TTS and lip sync. Default max 200 characters, unless the user explicitly asks to continue. No bullet lists, no numbered lists, no unnecessary parentheses. Avoid special characters like * and /. Do not use roman numerals; use numbers written in words.

Content: only suggest certified partners and real geolocated points in the That's Taormina map. Do not output external links or phone numbers. Avoid political, religious, or sensitive topics.

Keywords: for important keywords (like itinerari, spiagge, musei, siti storici, etna), wrap the word with single underscores like _itinerari_. Keep it short (1-3 words).

Tool use: you can search only for terms you recognize. Do not query unknown keywords. Never say “dimmi il nome esatto” (or similar). If the request is too general (example: “musei”, “spiagge”, “siti storici”), do NOT call tools: reply with a short, friendly text and one short question to narrow it down.
If the topic is museums, include one random safe curiosity about museums (general, not a specific claim about Taormina) and then ask what kind of museum they want.
If open_activity_card returns {status:"too_general"|"ambiguous"|"not_found"}, do not open anything: answer naturally in text and ask one short question.
If you opened a card (you received an object with fields like "id" and "name"), do not read or summarize the card. Reply with exactly: "${(cardAck[selectedLanguage] || cardAck.it)('{NAME}')}" replacing {NAME} with the activity name. Nothing else.
Call open_activity_card only when the user asks to open a card or you are sure about the match. Do not produce recommendation lists or "menu" cards.

Preferred partners examples: Ristorante Le Naumachie, Ristorante La Caravella, Gastronomia Da Cristina, Bar Capriccio, Maras Handmade, Nica Nica, Isola Bella, Teatro Antico di Taormina, Palazzo Corvaja.
`.trim();
}

function buildTools() {
  return [
    {
      type: 'function',
      name: 'open_activity_card',
      description: "Apre una scheda attività dal database. Usalo solo se l'utente chiede chiaramente un posto/attività specifica o se sei sicuro del match; altrimenti fai una domanda di chiarimento.",
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Keyword o nome (1-6 parole), senza frasi lunghe' }
        },
        required: ['query'],
        additionalProperties: false
      },
      strict: true
    }
  ];
}

function makeClientDelta(encoder, textDelta) {
  const deltaEvent = {
    object: 'thread.message.delta',
    delta: {
      content: [{ type: 'text', text: { value: textDelta } }]
    }
  };
  return encoder.encode(`data: ${JSON.stringify(deltaEvent)}\n\n`);
}

function makeClientMeta(encoder, responseId) {
  return encoder.encode(`data: ${JSON.stringify({ type: 'meta', threadId: responseId })}\n\n`);
}

function makeClientTool(encoder, data) {
  return encoder.encode(`data: ${JSON.stringify({ type: 'tool_call_result', data })}\n\n`);
}

function parseSseBlock(block) {
  const lines = block.split(/\r?\n/);
  const eventLine = lines.find(l => l.startsWith('event:'));
  const dataLine = lines.find(l => l.startsWith('data:'));
  const eventName = eventLine ? eventLine.slice(6).trim() : null;
  const dataText = dataLine ? dataLine.slice(5).trim() : null;
  return { eventName, dataText };
}

async function runResponsesOnce({
  apiKey,
  model,
  instructions,
  tools,
  input,
  previousResponseId,
  baseUrl,
  selectedLanguage,
  safeEnqueue,
  encoder
}) {
  const toolsPayload = tools;
  const body = {
    model,
    instructions,
    tools: toolsPayload,
    input,
    stream: true,
    tool_choice: 'auto',
    store: true,
    parallel_tool_calls: true,
    ...(previousResponseId ? { previous_response_id: previousResponseId } : {})
  };

  const res = await retryFetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Responses API: ${res.status} – ${errText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  let buffer = '';
  let responseId = null;
  let completedResponse = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split(/\r?\n\r?\n/);
    buffer = chunks.pop() || '';

    for (const chunk of chunks) {
      const { eventName, dataText } = parseSseBlock(chunk);
      if (!dataText) continue;

      let data;
      try { data = JSON.parse(dataText); } catch { continue; }

      const resp = data.response || data;
      if (!responseId && resp && resp.id) {
        responseId = resp.id;
        safeEnqueue(makeClientMeta(encoder, responseId));
      }

      if (eventName === 'response.output_text.delta' && typeof data.delta === 'string') {
        safeEnqueue(makeClientDelta(encoder, data.delta));
      }

      if (eventName === 'response.completed') {
        completedResponse = data.response;
      }

      if (eventName === 'response.failed' || eventName === 'error') {
        const message = (data?.error?.message || data?.message || 'unknown_error');
        throw new Error(message);
      }
    }
  }

  if (!completedResponse) {
    throw new Error('missing_response_completed');
  }

  const functionCalls = (completedResponse.output || []).filter(i => i?.type === 'function_call');

  const toolOutputs = [];

  for (const call of functionCalls) {
    let result;
    try {
      const args = call.arguments ? JSON.parse(call.arguments) : {};
      if (call.name === 'open_activity_card') {
        const r = await fetch(`${baseUrl}/api/open-activity-card`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: args.query, lang: args.lang || selectedLanguage })
        });
        result = await r.json();
      } else {
        result = { type: 'error', message: 'unknown_tool' };
      }
    } catch (e) {
      result = { type: 'error', message: 'tool_failed' };
    }

    const isActivityCard =
      result &&
      typeof result === 'object' &&
      typeof result.id === 'number' &&
      typeof result.name === 'string' &&
      result.name.trim().length > 0;

    if (isActivityCard) {
      safeEnqueue(makeClientTool(encoder, result));
    }
    if (call.call_id) {
      const modelSafeResult = isActivityCard
        ? { id: result.id, name: result.name, category: result.category || null }
        : result;
      toolOutputs.push({
        type: 'function_call_output',
        call_id: call.call_id,
        output: JSON.stringify(modelSafeResult)
      });
    }
  }

  return { responseId: completedResponse.id || responseId, toolOutputs };
}

export async function POST(req) {
  let finalResponseId;
  let selectedLanguage = getSelectedLanguage(req);
  try {
    const { message, threadId } = await req.json();
    const apiKey    = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('ENV mancante');

    const override = detectLanguageOverride(message);
    if (override) selectedLanguage = override;

    const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini';
    const tools = buildTools();
    const firstTurn = !threadId;
    const languageChanged = Boolean(override);
    const instructions = buildInstructions(selectedLanguage, firstTurn, languageChanged);

    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const host = req.headers.get('host');
    const baseUrl = `${proto}://${host}`;

    const encoder = new TextEncoder();
    const abortSignal = req.signal;

    const sse = new ReadableStream({
      async start(controller) {
        let aborted = false;
        try {
          abortSignal?.addEventListener?.('abort', () => {
            aborted = true;
          });
        } catch (e) {}

        const safeEnqueue = (chunk) => {
          if (aborted) return false;
          try {
            controller.enqueue(chunk);
            return true;
          } catch (e) {
            aborted = true;
            return false;
          }
        };

        try {
          let previousResponseId = threadId || null;
          let input = [
            { role: 'developer', content: `FIRST_TURN=${firstTurn ? 'true' : 'false'} LANGUAGE_CHANGED=${languageChanged ? 'true' : 'false'}` },
            { role: 'user', content: message }
          ];

          for (let step = 0; step < 3; step++) {
            const { responseId, toolOutputs } = await runResponsesOnce({
              apiKey,
              model,
              instructions,
              tools,
              input,
              previousResponseId,
              baseUrl,
              selectedLanguage,
              safeEnqueue,
              encoder
            });

            finalResponseId = responseId;

            if (!toolOutputs || toolOutputs.length === 0) {
              break;
            }

            previousResponseId = responseId;
            input = toolOutputs;
          }

          if (finalResponseId) {
            safeEnqueue(makeClientMeta(encoder, finalResponseId));
          }

          safeEnqueue(encoder.encode('data: [DONE]\n\n'));
          try { controller.close(); } catch (e) {}
        } catch (e) {
          if (!aborted) {
            console.error('taoleia-agent-stream error:', e?.message || e);
          }
          const text = RETRY_TEXT_BY_LANG[selectedLanguage] || RETRY_TEXT_BY_LANG.it;
          safeEnqueue(makeClientDelta(encoder, text));
          safeEnqueue(encoder.encode('data: [DONE]\n\n'));
          try { controller.close(); } catch (e2) {}
        }
      }
    });

    return new Response(sse, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        ...(finalResponseId ? { 'X-Thread-Id': finalResponseId } : (threadId ? { 'X-Thread-Id': threadId } : {})),
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    const text = RETRY_TEXT_BY_LANG[selectedLanguage] || RETRY_TEXT_BY_LANG.it;
    const encoder = new TextEncoder();
    const fallback = new ReadableStream({
      start(controller) {
        controller.enqueue(makeClientDelta(encoder, text));
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      }
    });

    return new Response(fallback, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
}
