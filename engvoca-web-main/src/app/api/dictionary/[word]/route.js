/**
 * API Route: /api/dictionary/[word]
 * Proxy to Free Dictionary API to avoid CORS/network issues on client
 */
export async function GET(request, { params }) {
  const { word } = await params;

  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`,
      { next: { revalidate: 3600 } } // Cache 1 hour
    );

    if (!res.ok) {
      return Response.json({ error: "Word not found" }, { status: res.status });
    }

    const data = await res.json();
    return Response.json(data);
  } catch (err) {
    console.error("Dictionary proxy error:", err);
    return Response.json({ error: "Failed to fetch dictionary" }, { status: 502 });
  }
}

