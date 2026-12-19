#!/usr/bin/env bash
# One-time server setup on Ubuntu 24.04 (run as root). Usage:
#   sudo SITE=1-2-3-4.sslip.io ALLOWED_EMAIL=you@gmail.com bash setup.sh
set -euo pipefail
: "${SITE:?set SITE}" "${ALLOWED_EMAIL:?set ALLOWED_EMAIL}"
export DEBIAN_FRONTEND=noninteractive
# 1 GB servers need swap for pip installs.
if ! swapon --show | grep -q swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
apt-get update -q
apt-get install -yq python3-venv python3-pip git sqlite3 rsync debian-keyring debian-archive-keyring apt-transport-https curl
# Caddy (official apt repo)
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -q && apt-get install -yq caddy
# oauth2-proxy (official release binary)
ARCH=$(dpkg --print-architecture); V=v7.8.1
curl -fsSL "https://github.com/oauth2-proxy/oauth2-proxy/releases/download/$V/oauth2-proxy-$V.linux-$ARCH.tar.gz" | tar xz -C /tmp
install -m 755 /tmp/oauth2-proxy-$V.linux-$ARCH/oauth2-proxy /usr/local/bin/oauth2-proxy
# Ubuntu images on Oracle ship an iptables REJECT rule; open 80/443.
R=$(iptables -L INPUT --line-numbers | awk '/REJECT/{print $1; exit}'); R=${R:-1}
# Insert above the REJECT rule, or they never match.
iptables -I INPUT "$R" -p tcp --dport 80 -j ACCEPT; iptables -I INPUT "$R" -p tcp --dport 443 -j ACCEPT
netfilter-persistent save || true
# App
id scaleup >/dev/null 2>&1 || useradd -r -m -d /opt/scaleup -s /usr/sbin/nologin scaleup
cd /opt/scaleup
[ -d /opt/scaleup/src/.git ] || sudo -u scaleup git clone -b scaleyze https://github.com/Rohit7008/sellbird.git /opt/scaleup/src
cd /opt/scaleup/src && sudo -u scaleup git pull -q
rsync -a --exclude .git /opt/scaleup/src/ /opt/scaleup/ ; chown -R scaleup: /opt/scaleup
sudo -u scaleup python3 -m venv /opt/scaleup/.venv
sudo -u scaleup /opt/scaleup/.venv/bin/pip install -q -e /opt/scaleup
mkdir -p /etc/scaleup && echo "$ALLOWED_EMAIL" > /etc/scaleup/allowed-emails
install -m 644 deploy/oracle/*.service /etc/systemd/system/
sed "s/{\$SITE}/$SITE/g" deploy/oracle/Caddyfile.tmpl > /etc/caddy/Caddyfile
install -m 755 deploy/oracle/scaleup-backup.sh /usr/local/bin/scaleup-backup
echo '30 2 * * * scaleup /usr/local/bin/scaleup-backup' > /etc/cron.d/scaleup-backup
# Caddy adds the dashboard token on the inner hop; start the dashboard once so it exists.
systemctl daemon-reload
systemctl enable --now scaleup-dashboard; for i in $(seq 1 30); do [ -s /opt/scaleup/data/dashboard-token ] && break; sleep 1; done
( umask 077; echo "SCALEUP_TOKEN=$(cat /opt/scaleup/data/dashboard-token)" > /etc/caddy/scaleup.env )
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironmentFile=/etc/caddy/scaleup.env\n' > /etc/systemd/system/caddy.service.d/scaleup.conf
systemctl daemon-reload
systemctl enable --now scaleup-dashboard scaleup-run
systemctl reload caddy || systemctl restart caddy
echo "Now write /etc/scaleup/oauth2-proxy.env, then: systemctl enable --now oauth2-proxy"
