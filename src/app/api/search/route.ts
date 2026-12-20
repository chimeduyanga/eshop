import { NextResponse, type NextRequest } from "next/server";
import { searchSuggestions } from "@/server/catalog";

// Live suggestions for the header combobox. Public catalog data only; results are cached per query.
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ products: [], categories: [] });
  return NextResponse.json(await searchSuggestions(q));
}
