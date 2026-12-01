import { describe, expect, it } from "vitest";
import { mentionsTaormina, parseFeed, parseRobots, plainText, robotsAllows } from "./parse";

const RSS = `<?xml version="1.0"?><rss><channel><title>Giornale</title><link>https://example.it</link>
<item><title><![CDATA[Taormina, concerto all&#8217;alba al Teatro Antico]]></title>
<link>https://example.it/a/1</link><pubDate>Sat, 28 Nov 2026 09:00:00 +0000</pubDate>
<description><![CDATA[<p>Sabato <strong>5 dicembre</strong> &amp; domenica</p><img src="x.jpg">]]></description></item>
<item><title>Senza link</title></item>
<item><title>Link non web</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Mostra a Castelmola</title>
<link rel="self" href="https://ex.it/self"/><link rel="alternate" href="https://ex.it/mostra"/>
<updated>2026-11-30T10:00:00Z</updated><summary>Dal 1 dicembre</summary></entry></feed>`;

describe("parseFeed", () => {
  it("reads RSS items, unwraps CDATA and entities, strips tags, drops items without a web link", () => {
    const items = parseFeed(RSS);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: "Taormina, concerto all’alba al Teatro Antico",
      url: "https://example.it/a/1",
      text: "Sabato 5 dicembre & domenica",
    });
    expect(items[0]!.publishedAt?.toISOString()).toBe("2026-11-28T09:00:00.000Z");
  });

  it("reads Atom entries using the alternate link", () => {
    expect(parseFeed(ATOM)).toEqual([{ title: "Mostra a Castelmola", url: "https://ex.it/mostra",
      publishedAt: new Date("2026-11-30T10:00:00Z"), text: "Dal 1 dicembre" }]);
  });

  it("handles entity-escaped HTML in descriptions", () => {
    expect(plainText("&lt;p&gt;Ciao &amp;amp; buongiorno&lt;/p&gt;")).toBe("Ciao & buongiorno");
  });
});

describe("robots.txt", () => {
  const text = `User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\nCrawl-delay: 10\n\nUser-agent: BadBot\nDisallow: /`;

  it("applies the * group to us, with crawl-delay and longest-match rules", () => {
    const rules = parseRobots(text);
    expect(rules.crawlDelaySeconds).toBe(10);
    expect(robotsAllows(rules, "/feed/")).toBe(true);
    expect(robotsAllows(rules, "/wp-admin/x")).toBe(false);
    expect(robotsAllows(rules, "/wp-admin/admin-ajax.php")).toBe(true);
  });

  it("prefers a group that names TaoleiaBot, and honours an opt-out", () => {
    const rules = parseRobots(`User-agent: *\nDisallow:\n\nUser-agent: TaoleiaBot\nDisallow: /`);
    expect(robotsAllows(rules, "/tag/taormina/feed")).toBe(false);
  });

  it("supports wildcards and end anchors", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /*?replytocom=\nDisallow: /*.pdf$");
    expect(robotsAllows(rules, "/a?replytocom=3")).toBe(false);
    expect(robotsAllows(rules, "/file.pdf")).toBe(false);
    expect(robotsAllows(rules, "/file.pdf?x")).toBe(true);
  });

  it("treats an empty or unknown file as allowing everything", () => {
    expect(robotsAllows(parseRobots(""), "/feed")).toBe(true);
  });
});

it("recognises entries about Taormina and its surroundings", () => {
  expect(mentionsTaormina({ title: "Festa a Giardini Naxos", text: "" })).toBe(true);
  expect(mentionsTaormina({ title: "Consiglio comunale a Palermo", text: "bilancio" })).toBe(false);
});
