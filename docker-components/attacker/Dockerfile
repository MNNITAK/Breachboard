# Attacker for the InsightX lab. Runs one attack against one lab environment, attached
# only to that environment's private network, as an unprivileged user.
FROM python:3.12-slim
RUN pip install --no-cache-dir pymysql==1.1.1 paramiko==3.5.0 cryptography \
 && useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin attacker
COPY lab_attacks.py /opt/attacks/lab_attacks.py
USER attacker
ENTRYPOINT ["python3", "/opt/attacks/lab_attacks.py"]
