# Policy Management API

Node.js, Express and MongoDB service that imports an insurance policy sheet, searches and aggregates
policies, restarts itself under high CPU load and stores messages at a scheduled time.

## Run it

Needs Node.js 20.19+ and a running MongoDB.

```bash
npm install
cp .env.example .env   # then set MONGO_URI
npm start
```

`npm test` runs the test suite. It downloads and starts its own temporary MongoDB.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/upload` | Import a `.csv` or `.xlsx` file (form field `file`, up to 25 MB) |
| GET | `/api/policies/search?username=` | Policies of users whose first name contains the text |
| GET | `/api/policies/aggregate` | Policies grouped by user, with count and total premium |
| POST | `/api/messages` | Schedule a message |
| GET | `/api/messages` | Messages already inserted |
| GET | `/api/messages/scheduled` | Messages still waiting |
| GET | `/api/system/cpu` | Current CPU usage of the server |

Search and aggregate accept `page` (default 1) and `limit` (default 20, max 100).

```bash
curl -F "file=@sample/policies.csv" http://localhost:3000/api/upload
curl "http://localhost:3000/api/policies/search?username=asha"
curl "http://localhost:3000/api/policies/aggregate?page=1&limit=10"
curl -X POST http://localhost:3000/api/messages \
  -H "Content-Type: application/json" \
  -d '{"message":"Renewal reminder","day":"2030-01-03","time":"10:30"}'
```

`day` is `YYYY-MM-DD` or a weekday name (its next occurrence). `time` is 24-hour `HH:mm` or `HH:mm:ss`.
Both are read in the server's time zone, which `TZ` can override. Send `utcOffsetMinutes` (for example
`330` for India) to have them read in the caller's time zone instead.

The files in `sample/` contain made-up data.

The web front end is in [policy-management-web](https://github.com/TusharPachouri/policy-management-web).

## Deploy on Vercel

1. Create a MongoDB Atlas database and allow access from anywhere (`0.0.0.0/0`), because Vercel has no fixed IP.
2. Import this repository in Vercel and keep the default settings.
3. Add the environment variable `MONGO_URI` (`MONGODB_URI` also works), then deploy.

The deployed API is public and has no login, so only import made-up data there.

Vercel runs the app as a function per request through `api/index.js`, not as a permanent server, so:

- The CPU monitor and restart do not run there. Use `npm start` on a normal server or locally for them.
- Scheduled messages are inserted by the first request after their time, not by a timer.
- Vercel limits a request to 4.5 MB, so larger sheets cannot be uploaded there.

## Collections

| Collection | Fields |
| --- | --- |
| `agents` | name |
| `users` | firstName, dob, address, phone, state, zipCode, email, gender, userType |
| `accounts` | accountName, userId |
| `lobs` | categoryName |
| `carriers` | companyName |
| `policies` | policyNumber, startDate, endDate, premiumAmount, categoryId, companyId, userId, agentId |
| `scheduled_messages` | message, runAt |
| `messages` | message, scheduledFor, insertedAt |

## How it works

**Upload.** A worker thread parses the file and writes it in batches of 500, so the main thread keeps
serving requests. Writes are upserts on unique keys, so uploading a file twice creates no duplicates.
Rows with missing or invalid required values are skipped and listed in the response. A user is identified
by email and first name together, because different people in the source sheet share an email.

**CPU restart.** `src/index.js` is a small supervisor that runs the server as a child process. A thread
inside the server samples its CPU usage every second. When the average of the last 5 samples reaches 70%,
the server finishes open requests and exits, and the supervisor starts a new one. Because the
measurement runs in its own thread, it also works when the event loop is blocked; the process is then
ended by force after 10 seconds. 100% means one full CPU core. To see a restart without heavy load, set
`CPU_THRESHOLD=1` and send some requests.

**Scheduled messages.** A message is first saved in `scheduled_messages` and moved to `messages` when it
is due, checked every second. Since it is stored in the database, it survives a restart. If the server was
down at the due time, the message is inserted as soon as it is back.

## Limits

There is no authentication, so do not expose the service publicly as it is.

Import work counts towards the server's CPU usage. The 1,200-row source sheet takes about 1.5 seconds, but a
file with tens of thousands of rows can keep usage above 70% long enough to trigger a restart partway.
Raise `CPU_THRESHOLD` or `CPU_WINDOW_SAMPLES` for such files; uploading the file again is safe.
