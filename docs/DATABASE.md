# Database

MongoDB is optional. Without `MONGO_URI` the app works fully: architectures and versions are stored in the
browser's localStorage, and the persistence routes answer 503 with a clear message.

## Connection

- Driver: Mongoose 8, from the Next.js API routes (`client/src/my-next-app/lib/dbConnection.js`).
- `MONGO_URI` (connection string) and `DB_NAME` (optional; otherwise the database in the URI).
- One cached connection per server process, pool size 10, 5 second server-selection timeout.
- Models are registered once (`mongoose.models.X || mongoose.model(...)`), so hot reload does not fail.

## Collections

| Model | File | Holds |
|---|---|---|
| `ArchitectureStorage` | `lib/models/ArchitectureStorage.js` | One document per architecture: `user_id`, unique `architecture_id`, `current_metadata`, and a `versions[]` array of full snapshots (nodes, connections, zones, trigger) |
| `AttackSimulation` | `lib/models/AttackSimulation.js` | A configured attack and the architecture it targeted |
| `SelfHealing` | `lib/models/SelfHealing.js` | A healing session and its result |

Indexes on `ArchitectureStorage`: unique `architecture_id`; `{user_id, architecture_id}`;
`{user_id, current_metadata.company_name}`; `{created_at: -1}`; `{versions.is_current}`.

Connections store an optional `enhanced_config` object (the connection dialog's settings). It was added
to the schema in this release; older documents without it remain valid.

## Routes

All under the web app, not the analysis API.

| Route | Methods | Notes |
|---|---|---|
| `/api/health` | GET | Reports database status separately from app status |
| `/api/architectures` | GET, POST, PUT, DELETE | Lists are sorted by last update and limited |
| `/api/attacks` | GET, POST, PUT, DELETE | |
| `/api/healing` | GET, POST, PUT, DELETE | |

Behaviour: invalid input gets 400; `user_id` must be a plain short identifier, so query-operator objects
are rejected; updates and deletes are scoped to the given `user_id` (another user's id gets 404); no
database configured gets 503.

Verified against MongoDB 7 in Docker: create, list, update, cross-user update refused, operator injection
refused, delete. Only `/api/architectures` was exercised with writes; `/api/attacks` and `/api/healing`
were exercised for reads.

## Known limitations

1. **No authentication.** `user_id` comes from the client, so scoping by it is not a security boundary.
   Anyone who can reach the app can read or change any architecture by supplying its owner's id. This is
   the main blocker for a shared deployment (`SECURITY.md`).
2. **The UI writes to MongoDB but reads from localStorage.** Save posts to `/api/architectures` in the
   background; Load lists what is in the browser. The database is a backup copy, not the source of truth.
3. **Versions are embedded.** Every save appends a full snapshot to `versions[]`. MongoDB caps a document at
   16 MB, so an architecture saved many hundreds of times will eventually fail to save. There is no pruning.
4. **Concurrent edits are last-write-wins.** Two tabs updating the same architecture both append a version;
   neither is lost, but `current_metadata` reflects whichever finished last.
5. **No migrations framework.** None has been needed: the only schema change so far is an added optional
   field.

## Backup and restore

- Atlas: enable continuous backup on the cluster.
- Self-hosted:

```bash
mongodump   --uri "$MONGO_URI" --archive=insightx-$(date +%F).gz --gzip
mongorestore --uri "$SCRATCH_URI" --archive=insightx-2026-11-21.gz --gzip   # restore into a scratch database first
```

Neither procedure was run during this work. Test a restore before relying on it.

## Auth service database

`backend-auth` uses its own database (`MONGODB_URL`) with `User`, `Company` and `Otp` collections.
One-time codes are stored hashed with an expiry and an attempt counter. It shares nothing with the main app.
