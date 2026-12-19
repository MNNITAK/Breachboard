# Docker lab (experimental)

This folder, together with `docker-components/` and `attack-scripts/`, is a standalone
prototype of a container-based security lab. **Nothing in the InsightX web app or its
backends calls it.** It has not been run end to end; the fixes noted below were made by
reading the code, on a machine without Docker.

## Safety

The images in `docker-components/` are vulnerable on purpose: default and empty
passwords, anonymous FTP, root SSH login, a database seeded with fake card numbers and
SSNs, and a firewall manager that starts in a permissive profile.

- Run them only on an isolated local Docker network on a machine you control.
- Do not publish their ports on a shared, cloud or internet-facing host. The
  orchestrator maps container ports to host ports on `LAB_BIND_HOST`, which defaults to
  `127.0.0.1` (loopback only); reach them through an SSH tunnel. Per-container memory caps
  can be set with `LAB_MEMORY_LIMITS` (for example `database_server=320m,web_server=64m`).
- To host it for free on Google Cloud without a public IP, see `deploy/gcp-lab/README.md`.
- Remove environments when finished (`cleanup_environment`).
- The scripts in `attack-scripts/` take their targets only from the containers of a lab
  environment and localhost. Keep it that way; do not point them at systems you do not own.

## What is real and what is not

| Piece | State |
|---|---|
| `orchestrator.py`: networks, image builds, containers, cleanup | Real Docker SDK calls. Unverified here. |
| `orchestrator.py`: `execute_attack` | **Real.** Runs `docker-components/attacker` (image `insightx/attacker`) on the environment's internal network only; read-only, limited to that lab's containers. Impact and recommendations come from what the attack found. `attack-scripts/` are no longer used. See `deploy/gcp-lab/README.md`. |
| `attack-scripts/` (`port_scan`, `brute_force`, `sql_injection`) | Real code that nothing calls. |
| `strategy.py` | Static catalogs (6 network templates, 5 attack scenarios, 3 defense strategies, 4 compliance frameworks). Its three functions are empty. |
| `strategy_implementation.py`: template deployment, attack scenarios | Calls the orchestrator API correctly as of this change. The scenarios name 74 attacks and only 3 have a script, so most phases stop with "Attack script not found". |
| `strategy_implementation.py`: defense strategies | **Not implemented.** `deploy_defense_strategy` raises `NotImplementedError`: the orchestrator has no way to deploy defense components and the images do not exist. |
| `strategy_implementation.py`: compliance tests | Placeholders that always pass, marked `simulated: True`. |

## Images

| Image | Should build? | Notes |
|---|---|---|
| `database_server` | Yes | MySQL 8 with the seeded vulnerable schema. |
| `web_server` | Yes | `webapp/index.php` (the SQL injection page) cannot execute: `nginx:alpine` has no PHP runtime, so it is served as a file. The Dockerfile also overwrites `webapp/index.html` with a generated page. `default.conf`, `nginx.conf`, `php.ini` and `start.sh` are unused. |
| `firewall` | Expected to, unverified | Removed `COPY` lines for files that were never committed; Flask now comes from `apk` because `pip` cannot install into Alpine's system Python. Changing iptables rules needs the container to run with `NET_ADMIN`, which the orchestrator does not set. |
| `user_workstation` | Expected to, unverified | Removed the nonexistent `rdp` package and `COPY` lines for missing directories; added `/run/sshd`. `supervisord.conf` starts SSH, Apache and the behaviour script but not vsftpd or xrdp. |

## Running

Needs Docker and `pip install docker pyyaml`. Importing `orchestrator.py` connects to
the Docker daemon immediately (a module-level instance is created).

```bash
cd docker-orchestrator
python test_components.py          # build and start the web and database images
python orchestrator.py             # create a 2-node environment, real port scan (needs insightx/attacker), clean up
python strategy_implementation.py  # deploy the e-commerce template, mocked scenario, clean up
```
