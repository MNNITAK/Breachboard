#!/usr/bin/env bash
# Deletes everything create-vm.sh and the live lab made: the VM (and its disk), the
# firewall rules, the static IP, the subnet and the network.  PROJECT=my-project-id ./deploy/gcp-lab/teardown.sh
set -euo pipefail
PROJECT="${PROJECT:?Set PROJECT to your Google Cloud project id}"
REGION="${REGION:-us-central1}"
ZONE="${ZONE:-${REGION}-a}"
VM="${VM:-insightx-lab}"
NET="insightx-lab-net"
gc() { gcloud --project "$PROJECT" --quiet "$@"; }

gc compute instances delete "$VM" --zone "$ZONE" --delete-disks all || true
gc compute firewall-rules delete "${NET}-allow-iap-ssh" || true
gc compute firewall-rules delete "${NET}-allow-web" || true
# The reserved static IP is billed even when unattached, so release it too.
gc compute addresses delete insightx-lab-ip --region "$REGION" || true
gc compute networks subnets delete "${NET}-${REGION}" --region "$REGION" || true
gc compute networks delete "$NET" || true
echo "Removed. Check Billing > Reports in the console to confirm nothing is left running."
