import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Public: landing, invite pages (name list), Clerk pages, the public join API, and the
// anonymous Santa thread (authorised by santa token, called WITHOUT cookies on purpose).
const isPublic = createRouteMatcher([
  "/",
  "/join/(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/join/(.*)", // GET is public; the claim (POST) checks auth itself
  "/api/santa-thread",
]);

export default clerkMiddleware(async (auth, req) => {
  // The claim endpoint lives under /api/join but needs a session — it checks auth itself.
  if (!isPublic(req)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
