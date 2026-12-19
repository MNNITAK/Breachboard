#!/usr/bin/env bash
# Creates the Docker attack lab on a Google Cloud Free Tier e2-micro VM.
#
#   PROJECT=my-project-id ./deploy/gcp-lab/create-vm.sh
#
# Stays inside the Free Tier (see README.md):
#   - one e2-micro, in us-west1 / us-central1 / us-east1 only
#   - 20 GB *standard* persistent disk (the Free Tier covers 30 GB of pd-standard only;
#     gcloud's default disk type, pd-balanced, is not free)
#   - a public IPv4 address only during setup, then removed. A public IPv4 on a VM costs
#     $0.005/hour after one free hour per month, so the VM runs without one. Setup takes
#     about 20-40 minutes; the IP is removed even if setup fails.
#   - SSH only through Identity-Aware Proxy (free); no port is open to the internet
#   - no service account, no snapshots, no NAT, no load balancer
set -euo pipefail

PROJECT="${PROJECT:?Set PROJECT to your Google Cloud project id}"
REGION="${REGION:-us-central1}"
ZONE="${ZONE:-${REGION}-a}"
VM="${VM:-insightx-lab}"
NET="insightx-lab-net"
SUBNET="${NET}-${REGION}"

case "$REGION" in
  us-west1|us-central1|us-east1) ;;
  *) echo "The Free Tier e2-micro is only free in us-west1, us-central1 or us-east1 (got $REGION)." >&2; exit 1 ;;
esac

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/deploy/gcp-lab"
gc() { gcloud --project "$PROJECT" --quiet "$@"; }

echo "==> Checks"
gc services enable compute.googleapis.com iap.googleapis.com
others="$(gc compute instances list --filter='machineType~e2-micro' --format='value(name)' | grep -vx "$VM" || true)"
if [ -n "$others" ]; then
  echo "This project already has an e2-micro ($others). The Free Tier covers one e2-micro per" >&2
  echo "billing account, so a second one would be billed. Stopping." >&2
  exit 1
fi

echo "==> Private network: only Identity-Aware Proxy may reach SSH"
gc compute networks describe "$NET" >/dev/null 2>&1 ||
  gc compute networks create "$NET" --subnet-mode=custom
gc compute networks subnets describe "$SUBNET" --region "$REGION" >/dev/null 2>&1 ||
  gc compute networks subnets create "$SUBNET" --network "$NET" --region "$REGION" --range 10.80.0.0/24
gc compute firewall-rules describe "${NET}-allow-iap-ssh" >/dev/null 2>&1 ||
  gc compute firewall-rules create "${NET}-allow-iap-ssh" --network "$NET" --direction INGRESS \
    --action ALLOW --rules tcp:22 --source-ranges 35.235.240.0/20 \
    --description "SSH from Google Identity-Aware Proxy only"

has_public_ip() {
  [ -n "$(gc compute instances describe "$VM" --zone "$ZONE" --format='value(networkInterfaces[0].accessConfigs[0].natIP)' 2>/dev/null)" ]
}
# The live lab (setup-lab-api.sh) uses a reserved static IP, insightx-lab-ip. When it
# exists the VM keeps its address; otherwise the temporary setup address is removed.
has_static_ip() {
  gc compute addresses describe insightx-lab-ip --region "$REGION" >/dev/null 2>&1
}
remove_public_ip() {
  if has_static_ip; then
    echo "==> Keeping the reserved static IP (live lab)"
  elif has_public_ip; then
    echo "==> Removing the public IPv4 address (the VM keeps running without one)"
    gc compute instances delete-access-config "$VM" --zone "$ZONE" --access-config-name "external-nat" ||
      gc compute instances delete-access-config "$VM" --zone "$ZONE" --access-config-name "External NAT"
  fi
}
started=$(date +%s)
trap 'remove_public_ip; echo "Public IP was attached for $(( ($(date +%s) - started) / 60 )) minutes."' EXIT

echo "==> VM (e2-micro, pd-standard 20 GB, temporary public IPv4 for setup)"
if ! gc compute instances describe "$VM" --zone "$ZONE" >/dev/null 2>&1; then
  gc compute instances create "$VM" --zone "$ZONE" \
    --machine-type e2-micro --provisioning-model STANDARD \
    --subnet "$SUBNET" --network-tier PREMIUM \
    --image-family debian-12 --image-project debian-cloud \
    --boot-disk-type pd-standard --boot-disk-size 20GB \
    --no-service-account --no-scopes \
    --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring \
    --metadata enable-oslogin=TRUE
fi
# Re-runs: the IP was removed last time; setup needs it again briefly.
if ! has_public_ip; then
  gc compute instances add-access-config "$VM" --zone "$ZONE" --access-config-name "external-nat"
fi

echo "==> Waiting for SSH through IAP"
for i in $(seq 1 30); do
  gc compute ssh "$VM" --zone "$ZONE" --tunnel-through-iap --command true >/dev/null 2>&1 && break
  [ "$i" = 30 ] && { echo "SSH through IAP did not come up." >&2; exit 1; }
  sleep 10
done

echo "==> Uploading the lab"
bundle="$(mktemp -d)/insightx-lab.tar.gz"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$bundle" -C "$ROOT" --exclude '__pycache__' --exclude 'data' \
  docker-components docker-orchestrator attack-scripts
gc compute scp --zone "$ZONE" --tunnel-through-iap "$bundle" "$HERE/setup-vm.sh" "$VM":/tmp/

echo "==> Installing Docker and building the lab images on the VM (slow on an e2-micro)"
gc compute ssh "$VM" --zone "$ZONE" --tunnel-through-iap --command "sudo bash /tmp/setup-vm.sh" \
  -- -o ServerAliveInterval=30 -o ServerAliveCountMax=10

echo
echo "Done. The VM has no public IP; nothing on it is reachable from the internet."
echo "Connect:  gcloud compute ssh $VM --zone $ZONE --project $PROJECT --tunnel-through-iap"
echo "Then see deploy/gcp-lab/README.md (\"Using the lab\")."
