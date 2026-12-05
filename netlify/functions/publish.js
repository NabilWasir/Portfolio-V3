/* Netlify Function: saves Customize edits to GitHub as content.json.
 *
 * Required environment variables (Netlify > Site configuration > Environment variables):
 *   GITHUB_TOKEN      fine-grained token for this one repo, permission: Contents = Read and write
 *   GITHUB_REPO       "owner/repo", for example NabilWasir/Portfolio-Website-V2--
 *   PUBLISH_PASSWORD  a long password only you know (checked here on the server)
 * Optional:
 *   GITHUB_BRANCH     branch to commit to (default: main)
 *   CONTENT_PATH      file to write (default: content.json)
 */
const crypto = require("crypto");

const MAX_PAGE = 300000;   // characters per page
const MAX_TOTAL = 900000;  // characters for everything
const UNSAFE = [
  /<\s*(script|iframe|object|embed|link|meta|base|style)\b/i,
  /<[^>]*\son[a-z]+\s*=/i,
  /(href|src|action|formaction|xlink:href)\s*=\s*["']?\s*(javascript|vbscript)\s*:/i,
  /srcdoc\s*=/i
];

const reply = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(obj)
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));

function validate(content) {
  if (!content || typeof content !== "object" || !content.pages || typeof content.pages !== "object" || Array.isArray(content.pages)) {
    return "The content is not in the expected format.";
  }
  let total = 0;
  for (const [key, html] of Object.entries(content.pages)) {
    if (!/^[\w-]{1,40}$/.test(key)) return "A page name is not valid.";
    if (typeof html !== "string") return "A page is not text.";
    if (html.length > MAX_PAGE) return "The page \"" + key + "\" is too large. Use smaller images or image addresses.";
    total += html.length;
    if (UNSAFE.some((re) => re.test(html))) return "The page \"" + key + "\" contains script or unsafe markup, so it was not published.";
  }
  if (total > MAX_TOTAL) return "The content is too large to publish.";
  const a = content.auth;
  if (a != null && !(typeof a === "object" && ["u", "s", "a", "h"].every((k) => typeof a[k] === "string" && a[k].length < 200))) {
    return "The login data is not valid.";
  }
  return null;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Use POST." });

  const env = process.env;
  const missing = ["GITHUB_TOKEN", "GITHUB_REPO", "PUBLISH_PASSWORD"].filter((k) => !env[k]);
  if (missing.length) return reply(500, { error: "Publishing is not set up yet. Missing in Netlify: " + missing.join(", ") + "." });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { return reply(400, { error: "The request was not valid." }); }

  if (typeof body.password !== "string" || !same(body.password, env.PUBLISH_PASSWORD)) {
    await sleep(1200); // slows down password guessing
    return reply(401, { error: "Wrong publish password." });
  }

  const problem = validate(body.content);
  if (problem) return reply(400, { error: problem });

  const branch = env.GITHUB_BRANCH || "main";
  const path = env.CONTENT_PATH || "content.json";
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + path;
  const headers = {
    Authorization: "Bearer " + env.GITHUB_TOKEN,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "portfolio-customize-publish"
  };
  const explain = (status) =>
    status === 401 ? "GitHub rejected the token. It may be wrong or expired."
    : status === 403 ? "The GitHub token does not have permission. It needs Contents: Read and write."
    : status === 404 ? "GitHub could not find the repository or branch. Check GITHUB_REPO and GITHUB_BRANCH."
    : status === 409 || status === 422 ? "GitHub reported a conflict. Please try again."
    : "GitHub returned an error (" + status + ").";

  try {
    let existingSha;
    const get = await fetch(api + "?ref=" + encodeURIComponent(branch), { headers });
    if (get.status === 200) existingSha = (await get.json()).sha;
    else if (get.status !== 404) return reply(502, { error: explain(get.status) });

    const text = JSON.stringify({ version: 1, auth: body.content.auth || null, pages: body.content.pages }, null, 2) + "\n";
    const put = await fetch(api, {
      method: "PUT",
      headers: Object.assign({ "Content-Type": "application/json" }, headers),
      body: JSON.stringify({
        message: "Update site content from Customize",
        content: Buffer.from(text, "utf8").toString("base64"),
        branch,
        sha: existingSha
      })
    });
    if (!put.ok) return reply(502, { error: explain(put.status) });
    const out = await put.json();
    return reply(200, { ok: true, commit: out.commit && out.commit.html_url });
  } catch (e) {
    return reply(502, { error: "Could not reach GitHub. Please try again." });
  }
};
