// Save as: app/api/movies/route.ts
// Needs TMDB_TOKEN (the "API Read Access Token") in .env.local
//
// GET /api/movies                      popular films on any subscription in Germany
// GET /api/movies?providers=8,337      only on these services
// GET /api/movies?providers=8&page=2   next page
import { NextRequest, NextResponse } from "next/server";

const TMDB = "https://api.themoviedb.org/3";
const IMAGES = "https://image.tmdb.org/t/p/w500";

type TmdbMovie = {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  release_date?: string;
  vote_average: number;
  genre_ids: number[];
};

export async function GET(req: NextRequest) {
  const token = process.env.TMDB_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "TMDB_TOKEN is not set" }, { status: 500 });
  }

  const providers = req.nextUrl.searchParams.get("providers") ?? "";
  const page = Number(req.nextUrl.searchParams.get("page") ?? "1");

  if (providers && !/^\d+(,\d+)*$/.test(providers)) {
    return NextResponse.json({ error: "Invalid providers" }, { status: 400 });
  }
  if (!Number.isInteger(page) || page < 1 || page > 500) {
    return NextResponse.json({ error: "Invalid page" }, { status: 400 });
  }

  const params = new URLSearchParams({
    language: "de-DE",
    watch_region: "DE",
    with_watch_monetization_types: "flatrate",
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": "100",
    page: String(page),
  });
  // "|" means OR: available on at least one of the chosen services
  if (providers) params.set("with_watch_providers", providers.replaceAll(",", "|"));

  try {
    const res = await fetch(`${TMDB}/discover/movie?${params}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      next: { revalidate: 3600 }, // cache for an hour
    });
    if (!res.ok) {
      return NextResponse.json({ error: `TMDB returned ${res.status}` }, { status: 502 });
    }

    const data: { results: TmdbMovie[]; page: number; total_pages: number } =
      await res.json();

    return NextResponse.json({
      page: data.page,
      totalPages: Math.min(data.total_pages, 500),
      movies: data.results.map((m) => ({
        id: m.id,
        title: m.title,
        overview: m.overview,
        poster: m.poster_path ? `${IMAGES}${m.poster_path}` : null,
        year: m.release_date?.slice(0, 4) || null,
        rating: m.vote_average,
        genreIds: m.genre_ids,
      })),
    });
  } catch {
    return NextResponse.json({ error: "Could not reach TMDB" }, { status: 502 });
  }
}