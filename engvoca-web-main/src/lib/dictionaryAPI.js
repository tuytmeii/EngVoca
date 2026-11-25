import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";

const BASE_URL = "/api/dictionary";

/**
 * Look up a word using the Free Dictionary API
 * With Firestore caching (dictionary_entries collection)
 * @param {string} word - The English word to look up
 * @returns {object|null} Parsed word data or null if not found
 */
export async function lookupWord(word) {
  const searchKey = word.trim().toLowerCase();

  try {
    // 1. Check Firestore cache first (dictionary_entries)
    try {
      const cachedDoc = await getDoc(doc(db, "dictionary_entries", searchKey));
      if (cachedDoc.exists()) {
        console.log(`[Dictionary] Cache hit Firestore: ${searchKey}`);
        return _parseEntry(cachedDoc.data());
      }
    } catch (cacheErr) {
      console.warn("Firestore cache check failed:", cacheErr);
    }

    // 2. Call API (via proxy)
    const res = await fetch(`${BASE_URL}/${encodeURIComponent(searchKey)}`);
    if (!res.ok) return null;

    const data = await res.json();
    if (!data || data.length === 0) return null;

    const entry = data[0];

    // 3. Translate definitions to Vietnamese
    await _injectVietnameseTranslation(entry);

    // 4. Save raw entry to Firestore for community cache
    try {
      await setDoc(doc(db, "dictionary_entries", searchKey), entry);
      console.log(`[Dictionary] Saved '${searchKey}' to Firestore cache`);
    } catch (saveErr) {
      console.warn("Failed to save to Firestore cache:", saveErr);
    }

    // 5. Parse and return
    return _parseEntry(entry);
  } catch (err) {
    console.error("Dictionary API error:", err);
    return null;
  }
}

/**
 * Inject Vietnamese translations into the raw dictionary entry
 */
async function _injectVietnameseTranslation(entry) {
  const textsToTranslate = [];
  const paths = [];

  entry.meanings?.forEach((m, mIndex) => {
    m.definitions?.forEach((def, dIndex) => {
      if (def.definition) {
        textsToTranslate.push(def.definition);
        paths.push({ mIndex, dIndex });
      }
    });
  });

  if (textsToTranslate.length === 0) return;

  try {
    const combinedText = textsToTranslate.join(" |###| ");
    const translateUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q=${encodeURIComponent(combinedText)}`;
    const translateRes = await fetch(translateUrl);
    if (translateRes.ok) {
      const decoded = await translateRes.json();
      const translations = decoded[0];
      const translatedText = translations.map(t => t[0]).join("");
      const parts = translatedText.split(" |###| ");

      parts.forEach((viText, i) => {
        if (i < paths.length) {
          const p = paths[i];
          entry.meanings[p.mIndex].definitions[p.dIndex].definitionVi = viText.trim();
        }
      });
    }
  } catch (err) {
    console.error("Translation failed:", err);
  }
}

/**
 * Parse a raw dictionary entry into the UI-friendly format
 */
function _parseEntry(entry) {
  if (!entry) return null;

  const allDefinitions = [];
  entry.meanings?.forEach((m) => {
    m.definitions?.forEach((def) => {
      allDefinitions.push({
        pos: m.partOfSpeech,
        definition: def.definition,
        definitionVi: def.definitionVi || null,
        example: def.example || null,
        synonyms: def.synonyms || [],
        antonyms: def.antonyms || [],
      });
    });
  });

  const synonyms = [...new Set(entry.meanings?.flatMap((m) => m.synonyms || []).slice(0, 8))];
  const antonyms = [...new Set(entry.meanings?.flatMap((m) => m.antonyms || []).slice(0, 8))];
  const audioUrl = entry.phonetics?.find((p) => p.audio)?.audio || null;
  const phoneticText = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text || "";

  return {
    word: entry.word,
    phonetic: phoneticText,
    audioUrl,
    partOfSpeech: entry.meanings?.[0]?.partOfSpeech || "",
    definitions: allDefinitions,
    synonyms,
    antonyms,
    sourceUrl: entry.sourceUrls?.[0] || null,
  };
}
