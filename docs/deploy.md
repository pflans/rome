# Hosting the game in Portainer

The game is a static web page: the rules run in the browser and saves live in the browser's local storage. The container is nginx serving the built client.

Portainer builds the image from this repository and redeploys it whenever `main` changes. The image build runs every test and the typecheck first. If they fail, the build fails and the game already running stays up.

## What you need

- A Portainer environment running standalone Docker (not Swarm). Portainer builds the image from the compose file, and building only works on standalone Docker.
- A GitHub token that can read this private repository.

## 1. Create a GitHub token

1. On GitHub, go to Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
2. Under Repository access, choose "Only select repositories" and pick `pflans/rome`.
3. Under Repository permissions, set Contents to "Read-only". Nothing else is needed.
4. Copy the token.

## 2. Add the stack in Portainer

1. In Portainer, open your environment → Stacks → Add stack.
2. Name: `rome`.
3. Build method: **Repository**.
4. Repository URL: `https://github.com/pflans/rome`.
5. Repository reference: `refs/heads/main`.
6. Compose path: `docker-compose.yml`.
7. Turn on **Authentication**. Username: `pflans`; personal access token: the token from step 1.
8. Turn on **GitOps updates**:
   - Mechanism: **Polling**.
   - Fetch interval: `5m`.
9. Optional, under Environment variables: `ROME_PORT` = the port to open on the host. The default is `8080`.
10. Deploy the stack.

The first deploy builds the image, which takes a few minutes. Then open `http://<your-server>:8080`.

## How updates happen

Every 5 minutes Portainer checks `main`. When it finds a new commit, it pulls the repository and redeploys the stack. Because the compose file sets `pull_policy: build`, the redeploy rebuilds the image from the new source and replaces the container.

If a build fails (for example a failing test), Portainer reports the error. The previous container keeps running.

**Faster updates (optional):** if your Portainer is reachable from the internet, set the GitOps mechanism to **Webhook** instead of Polling and copy the URL Portainer shows. Then on GitHub, open the repository's Settings → Webhooks → Add webhook, paste the URL, choose "Just the push event", and save. Each push to `main` then redeploys within seconds.

## Checking a change before it deploys

GitHub Actions (`.github/workflows/ci.yml`) runs the tests, the typecheck and a test build of the image on every push and pull request. Its result is on the repository's Actions tab.

## Notes

- Saved games live in each player's browser. They survive redeploys, as long as the address stays the same. When a release changes the save format (the `version` in a save), older saves are rejected with "That save couldn't be loaded".
- To deploy something other than `main`, change the repository reference in the stack.
