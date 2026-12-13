/**
 * Read-only external deployment smoke test for the repository's claimed
 * Vercel hostname. Never accesses a protected page or transmits secrets.
 */
const SITE = "https://judicator-docs.vercel.app";
const marker = "judicator-supabase-project2-20261213";
const check = async (pathname) => {
  const url = new URL(pathname, SITE);
  const res = await fetch(url, {
    headers: { "User-Agent": "VigilOS-Deployment-Checker/1.0", "Accept": "*/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(14000),
  });
  const text = await res.text();
  console.log(`${url.pathname}: HTTP ${res.status}, final host ${new URL(res.url).host}, ${text.length} characters`);
  if (!res.ok) throw Error(`Deployment check: ${pathname} returned HTTP ${res.status}`);
  if (new URL(res.url).hostname !== "judicator-docs.vercel.app") {
    throw Error("Website unexpectedly redirects outside the expected Vercel hostname.");
  }
  return { res, text };
};
try {
  const result = await check("/deployment-check.json");
  let json;
  try { json = JSON.parse(result.text); } catch { throw Error("Expected deployment-check.json, but received a non-JSON response (possibly an outdated site)."); }
  if (json.releaseMarker !== marker || json.repository !== "pranavkadam-cs/judicator-docs") {
    throw Error("Public website does not contain the current GitHub release marker.");
  }
  const login = await check("/login");
  if (!/Vigil[.]OS|vigil[.]os|VIGIL\.OS/i.test(login.text)) {
    throw Error("Current deployed login page does not identify Vigil.OS.");
  }
  console.log("PASS: Public Vercel hostname serves current GitHub release marker and Vigil.OS login HTML.");
  console.log("WEBSITE_URL=" + SITE);
} catch (error) {
  console.error("NOT VERIFIED: Vercel website has not been confirmed to serve the current GitHub build.");
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
