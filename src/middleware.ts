import { NextResponse, type NextRequest } from "next/server";
export async function middleware(req: NextRequest) {
  const base = process.env.API_BASE_URL;
  if (!base) {
    return req.cookies.get("ps_demo")?.value === "out"
      ? NextResponse.redirect(new URL("/login", req.url))
      : NextResponse.next();
  }
  try {
    const me = await fetch(base.replace(/\/$/, "") + "/api/auth/me", {
      headers: { cookie: req.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (me.status === 401 || me.status === 403)
      return NextResponse.redirect(new URL("/login", req.url));
  } catch {
    /* A disconnected counter must still be able to compose and print. */
  }
  return NextResponse.next();
}
export const config = {
  matcher: ["/dashboard", "/aadhaar", "/passport", "/history", "/settings"],
};
