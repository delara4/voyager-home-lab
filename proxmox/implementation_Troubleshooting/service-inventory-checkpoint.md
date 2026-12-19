# Voyager API — Service Inventory Checkpoint

| Field | Details |
|---|---|
| Period | November–December 2026 |
| Status | Read-only inventory feature verified on Rocky |
| Commits | `7ab2434` (feature), `2c0f556` (unit names) |

## Goal

With the API hosted and recoverable, I wanted it to do something useful for the lab. I added a read-only inventory of the lab's services, and kept the logic separate from Express so it could be tested on its own. This also defined the data shape that PostgreSQL will store next.

## What I added

| Component | Purpose |
|---|---|
| `data/services.json` | The inventory itself: five lab services, each with the same eight fields (id, name, host, kind, port, managedBy, healthUrl, docs). It records what should exist, not whether it is running. |
| `inventory.js` | Reads the file once at startup, checks every record, and answers two lookups: `list()` for all services and `get(id)` for one. It contains no Express code. |
| Validation in `inventory.js` | Every field must be present, unknown fields such as typos are rejected, ids must be unique lowercase slugs, and ports must be 1–65535 or null. An invalid file stops the API at startup with an error naming the bad record. |
| Routes in `server.js` | `GET /services` returns all services. `GET /services/:id` returns one, or HTTP 404 with a JSON error. The startup log reports how many services loaded. |
| `test/inventory.test.js` | 14 tests, run with `npm test`. One checks the real `services.json`, so a bad edit fails before deployment. |
| API README | Documents the new routes and fields, and adds `inventory.js` and `data/` to the deployment copy steps. |

## Verification

| Check | Result |
|---|---|
| npm test | 14 pass, exit 0 |
| Journal at startup | "Loaded 5 services from inventory" |
| GET /services | HTTP 200, 5 services |
| GET /services/voyager-api | HTTP 200, single service |
| GET /services/nope | HTTP 404, JSON error body |
| GET /health | HTTP 200 |

## Break safely: missing inventory.js

I tested what would happen to the service if a file it depends on was accidentally deleted. I predicted systemd would keep restarting it forever.

I deleted `inventory.js` from the deployment directory. The running API was not affected, because Node had already loaded the file into memory. The failure appeared only when I restarted the service.

According to journalctl, the service then failed with `Error: Cannot find module './inventory'` and restarted over and over: error, exit, restart. The restart counter rose every 3 seconds and reached 23 in about 70 seconds without stopping.

| Setting | Value |
|---|---|
| RestartSec | 3 |
| StartLimitIntervalUSec | 10s |
| StartLimitBurst | 5 |

With a restart every 3 seconds, the service makes at most 4 start attempts in any 10-second window, so it never reaches the limit of 5 that would stop the cycle. Based on these limits, I expect the loop would have continued indefinitely if I had not restored the file and restarted the service. After recovery, the journal showed `Loaded 5 services from inventory`.

Restarting only helps with temporary failures. A missing file is a permanent problem, so repeated restarts just hid it.

## Data edit: systemd unit names

I found each unit name by running `systemctl list-units --type=service` on each host.

| Host | Unit |
|---|---|
| Rocky | sshd.service |
| Proxmox host | ssh.service, pveproxy.service |

The API showed the old values until restarted, because the file is read once at startup. I predicted this before testing it.

## Lessons learned

- A running process loads its code and data into memory at startup. Deleting or changing a file on disk does not affect it until the service restarts.
- `Restart=on-failure` recovers from temporary failures, such as a crashed or killed process. It cannot fix a permanent problem like a missing file; it only repeats the failure.
- The tests ran without Express because they only load `inventory.js`, which uses Node's built-in modules. Express is loaded only by `server.js`, which the tests never touch.
- Service names differ between distributions: `sshd.service` on Rocky, `ssh.service` on Debian/Proxmox. I checked each host instead of assuming.

## Future work

- PostgreSQL persistence.
- A deploy script, so a forgotten `cp` step cannot cause the missing-file failure I tested.
- Make the health-check script check the response body, not just the HTTP status.
- Add `healthUrl` values for the other services.
