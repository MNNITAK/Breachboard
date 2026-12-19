"""Guard rails of lab_attacks.py: targets are limited to the lab, output is masked, attacks are read-only."""

import json
import re
import socket

import pytest

import lab_attacks as la

TARGETS = [{"id": "c1", "name": "Web", "lab_type": "web_server", "ip": "172.30.0.2"}]


def test_refuses_hosts_outside_the_lab():
    attack = la.Attack("port_scan", "Port Scanning", TARGETS)
    attack.check("172.30.0.2")
    for ip in ("172.30.0.9", "8.8.8.8", "127.0.0.1", "169.254.169.254"):
        with pytest.raises(PermissionError):
            attack.check(ip)


def test_refuses_public_target_even_if_listed():
    attack = la.Attack("port_scan", "Port Scanning", [dict(TARGETS[0], ip="8.8.8.8")])
    with pytest.raises(PermissionError):
        attack.port_open("8.8.8.8", 80)


def test_primitives_check_before_connecting(monkeypatch):
    def no_network(*_args, **_kwargs):
        raise AssertionError("network used for a host outside the lab")

    monkeypatch.setattr(socket, "create_connection", no_network)
    attack = la.Attack("port_scan", "Port Scanning", TARGETS)
    for call in (lambda: attack.port_open("10.0.0.1", 22), lambda: attack.banner("10.0.0.1", 22),
                 lambda: attack.http("10.0.0.1", 80, "/"), lambda: attack.mysql("10.0.0.1", "root", ""),
                 lambda: attack.ssh("10.0.0.1", "root", "")):
        with pytest.raises(PermissionError):
            call()


def test_masking():
    assert la.mask("4111111111111111") == "************1111"
    assert la.mask("abc") == "***"
    assert la.mask(None) == ""


def test_no_write_statements_or_unsafe_ssh_commands():
    source = open(la.__file__).read()
    sql = " ".join(re.findall(r'"([^"]*SELECT[^"]*)"', source)).upper()
    for verb in ("DROP", "DELETE", "UPDATE", "INSERT", "ALTER", "TRUNCATE", "GRANT"):
        assert verb not in sql
    assert la.SSH_RECON == ["id", "hostname", "uname -sr", "ls /home"]


def test_unknown_attack_and_no_targets(capsys, monkeypatch):
    assert la.main(["x", "format_disk"]) == 2
    monkeypatch.setenv("LAB_TARGETS", "[]")
    assert la.main(["x", "port_scan"]) == 0
    result = json.loads(capsys.readouterr().out.strip().splitlines()[-1])
    assert result["simulated"] is False and result["success"] is False
