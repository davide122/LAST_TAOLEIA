import { describe, expect, it, vi } from "vitest";

// Insights swallow errors to keep the dashboard up; in tests we want them loud.
const consoleError = vi.spyOn(console, "error");

describe("activity search", () => {
  it("opens an exact name, with or without the business prefix", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico di Taormina", "it");
    expect(r.status).toBe("found");
    const r2 = await searchActivity("Le Naumachie", "it");
    expect(r2.status === "found" && r2.card.name).toBe("Ristorante Le Naumachie");
  });

  it("finds the Italian name while chatting in English and returns the English card", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico di Taormina", "en");
    expect(r.status === "found" && r.card.name).toBe("Ancient Theatre of Taormina");
    expect(r.status === "found" && r.card.images[0]?.url).toBe("https://example.com/teatro.jpg");
  });

  it("localizes type-specific facts and keeps booking contact details private", async () => {
    const { ActivityInput, saveActivity } = await import("./admin/activities");
    const { getActivityCardById } = await import("./activities/repository");
    const input = {
      name: "Chiesa di prova", kind: "church", menu: "Menu storico", prices: "Prezzo storico", ticket_info: "Biglietto al museo",
      attributes: { era: { it: "Settecento", en: "Eighteenth century" }, photography: false, reservable: true, booking_email: "staff@example.test" },
      images: [],
    };
    expect(ActivityInput.safeParse({ ...input, kind: "hotel", attributes: { stars: 9 } }).success).toBe(false);
    const id = await saveActivity(null, ActivityInput.parse(input));
    // New cards are drafts: invisible to visitors until an operator publishes them.
    expect(await getActivityCardById(id, "en")).toBeNull();
    const { query } = await import("./db");
    await query("UPDATE activities SET published = true WHERE id = $1", [id]);
    const card = await getActivityCardById(id, "en");
    expect(card).toMatchObject({
      kind: "church", menu: null, prices: null, ticketInfo: "Biglietto al museo", reservable: true,
      facts: [{ label: "Era or century", value: "Eighteenth century" }, { label: "Photography allowed", value: "No" }, { label: "Bookable", value: "Yes" }],
    });
    expect(JSON.stringify(card)).not.toContain("staff@example.test");
  });

  it("opens a partial Italian name while chatting in English", async () => {
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico", "en");
    expect(r.status === "found" && r.card.name).toBe("Ancient Theatre of Taormina");
  });

  it("opens a place whose name contains a generic keyword", async () => {
    // Regression: "Teatro" is a keyword of the category Eventi in production.
    const { searchActivity } = await import("./activities/search");
    const r = await searchActivity("Teatro Antico", "it");
    expect(r.status === "found" && r.card.id).toBe(1);
  });

  it("suggests places whose category is a free-form list, singular or plural", async () => {
    // Regression: production categories look like "Itinerari natura, Parco naturale - Spiaggia - Top 5".
    const { suggestPlaces } = await import("./activities/search");
    const names = (await suggestPlaces("spiagge", 3, "it")).map((o) => o.name);
    expect(names).toContain("Spiaggia di Mazzarò");
  });

  it("treats a bare category as too general, in any language", async () => {
    const { searchActivity } = await import("./activities/search");
    expect((await searchActivity("spiagge", "it")).status).toBe("too_general");
    const beaches = await searchActivity("beaches", "en");
    expect(beaches.status).toBe("too_general");
    // Both beaches: the one filed under "Spiagge" and the one whose free-form list says "Spiaggia".
    // Compare ids, not names: another test file machine-translates names in other languages.
    const { query } = await import("./db");
    const ids = (await query<{ id: number }>(`SELECT id FROM activities WHERE name IN ('Isola Bella', 'Spiaggia di Mazzarò') ORDER BY id`)).map((r) => r.id);
    expect(beaches.status === "too_general" && beaches.options.map((o) => o.id).sort((a, b) => a - b)).toEqual(ids);
  });

  it("does not invent matches", async () => {
    const { searchActivity } = await import("./activities/search");
    expect((await searchActivity("pizzeria su marte", "it")).status).toBe("not_found");
  });

  it("prioritizes exact names, and ranks equally relevant choices by sponsorship", async () => {
    const { query } = await import("./db");
    const { searchActivity, suggestPlaces } = await import("./activities/search");
    const { dateInRome } = await import("./sponsorship/dates");
    const today = dateInRome();
    const rows = await query<{ id: number }>(
      `INSERT INTO activities (name, email, category) VALUES
         ($1, '', 'Degustazioni'), ($2, '', 'Degustazioni'), ($3, '', 'Degustazioni'), ($4, '', 'Degustazioni')
       RETURNING id`,
      ["Ginestra", "Ginestra Blu", "Ginestra Oro", "Ginestra Rossa"],
    );
    const [exact, sponsored, similar] = rows.map((row) => row.id);
    try {
      await query(
        `INSERT INTO activity_payments (activity_id, amount_cents, paid_at, period_start, period_end)
         VALUES ($1, 30000, $3::date, $3::date - 2, $3::date + 27),
                ($2, 29000, $3::date, $3::date - 2, $3::date + 27)`,
        [sponsored, similar, today],
      );
      expect(await searchActivity("Ginestra", "it")).toMatchObject({ status: "found", card: { id: exact } });
      expect(await searchActivity("Ginestr", "it")).toMatchObject({
        status: "ambiguous",
        options: [{ id: sponsored }, { id: similar }, { id: exact }],
      });

      const firstIds = new Set<number>();
      const day = new Date(today);
      for (let i = 0; i < 2; i++) {
        const options = await suggestPlaces("degustazioni", 4, "it", day.toISOString().slice(0, 10));
        expect(options).toHaveLength(3);
        expect(options.slice(0, 2).map((option) => option.id).sort()).toEqual([sponsored, similar].sort());
        firstIds.add(options[0]!.id);
        day.setUTCDate(day.getUTCDate() + 1);
      }
      expect(firstIds).toEqual(new Set([sponsored, similar]));
    } finally {
      await query("DELETE FROM activities WHERE id = ANY($1::int[])", [rows.map((row) => row.id)]);
    }
  });
});

describe("sponsorship administration", () => {
  it("records the author and amount, scopes deletion, and reports sponsorship dates and revenue", async () => {
    const { listActivities } = await import("./admin/activities");
    const { addActivityPayment, deleteActivityPayment, getActivitySponsorship, getSponsorshipOverview, PaymentInput } = await import("./admin/sponsorship");
    const { getSponsorshipWeights } = await import("./sponsorship/repository");
    const { dateInRome } = await import("./sponsorship/dates");
    const today = dateInRome();
    const raw = { amount: "12,34", paid_at: today, period_start: today, period_end: today, plan: " base ", notes: "Acconto" };
    const input = PaymentInput.parse(raw);
    expect(input.amount).toBe(1234);
    expect(PaymentInput.safeParse({ ...raw, amount: "12,345" }).success).toBe(false);
    expect(PaymentInput.safeParse({ ...raw, period_end: "2000-01-01" }).success).toBe(false);
    expect(PaymentInput.safeParse({ ...raw, paid_at: "2025-02-29" }).success).toBe(false);

    const before = await getSponsorshipOverview(today);
    expect(before).toMatchObject({ monthCents: 105000, activeCount: 2, expiring: [{ id: 2 }] });
    expect((await listActivities({ sponsorship: "active" })).items.map((row) => row.id)).toEqual([2, 3]);
    expect((await listActivities({ sponsorship: "expiring" })).items.map((row) => row.id)).toEqual([2]);
    expect((await listActivities({ sponsorship: "expired" })).items.map((row) => row.id)).toEqual([4]);

    await addActivityPayment(1, 1, input);
    const after = await getActivitySponsorship(1, today);
    const record = after.payments.find((payment) => payment.amount_cents === input.amount)!;
    try {
      expect(record).toMatchObject({ amount_cents: 1234, plan: "base", notes: "Acconto", recorded_by: "Admin" });
      expect(after.dates.active_until).toBe(today);
      const weights = await getSponsorshipWeights([1, 2, 3, 4], today);
      expect(weights.get(1)).toBe(after.weight);
      expect(weights.get(2)).toBeGreaterThan(0);
      expect(weights.get(4)).toBe(0);
      expect(await getSponsorshipOverview(today)).toMatchObject({
        monthCents: before.monthCents + 1234,
        yearCents: before.yearCents + 1234,
        activeCount: 3,
        expiring: [{ id: 1 }, { id: 2 }],
      });
      await deleteActivityPayment(2, record.id);
      expect((await getActivitySponsorship(1, today)).payments).toContainEqual(record);
    } finally {
      await deleteActivityPayment(1, record.id);
    }
    expect(await getSponsorshipOverview(today)).toEqual(before);
    expect((await getSponsorshipWeights([1], today)).get(1)).toBe(0);
  });
});

describe("admin data", () => {
  it("creates and updates an activity with exactly one main image", async () => {
    const { saveActivity, getActivity, ActivityInput } = await import("./admin/activities");
    const input = ActivityInput.parse({
      name: "Museo di prova",
      category: "Musei",
      kind: "museum",
      images: [
        { url: "https://example.com/a.jpg", description: "Facciata", is_main: false },
        { url: "https://example.com/b.jpg", description: "Ingresso", is_main: false },
      ],
    });
    const id = await saveActivity(null, input);
    let saved = await getActivity(id);
    expect(saved?.images.filter((i) => i.is_main)).toHaveLength(1);

    await saveActivity(id, { ...input, name: "Museo rinominato", images: [{ ...input.images[1]!, is_main: true }] });
    saved = await getActivity(id);
    expect(saved?.name).toBe("Museo rinominato");
    expect(saved?.images.map((i) => i.url)).toEqual(["https://example.com/b.jpg"]);
  });

  it("upserts translations", async () => {
    const { saveTranslation, getTranslations } = await import("./admin/activities");
    const fields = { name: "Isola Bella", description: "The pearl", menu: null, prices: null, audio_guide_text: null };
    await saveTranslation(2, "en", fields);
    await saveTranslation(2, "en", { ...fields, description: "The pearl of the Ionian" });
    expect((await getTranslations(2)).en?.description).toBe("The pearl of the Ionian");
  });

  it("adds keywords once, case-insensitively", async () => {
    const { addKeywords, listKeywordGroups } = await import("./admin/keywords");
    expect(await addKeywords("Spiagge", ["Lido", "lido", "spiaggia"])).toBe(1);
    const group = (await listKeywordGroups()).find((g) => g.category === "Spiagge");
    expect(group?.keywords.map((k) => k.keyword)).toContain("Lido");
    expect(group?.categoryTranslations.en).toBe("Beaches");
  });

  it("saves an itinerary with its stops", async () => {
    const { saveItinerary, getItinerary, ItineraryInput } = await import("./admin/itineraries");
    const input = ItineraryInput.parse({
      title: "Taormina in un giorno",
      description: "",
      days: 2,
      cover_image: "",
      stops: [
        { title: "Teatro Antico", day_index: 0, start_time: "09:00", end_time: "11:00", description: "" },
        { title: "Isola Bella", day_index: 1, start_time: "10:00", end_time: "13:00", description: "" },
      ],
    });
    const id = await saveItinerary(null, input);
    expect((await getItinerary(id))?.stops).toHaveLength(2);
  });

  it("never deletes yourself or the last admin", async () => {
    const { deleteAdmin, listAdmins } = await import("./admin/people");
    const [me] = await listAdmins();
    expect(await deleteAdmin(me!.id, me!.id)).toBe("self");
    expect(await deleteAdmin(999_999, me!.id)).toBe("last");
  });
});

describe("conversations and analytics", () => {
  it("logs a conversation under an opaque session id and reuses it", async () => {
    const { ensureConversation, logMessages } = await import("./conversations");
    const sessionId = crypto.randomUUID();
    const id = await ensureConversation({ sessionId, responseId: "resp_1", lang: "it", userAgent: "test" });
    expect(id).toBeTypeOf("number");
    await logMessages(id, [
      { role: "user", content: "Parlami del Teatro Antico" },
      { role: "assistant", content: "Ecco a te: Teatro Antico", metadata: { cards: [{ id: 1, name: "Teatro Antico di Taormina" }] } },
    ]);
    expect(await ensureConversation({ sessionId, responseId: "resp_2", lang: "it", userAgent: "test" })).toBe(id);
  });

  it("runs every dashboard query without SQL errors", async () => {
    consoleError.mockClear();
    const insights = await import("./admin/insights");
    const overview = await insights.getOverview();
    expect(overview.cardsOpened30d).toBeGreaterThanOrEqual(1);
    expect((await insights.conversationsPerDay(30)).length).toBe(30);
    expect(await insights.topCards()).toContainEqual({ id: 1, name: "Teatro Antico di Taormina", count: expect.any(Number) });
    await insights.languagesSplit();
    await insights.topTerms();
    await insights.unansweredHints();
    const list = await insights.listConversations({ page: 1, q: "teatro" });
    expect(list.total).toBeGreaterThanOrEqual(1);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

describe("newsletter", () => {
  it("confirms a token issued by the old site exactly once", async () => {
    const { confirmSubscription } = await import("./newsletter");
    expect(await confirmSubscription("11111111-1111-4111-8111-111111111111")).toBe("old@sub.test");
    expect(await confirmSubscription("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(await confirmSubscription("not-a-token")).toBeNull();
  });
});

describe("map positions", () => {
  it("backfills coordinates and the public map uses them", async () => {
    const { backfillCoordinates } = await import("./admin/activities");
    const { listMapPoints } = await import("./activities/repository");
    const result = await backfillCoordinates();
    expect(result.updated).toBeGreaterThanOrEqual(2);
    expect(result.failed).toContain("Ristorante Le Naumachie");
    const points = await listMapPoints("it");
    expect(points.find((p) => p.id === 1)).toMatchObject({ lat: 37.8523, lng: 15.292 });
    expect((await backfillCoordinates()).updated).toBe(0); // idempotent
  });
});

describe("place suggestions across languages", () => {
  it("finds Italian-catalogued places from topics in other languages", async () => {
    const { suggestPlaces } = await import("./activities/search");
    for (const [topic, lang] of [["beaches", "en"], ["plages", "fr"], ["Strände", "de"], ["spiaggia", "it"]] as const) {
      const names = (await suggestPlaces(topic, 3, lang)).map((o) => o.name);
      expect(names.length, topic).toBeGreaterThan(0);
    }
  });
});

describe("backoffice operations", () => {
  it("paginates 50 results and omits sponsorship data for editors", async () => {
    const { query } = await import("./db");
    const { listActivities } = await import("./admin/activities");
    const rows = await query<{ id: number }>(
      `INSERT INTO activities (name, email, category)
       SELECT $1 || lpad(i::text, 2, '0'), '', 'Musei' FROM generate_series(1, 51) i RETURNING id`,
      ["Test paginazione "],
    );
    try {
      const first = await listActivities({ q: "Test paginazione", sort: "category" }, false);
      const second = await listActivities({ q: "Test paginazione", page: 2 }, false);
      expect(first.total).toBe(51);
      expect(first.items).toHaveLength(50);
      expect(second.items).toMatchObject([{ name: "Test paginazione 51", active_until: null, has_description: false, has_audio: false }]);
      const editorResults = await listActivities({ sponsorship: "active", sort: "sponsorship" }, false);
      expect(editorResults.items.every((item) => item.active_until === null)).toBe(true);
    } finally {
      await query("DELETE FROM activities WHERE id = ANY($1::int[])", [rows.map((row) => row.id)]);
    }
  });

  it("audits writes atomically and duplicates content without payments", async () => {
    const { query } = await import("./db");
    const { duplicateActivity, changeActivityCategory, deleteActivity, getActivity } = await import("./admin/activities");
    const { listAudit, AuditFilters } = await import("./admin/audit");
    const { addActivityPayment, updateActivityPayment, deleteActivityPayment, getActivitySponsorship, PaymentInput } = await import("./admin/sponsorship");
    const { dateInRome } = await import("./sponsorship/dates");
    const actor = { userId: 1, email: "audit@example.test" };
    await query("UPDATE activities SET kind = $2 WHERE id = $1", [1, "monument"]);
    const id = await duplicateActivity(1, actor);
    const today = dateInRome();
    const raw = { amount: "12,34", paid_at: today, period_start: today, period_end: today, notes: "Nota riservata" };
    expect((await getActivity(id))?.images).toEqual((await getActivity(1))?.images);
    expect((await getActivitySponsorship(id, today)).payments).toEqual([]);
    await changeActivityCategory([id], "Musei", actor);
    await addActivityPayment(id, actor.userId, PaymentInput.parse(raw), actor);
    const [payment] = (await getActivitySponsorship(id, today)).payments;
    expect(await updateActivityPayment(id, payment!.id, PaymentInput.parse({ ...raw, amount: "20" }), actor)).toBe(true);
    await deleteActivityPayment(id, payment!.id, actor);
    await deleteActivity(id, actor);

    const activity = await listAudit(AuditFilters.parse({ who: actor.email, entity: "activity" }));
    expect(activity.filter((entry) => entry.entity_id === id).map((entry) => entry.action)).toEqual(expect.arrayContaining(["create", "update", "delete"]));
    const payments = await listAudit(AuditFilters.parse({ who: actor.email, entity: "payment" }));
    expect(payments.map((entry) => entry.action)).toEqual(["delete", "update", "create"]);
    expect(JSON.stringify(payments)).not.toContain(raw.notes);
    expect(await query("SELECT id FROM activities WHERE id = $1", [id])).toEqual([]);
  });

  it("matches logged opens and their preceding questions to the activity and period", async () => {
    const { getActivityStats, getActivityReport, listPartners, presetPeriod } = await import("./admin/reports");
    const { ensureConversation, logMessages } = await import("./conversations");
    const { dateInRome } = await import("./sponsorship/dates");
    const today = dateInRome();
    const id = await ensureConversation({ sessionId: crypto.randomUUID(), responseId: "test", lang: "it", userAgent: null });
    await logMessages(id, [
      { role: "user", content: "Come si arriva? prova@example.com" },
      { role: "assistant", content: "Ecco il luogo", metadata: { cards: [{ id: 2, name: "Isola Bella" }] } },
      { role: "user", content: "Un’altra domanda" },
      { role: "assistant", content: "Risposta", metadata: { cards: [{ id: 3, name: "Ristorante Le Naumachie" }] } },
    ]);
    const stats = await getActivityStats(2, today);
    expect(stats.weeks).toHaveLength(12);
    expect(stats.weeks.at(-1)?.opens).toBe(1);
    expect(stats.questions.map((entry) => entry.question)).toEqual(["Come si arriva? prova@example.com"]);
    const report = await getActivityReport(2, presetPeriod(30, today));
    expect(report).toMatchObject({ opens: 1, questions: [{ question: "Come si arriva? [email]", opens: 1 }] });
    const row = (await listPartners(today)).find((partner) => partner.id === 2);
    expect(row).toMatchObject({ opens: 1, cost_per_open: expect.any(Number), all_cents: expect.any(Number) });
  });

  it("discloses active sponsorship only when enabled and uses linked stops of published itineraries", async () => {
    const { query } = await import("./db");
    const { getActivityCardById, getPublicMap } = await import("./activities/repository");
    const { searchActivity } = await import("./activities/search");
    const { setPartnerLabels } = await import("./settings");
    const { saveItinerary, ItineraryInput } = await import("./admin/itineraries");
    const { getPublishedItinerary, suggestItineraries } = await import("./itineraries/public");
    const itinerary = ItineraryInput.parse({
      title: "Tappe di prova famiglie", days: 1, description: "", cover_image: "",
      stops: [
        { title: "Teatro Antico di Taormina", description: "", day_index: 0, start_time: "10:00", end_time: "11:00" },
        { title: "Tappa inesistente", description: "", day_index: 0, start_time: "11:00", end_time: "12:00" },
        { title: "Sosta al mare", description: "", day_index: 0, start_time: "12:00", end_time: "13:00", activity_id: 2, activity_link_manual: true },
      ],
    });
    const itineraryId = await saveItinerary(null, itinerary);
    try {
      expect(await suggestItineraries("un giorno famiglie")).toEqual([]);
      expect(await getPublishedItinerary(itineraryId, "en")).toBeNull();
      expect((await getPublicMap("en")).routes.some((route) => route.id === itineraryId)).toBe(false);
      await saveItinerary(itineraryId, { ...itinerary, published: true });
      expect(await suggestItineraries("un giorno famiglie")).toMatchObject([{ id: itineraryId, days: 1 }]);
      expect((await getPublishedItinerary(itineraryId, "en"))?.stops).toMatchObject([
        { activityId: 1, title: "Ancient Theatre of Taormina", day: 1 }, { title: "Tappa inesistente" },
        { activityId: 2, title: "Isola Bella" },
      ]);
      expect(await getActivityCardById(2, "it")).toHaveProperty("partner", true);
      expect(await searchActivity("Isola Bella", "it")).toMatchObject({ status: "found", card: { partner: true } });
      const map = await getPublicMap("en");
      expect(map.routes.find((route) => route.id === itineraryId)?.stops).toMatchObject([
        { activityId: 1, name: "Ancient Theatre of Taormina", number: 1, day: 1 },
        { activityId: 2, name: "Isola Bella", number: 3, day: 1 },
      ]);
      expect(map.points.find((point) => point.id === 2)).toHaveProperty("sponsored", true);
      await setPartnerLabels(false);
      expect(await getActivityCardById(2, "it")).not.toHaveProperty("partner");
      expect(await searchActivity("Isola Bella", "it")).not.toHaveProperty("card.partner");
      expect((await getPublicMap("it")).points.every((point) => point.sponsored === undefined)).toBe(true);
    } finally {
      await setPartnerLabels(true);
      await query("DELETE FROM itineraries WHERE id = $1", [itineraryId]);
    }
  });
});

describe("business leads", () => {
  it("saves a lead with consent and lists it", async () => {
    const { saveLead, listLeads, LeadInput } = await import("./leads");
    const lead = LeadInput.parse({
      businessName: "Trattoria di prova", contactName: "Mario Rossi", email: "Mario@Example.com",
      businessType: "restaurant", consent: true,
    });
    await saveLead(lead);
    const [latest] = await listLeads();
    expect(latest).toMatchObject({ business_name: "Trattoria di prova", email: "mario@example.com", status: "new" });
  });

  it("refuses a lead without consent", async () => {
    const { LeadInput } = await import("./leads");
    expect(LeadInput.safeParse({ businessName: "X bar", contactName: "Anna", email: "a@b.it", businessType: "bar", consent: false }).success).toBe(false);
  });
});
