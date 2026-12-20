# Docker attack lab on a free Google Cloud VM

Runs `docker-components/`, `docker-orchestrator/` and `attack-scripts/` on one Google Cloud
**Free Tier** e2-micro VM. The VM has **no public IP**: you reach it through Google's
Identity-Aware Proxy (IAP), and nothing on it is reachable from the internet. That keeps the
deliberately vulnerable containers private, and it keeps the VM free.

## What stays free, and why

Checked against Google's pages in December 2026
([Free Tier](https://docs.cloud.google.com/free/docs/free-cloud-features),
[network pricing](https://cloud.google.com/vpc/network-pricing)). Google can change these with
30 days' notice.

| Item | Free Tier allowance | What the scripts do |
|---|---|---|
| VM | One e2-micro per **billing account** per month, in us-west1, us-central1 or us-east1 | One e2-micro in `us-central1` by default; refuses to create a second one in the project |
| Disk | 30 GB-months of **standard** persistent disk | 20 GB `pd-standard` (gcloud's default, `pd-balanced`, is not free) |
| Public IPv4 | **Not free**: $0.005/hour after 1 free hour per month per account (about $3.60/month if left on) | Attached only while setup downloads Docker and base images (about 20–40 minutes), then removed, even if setup fails |
| SSH | IAP TCP forwarding is free | Firewall allows port 22 only from IAP's range `35.235.240.0/20` |
| Outbound traffic | 1 GB/month | Little: the lab has no internet access after setup |
| Not used | | No service account, snapshots, Cloud NAT, load balancer, static IP or GPUs |

Things only you can control:
- **A billing account is required**, even for the Free Tier. On a new account you start on the
  90-day Free Trial with $300 credit, and nothing is charged unless you upgrade to a paid account.
  When the trial ends without an upgrade, the VM is stopped and later deleted. To keep the lab
  past 90 days, upgrade; the Free Tier then still applies, and only usage above it is billed.
- **One free e2-micro per billing account,** across all your projects. Don't run another one elsewhere.
- **Set a budget alert** (Billing > Budgets & alerts, for example $1). It warns you; it does not stop charges.
- **Re-running setup reattaches the public IP briefly.** Once or twice a month stays within the free hour.

## Prerequisites (on your Mac)

1. A Google Cloud project with billing enabled.
2. The Google Cloud CLI: `brew install --cask google-cloud-sdk`, then `gcloud auth login`.

## Create

```bash
PROJECT=your-project-id ./deploy/gcp-lab/create-vm.sh
# optional: REGION=us-east1 (us-west1, us-central1, us-east1 only), VM=insightx-lab
```

The script:
1. Creates a private network that only lets SSH in from IAP.
2. Creates the VM with a temporary public IP.
3. Uploads the lab and runs `setup-vm.sh` on it: 2 GB swap, Docker, and the four lab images.
4. Removes the public IP.

It is safe to re-run.

## Using the lab

```bash
gcloud compute ssh insightx-lab --zone us-central1-a --project your-project-id --tunnel-through-iap
cd /opt/insightx-lab/docker-orchestrator
python3 test_components.py     # starts the web and database containers
```

Lab ports listen on the VM's loopback only (`LAB_BIND_HOST=127.0.0.1`), and each container has a
memory cap (`LAB_MEMORY_LIMITS`). Both are set in `/etc/profile.d/insightx-lab.sh`. To open the
vulnerable web server in your browser, tunnel it:

```bash
gcloud compute ssh insightx-lab --zone us-central1-a --project your-project-id \
  --tunnel-through-iap -- -N -L 8080:127.0.0.1:8080
# then open http://localhost:8080 (test_components.py publishes the web server on 8080;
# environments created by orchestrator.py publish it on 80, so use -L 8080:127.0.0.1:80 for those)
```

With 1 GB of RAM, run one environment at a time. Stop containers when you are done
(`cleanup_environment`, or `docker rm -f $(docker ps -aq)`).

Read [`docker-orchestrator/README.md`](../../docker-orchestrator/README.md) for what the lab really does.
Most attacks are mocked, and nothing in the web app calls the lab. Keep attack scripts pointed at
the lab's own containers only, and follow Google Cloud's acceptable use policy.

## Remove everything

```bash
PROJECT=your-project-id ./deploy/gcp-lab/teardown.sh
```

## Live lab (web app → VM over HTTPS)

This part is **not free**: a static external IPv4 attached to the VM costs about $0.005/hour
(about $3.65/month). Everything else above stays within the free tier.

| Piece | Value |
|---|---|
| Static IP | `insightx-lab-ip` (STANDARD tier, us-central1) |
| Domain | `insightx.voidcraft.work`, an A record pointing at the static IP |
| Firewall | `insightx-lab-net-allow-web`: tcp 80/443 from anywhere, to VMs tagged `lab-web` |
| Front end | Caddy (automatic Let's Encrypt HTTPS) → `127.0.0.1:8090` |
| Control API | `docker-orchestrator/lab_api.py`, systemd unit `insightx-lab-api`, user `insightx-lab` |
| Secret | `/etc/insightx-lab/lab-api.env` (root only); same value as `LAB_SHARED_SECRET` on Vercel |

Install or update it (from the Mac, after `create-vm.sh`):

```bash
umask 077; printf 'LAB_SHARED_SECRET=%s\n' "$(openssl rand -hex 32)" > lab-api.env   # new secret
COPYFILE_DISABLE=1 tar --no-xattrs -czf lab-api.tar.gz --exclude __pycache__ --exclude 'test_*.py' \
  docker-orchestrator docker-components/attacker deploy/gcp-lab/lab-firewall.sh lab/tests
gcloud compute scp --zone us-central1-a --tunnel-through-iap lab-api.tar.gz lab-api.env \
  deploy/gcp-lab/setup-lab-api.sh insightx-lab:/tmp/
gcloud compute ssh insightx-lab --zone us-central1-a --tunnel-through-iap \
  --command "sudo bash /tmp/setup-lab-api.sh insightx.voidcraft.work"
# then put the same secret in Vercel (LAB_SHARED_SECRET) and delete lab-api.env
```

Safety:
- Only `/health` is open. Every other endpoint needs a 60-second, single-use token signed with
  `LAB_SHARED_SECRET` (`X-Gateway-Token`, `docker-orchestrator/gateway_token.py`); without a configured secret the API
  refuses everything. The web app signs requests server-side, for signed-in users only.
- Lab containers publish **no** host ports (`LAB_PUBLISH_PORTS=false`); they are reachable only on
  their own Docker network. Only Caddy listens publicly.
- One environment at a time (1 GB VM), owned by one user, removed after 15 minutes
  (`LAB_ENV_TTL_SECONDS`). At most one container per type: firewall, web server, database, workstation.
- Each lab network is **internal** and sits on a /24 of `10.213.0.0/20`. The host firewall
  (`lab-firewall.sh`, installed as `breachboard-lab-firewall`) drops all traffic from that range to the VM
  itself (`INPUT`) and all forwarded traffic except within one lab's /24 (`DOCKER-USER`). Internal networks
  alone did **not** stop containers reaching the VM's SSH and Caddy ports (audit E, 20 Dec 2026). The rules are
  applied at boot, when Docker restarts and before the Lab API starts, and checked every minute; the Lab API
  refuses to start a lab unless the last check passed. Verify with `sudo bash lab/tests/containment_test.sh`.
- Lab databases keep their files on tmpfs, and containers are removed with their volumes. A separate
  reaper (`breachboard-lab-reaper.timer`, every 5 minutes) removes labelled lab resources older than 20
  minutes even if the Lab API has crashed.
- Attacks are **real**. Each one runs in a throwaway `insightx/attacker` container
  (`docker-components/attacker/lab_attacks.py`) attached only to that lab's network: no capabilities,
  read-only filesystem, 160 MB memory, 64 processes, removed afterwards. It contacts only the lab's own
  container IPs, never writes data (SELECT-only SQL, a fixed list of SSH commands, no persistence) and masks
  passwords, card numbers and SSNs in its output.

| Attack | What it really does |
|---|---|
| `port_scan` | TCP connect scan of 13 common ports on every container, banner grab |
| `brute_force` | Small default-credential lists against MySQL, SSH and FTP; checks the firewall API for missing auth |
| `sql_injection` | Injection probes against the web server's HTTP endpoints, then reads the database (row counts and a masked sample of sensitive columns) with weak credentials |
| `lateral_movement` | SSH into the workstation with weak credentials, then query the database from there |

The old `attack-scripts/` are not used (they targeted `localhost` and included destructive payloads).

To stop paying for the IP but keep the VM: detach and release it
(`gcloud compute instances delete-access-config insightx-lab --zone us-central1-a --access-config-name external-nat`
then `gcloud compute addresses delete insightx-lab-ip --region us-central1`).
