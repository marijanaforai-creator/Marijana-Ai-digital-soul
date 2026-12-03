export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const { text, style = "Mirna meditacija", mode = "continue", durationMinutes = 3 } = req.body || {};
    if (typeof text !== "string" || !text.trim()) return res.status(400).json({ error: "Nedostaje tema ili tekst." });
    const maxTextLength = mode === "full" ? 5000 : 30000;
    if (text.length > maxTextLength) return res.status(400).json({ error: "Tekst je predugačak." });
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: "OPENAI_API_KEY nije podešen na serveru." });

    let prompt;
    if (mode === "full") {
      const minutes = Math.max(1, Math.min(10, Number(durationMinutes) || 3));
      const wordRange = minutes === 1 ? "100-140" : minutes <= 3 ? "280-380" : minutes <= 5 ? "480-620" : "850-1100";
      prompt = `Napiši kompletnu vođenu meditaciju na srpskom jeziku, latinicom i ekavicom.
Tema / namera: ${text.trim()}
Stil: ${style}.
Napravi tekst za približno ${minutes} minuta sporog govora, oko ${wordRange} reči.
Piši prirodno za toplu, mirnu AI naraciju. Koristi kratke, jasne rečenice i obraćanje slušaocu u drugom licu.
Umetni oznake [PAUZA: 3s] ili [PAUZA: 4s] na nekoliko prirodnih mesta za disanje i tišinu. Ne preteruj s oznakama.
Ne dodaj naslov, objašnjenja, navodnike ni meta-komentare. Ne obećavaj medicinske ili terapijske rezultate.`;
    } else {
      const contextText = text.trim().slice(-18000);
      prompt = `Nastavi sledeću meditacionu skriptu na srpskom jeziku, latinicom i ekavicom.
Stil: ${style}.
Nastavi tačno od poslednje misli iz priloženog teksta. Ne ponavljaj niti prepričavaj prethodni tekst. Piši prirodno za spor, umirujući glas, sa kratkim rečenicama i nežnim prelazima.
Napiši sledeći koherentan segment od približno 220-300 reči. Ne dodaj naslov, objašnjenja, navodnike ni meta-komentare.
Ako meditacija još nije prirodno završena, nastavi sadržaj i nemoj je zaključivati. Kada je meditacija zaista došla do mirnog, potpunog završetka, završi tekst prikladnim završnim rečenicama i na samom kraju dodaj tačno ovaj marker: [[MEDITATION_COMPLETE]]
Marker dodaj samo kada je meditacija završena. Nikada ga ne dodaj usred teksta.

DOSADAŠNJI TEKST:
${contextText}`;
    }

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_TEXT_MODEL || "gpt-6-luna",
        input: prompt
      })
    });

    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data?.error?.message || "AI greška." });

    const rawOutput = data.output_text || data.output?.flatMap(x => x.content || []).map(x => x.text || "").join("") || "";
    const marker = "[[MEDITATION_COMPLETE]]";
    const isComplete = rawOutput.includes(marker);
    const continuation = rawOutput.replaceAll(marker, "").trim();
    if (!continuation && !isComplete) return res.status(502).json({ error: "AI nije vratio nastavak teksta. Pokušaj ponovo." });
    return res.status(200).json({ continuation, isComplete });
  } catch {
    return res.status(500).json({ error: "Došlo je do greške pri generisanju naracije. Pokušaj ponovo." });
  }
}
