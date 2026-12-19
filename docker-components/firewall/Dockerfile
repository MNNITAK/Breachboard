# Vulnerable Firewall Component for Security Testing
FROM alpine:latest

# Install firewall and networking tools
RUN apk add --no-cache \
    iptables \
    netcat-openbsd \
    tcpdump \
    nmap \
    curl \
    bash \
    python3 \
    py3-flask \
    py3-requests
# Flask and requests come from apk: pip refuses to install into the system
# Python on current Alpine (PEP 668).

# Create directories
RUN mkdir -p /etc/firewall/rules \
             /var/log/firewall \
             /opt/firewall

# Copy the firewall manager. The rules/, scripts/ and iptables-*.sh files this
# image used to COPY were never added to the repository, so they are not copied.
COPY firewall-manager.py /opt/firewall/
RUN chmod +x /opt/firewall/*.py

# Expose management port
EXPOSE 8080

# Set working directory
WORKDIR /opt/firewall

# Start firewall manager
CMD ["python3", "firewall-manager.py"]