# Actions only the project owner can take

These need your accounts or your approval. Do them in this order. Tell Claude Code when each one is done, so that
`docs/remediation-status.md` can be updated. MongoDB stays disconnected until 0.1 and 0.2 are confirmed.

Secrets are referred to below only by their first characters. Never paste a full secret into chat, an issue or a
commit.

---

## 0.1 Rotate the MongoDB password

The leaked connection string (starting `mongodb+srv://`, cluster `cluster0.ttdy0sm`) is in the git history of
`.env.local` (6 historic versions).

1. Sign in at https://cloud.mongodb.com and open the project that owns `cluster0`.
2. **Security → Database Access.** Find the user named in the leaked string. Click **Edit → Edit Password →
   Autogenerate Secure Password**, copy it to your password manager, then **Update User**.
3. If that user isn't needed any more, delete it instead and create a new one with only
   **readWrite** on the one database the app uses (`insightx` by default).
4. **Check for misuse.**
   - **Project → Activity Feed:** look for user, network-access or cluster changes you didn't make.
   - **Cluster → Metrics:** look for connections or operations at times nobody was using the app.
   - Per-connection access logs (**Database Access History**) are only on dedicated clusters (M10 and up). On the
     free M0 tier you can't see who logged in. In that case treat the old data as possibly read.
5. **Security → Network Access.**
   - If the list contains `0.0.0.0/0` (allow from anywhere), the password is the only protection.
   - Vercel Hobby functions don't have fixed outgoing IP addresses, so an IP allow-list can't cover them.
   - Your options:
     - (a) Keep `0.0.0.0/0` with the new strong password, and record it as an accepted risk.
     - (b) Move the database calls to a host with a fixed IP. The lab VM has one, but that mixes concerns.
     - (c) Use Vercel's Secure Compute (paid).
   - Tell Claude Code which you choose.
6. Don't paste the new connection string into chat. Put it into `client/src/my-next-app/.env.local` as `MONGO_URI=`
   yourself, or add it in the Vercel dashboard (**Project insightx → Settings → Environment Variables →
   MONGO_URI**, Production, Sensitive).

## 0.2 Revoke the leaked GitHub token and the old Groq key

**GitHub token** (starts `ghp_caSA`, in the history of `repo_check/.env`)

1. Sign in to the GitHub account that created it: **Settings → Developer settings → Personal access tokens →
   Tokens (classic)**.
2. Find the token by its last-used date and scopes, then click **Delete**. If you can't tell which one it is, delete
   all classic tokens you don't recognise.
3. **Settings → Security log:** filter by `action:oauth_access` and `action:personal_access_token` and look for use
   you don't recognise. For the `MNNITAK` organisation, an owner can also check **Organization settings → Audit
   log**.
4. If you need a token again, create a **fine-grained** one, limited to the single repository, with the fewest
   permissions and an expiry date.

**Old Groq key** (starts `gsk_ySlm`, in the history of `test_1/.env`, `test_1/agents/check_agent.py`,
`backend/api/security_agent.py` and `backend/README.md`)

1. Sign in at https://console.groq.com → **API Keys**.
2. Delete the key whose prefix matches `gsk_ySlm`. If it's already gone, nothing to do.
3. The key the app uses now (`gsk_643G…`) was pasted into a chat on 20 Dec 2026. It's not in git, but it is in that
   chat's history. Replacing it is optional and cheap: create a new key, put it into `backend/.env`, and ask Claude
   Code to update Vercel.

## 0.3 Clean the git history (only after 0.1 and 0.2)

**Why rotation comes first:** the old values are already public in the history on GitHub, and cleaning the history
doesn't un-leak them. Rotation makes them useless; cleaning only stops new readers finding them.

**What cleaning involves:**
- It rewrites every commit hash and needs a **force-push**, which you must approve.
- Everyone with a clone has to re-clone.
- GitHub also keeps old commits reachable through pull-request refs and caches. After the force-push, ask GitHub
  Support to remove cached views: https://support.github.com → "Remove sensitive data".
- Forks keep their own copies.

**Paths that contain the leaked values** (found with `git grep` over every commit):

| Secret | Paths |
|---|---|
| MongoDB connection string | `.env.local` |
| GitHub token | `repo_check/.env` |
| Old Groq key | `test_1/.env`, `test_1/agents/check_agent.py`, `backend/api/security_agent.py`, `backend/README.md` |

**Prepared commands.** Run them in a fresh mirror clone, not in your working copy. The replacement rules are
patterns, so no secret value is ever written to disk.

```bash
pip install git-filter-repo            # or: brew install git-filter-repo
git clone --mirror https://github.com/MNNITAK/h9 h9-clean.git
cd h9-clean.git

# 1. Drop the env files from every commit
git filter-repo --invert-paths \
  --path .env.local --path repo_check/.env --path test_1/.env

# 2. Redact the values wherever else they appear
cat > ../redact.txt <<'EOF'
regex:mongodb\+srv://[^:/\s"'<>]+:[^@\s"'<>]+@==>mongodb+srv://REDACTED:REDACTED@
regex:ghp_[A-Za-z0-9]{36}==>ghp_REDACTED
regex:github_pat_[A-Za-z0-9_]{40,}==>github_pat_REDACTED
regex:gsk_[A-Za-z0-9]{40,}==>gsk_REDACTED
EOF
git filter-repo --replace-text ../redact.txt

# 3. Check: this must print no findings (see 0.5 for installing gitleaks)
gitleaks git . --redact --config /path/to/repo/.gitleaks.toml

# 4. Only after you've approved it: overwrite GitHub
git push --force --mirror https://github.com/MNNITAK/h9
```

**Acceptance:** `gitleaks git` over the full history reports 0 findings. Until you run this, the item stays
"open (blocked on user)".

## 0.4 Move Clerk to production

Sign-in currently uses a Clerk **development** instance (`*.clerk.accounts.dev`, "Development mode" badge,
development keys `pk_test_`/`sk_test_`).

1. Open the Clerk dashboard for the application `insightx-auth`. It was created through the Vercel Marketplace, so
   you can also reach it from **Vercel → Integrations → Clerk → Manage**. Choose **Create production instance**.
2. Production domain: `breachboard.voidcraft.work`.
3. Clerk then lists DNS records, usually CNAMEs for `clerk.`, `accounts.`, `clkmail.` and two DKIM records. Add them
   in GoDaddy for `voidcraft.work`, exactly as shown, and wait until Clerk shows them as verified.
4. **Google sign-in:** production instances can't use Clerk's shared Google credentials.
   - In Google Cloud Console, create an OAuth client (type Web).
   - Use the redirect URI that Clerk shows.
   - Paste the client ID and secret into Clerk → **SSO connections → Google**.
   - Or turn Google sign-in off and keep email only.
5. In **Clerk → Domains / Paths**, allow only `breachboard.voidcraft.work`.
6. **Session settings:** set a session lifetime you're comfortable with (for example 7 days, inactivity timeout
   1 day) and turn on **multi-factor authentication** as an option for users.
7. Production keys start `pk_live_` and `sk_live_`. Don't paste them into chat.
   - If the Vercel integration syncs them, check **Vercel → insightx → Settings → Environment Variables** for
     Production.
   - If it doesn't, add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` there yourself (Production only,
     Secret key as Sensitive).
   - Then tell Claude Code to redeploy and check sign-in.
8. Users who signed up on the development instance won't exist in production; they have to sign up again.

## 0.5 Secret scanning (implemented by Claude Code)

**In place:**
- `.gitleaks.toml`: gitleaks' default rules, plus three documented false positives.
- `.pre-commit-config.yaml`: a gitleaks hook that blocks a commit containing a secret.
- CI:
  - the `gitleaks-changes` job in `.github/workflows/ci.yml` scans the commits in each push or pull request and
    fails on any finding;
  - `.github/workflows/secrets-history.yml` scans the **full** history weekly, and on demand.
    **It is expected to fail until 0.3 is done.** That's deliberate.

**To turn on the pre-commit hook on your machine:**

```bash
pip install pre-commit
pre-commit install          # from the repo root
```
