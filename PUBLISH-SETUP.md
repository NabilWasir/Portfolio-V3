# One-time setup for the Publish button

The Publish button saves your edits to GitHub as `content.json`, and Netlify then
redeploys the live site (usually within a minute). Until this is set up, Publish
shows "not set up yet"; everything else in Customize still works.

## 1. Create a GitHub token (only for this repo)
1. GitHub > your profile picture > Settings > Developer settings >
   Personal access tokens > **Fine-grained tokens** > Generate new token.
2. Repository access: **Only select repositories** > choose this portfolio repo.
3. Permissions > Repository permissions > **Contents: Read and write**.
4. Generate and copy the token (shown once).

## 2. Add settings in Netlify
Netlify > your site > Site configuration > Environment variables > add:

| Name | Value |
| --- | --- |
| `GITHUB_TOKEN` | the token from step 1 |
| `GITHUB_REPO` | `your-github-username/your-repo-name` |
| `PUBLISH_PASSWORD` | a **long** password only you know (this is separate from the editor login) |
| `GITHUB_BRANCH` | optional, the branch Netlify deploys (default `main`) |

Then trigger a deploy (Deploys > Trigger deploy) so the function picks them up.

## 3. Use it
Log in with the pencil icon, edit, press **Publish**, enter the publish password.

## Notes
- Use a strong `PUBLISH_PASSWORD`. Unlike the editor login, this one is checked on
  the server and protects your live site. Do not reuse the editor password.
- The token never reaches the browser. It lives only in Netlify.
- Each publish is a normal commit to `content.json`, so you can undo it from GitHub history.
