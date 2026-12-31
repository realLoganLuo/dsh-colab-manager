#!/usr/bin/env python3
"""Official google-colab-cli bridge for DSH Colab Manager.

Compliance & security invariants:
- Authenticates ONLY via google-colab-cli's official OAuth2 (OS keyring) or ADC flow.
- NEVER prints or serializes OAuth access tokens, refresh tokens, client secrets,
  or runtimeProxyInfo bearer tokens.
- Preserves exact backend field presence (never fabricates defaults for missing keys).
- Read-only GPU metrics sampling runs ONLY on explicitly selected IDLE named sessions
  and NEVER runs automatically as a keep-alive loop.
"""

from __future__ import annotations

import argparse
import importlib.metadata
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urljoin


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _build_colab_web_url(endpoint: str, host: str = "https://colab.research.google.com") -> str:
    base = host.rstrip("/")
    backend_path = f"/tun/m/{endpoint}"
    encoded_path = urllib.parse.quote(backend_path, safe="")
    return f"{base}/notebooks/empty.ipynb?dbu={encoded_path}#datalabBackendUrl={base}{backend_path}"


def _configure_state(auth_provider: Optional[str], use_public_api: bool) -> Any:
    from colab_cli.auth import AuthProvider
    from colab_cli.common import state

    if auth_provider:
        state.auth_provider = AuthProvider(auth_provider)
    state.use_public_api = use_public_api
    return state


def _check_credentials_non_interactive(state: Any) -> Dict[str, Any]:
    """Inspect existing credentials WITHOUT launching an interactive browser consent flow."""
    from colab_cli.auth import AuthProvider

    provider = state.auth_provider
    provider_value = provider.value if hasattr(provider, "value") else str(provider)

    if provider == AuthProvider.OAUTH2:
        from colab_cli.auth import _get_token_from_keyring
        from google.auth.transport.requests import Request as GoogleAuthRequest
        from google.oauth2.credentials import Credentials

        raw_token = _get_token_from_keyring()
        if not raw_token:
            return {
                "authenticated": False,
                "authState": "UNAUTHENTICATED",
                "authProvider": provider_value,
            }
        try:
            token_data = json.loads(raw_token)
            creds = Credentials.from_authorized_user_info(token_data)
            if not creds.valid:
                if creds.expired and creds.refresh_token:
                    creds.refresh(GoogleAuthRequest())
                else:
                    return {
                        "authenticated": False,
                        "authState": "EXPIRED",
                        "authProvider": provider_value,
                        "error": "OAuth2 token expired and cannot refresh",
                    }
        except Exception as err:
            return {
                "authenticated": False,
                "authState": "EXPIRED",
                "authProvider": provider_value,
                "error": str(err),
            }
        return {
            "authenticated": True,
            "authState": "AUTHENTICATED",
            "authProvider": provider_value,
            "_token": creds.token,
        }

    # ADC provider
    try:
        from colab_cli.auth import _get_adc_credentials
        from google.auth.transport.requests import Request as GoogleAuthRequest

        creds = _get_adc_credentials()
        if not creds.valid:
            creds.refresh(GoogleAuthRequest())
        return {
            "authenticated": True,
            "authState": "AUTHENTICATED",
            "authProvider": provider_value,
            "_token": creds.token,
        }
    except Exception as err:
        return {
            "authenticated": False,
            "authState": "UNAUTHENTICATED",
            "authProvider": provider_value,
            "error": str(err),
        }


def _query_tokeninfo(token: str) -> Dict[str, Any]:
    qs = urllib.parse.urlencode({"access_token": token})
    url = f"https://oauth2.googleapis.com/tokeninfo?{qs}"
    with urllib.request.urlopen(url, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _build_safe_account(cred_check: Dict[str, Any], fetch_tokeninfo: bool) -> Dict[str, Any]:
    """Return ONLY non-secret identity metadata; NEVER includes access/refresh tokens."""
    token = cred_check.get("_token")
    account: Dict[str, Any] = {
        "authenticated": bool(cred_check.get("authenticated")),
        "authState": cred_check.get("authState", "UNAUTHENTICATED"),
        "authProvider": cred_check.get("authProvider", "oauth2"),
    }
    if "error" in cred_check:
        account["error"] = str(cred_check["error"])

    if account["authenticated"] and token and fetch_tokeninfo:
        try:
            info = _query_tokeninfo(token)
            if "email" in info:
                account["email"] = info["email"]
            if "scope" in info:
                account["scopes"] = str(info["scope"]).split()
            if "expires_in" in info:
                try:
                    account["expiresInSeconds"] = int(info["expires_in"])
                except (TypeError, ValueError):
                    pass
        except urllib.error.HTTPError as err:
            if err.code in (400, 401):
                account["authenticated"] = False
                account["authState"] = "EXPIRED"
            account["error"] = f"tokeninfo HTTP {err.code}: {err.reason}"
        except Exception as err:
            account["whoamiWarning"] = str(err)

    return account


def _fetch_raw_ccu_info(client: Any) -> Dict[str, Any]:
    from colab_cli.client import (
        ACCEPT_JSON_HEADER,
        COLAB_CLIENT_AGENT_HEADER,
        TUN_ENDPOINT,
        XSSI_PREFIX,
    )

    url = urljoin(client.colab_domain, f"{TUN_ENDPOINT}/ccu-info")
    headers = {
        ACCEPT_JSON_HEADER["key"]: ACCEPT_JSON_HEADER["value"],
        COLAB_CLIENT_AGENT_HEADER["key"]: COLAB_CLIENT_AGENT_HEADER["value"],
    }
    response = client.session.get(url, headers=headers, params={"authuser": "0"}, timeout=20)
    if not response.ok:
        raise RuntimeError(
            f"Colab ccu-info failed (HTTP {response.status_code} {response.reason})"
        )
    body = response.text
    if body.startswith(XSSI_PREFIX):
        body = body[len(XSSI_PREFIX) :]
    parsed = json.loads(body) if body.strip() else {}
    if not isinstance(parsed, dict):
        raise RuntimeError("Unexpected non-object response from Colab ccu-info")

    allowed_keys = (
        "currentBalance",
        "consumptionRateHourly",
        "assignmentsCount",
        "eligibleGpus",
        "eligibleTpus",
    )
    return {k: parsed[k] for k in allowed_keys if k in parsed}


def _serialize_sessions(state: Any) -> List[Dict[str, Any]]:
    from colab_cli import client as colab_client
    from colab_cli.client import shape_display_label

    local_sessions, assignments = state.sync_sessions()
    local_by_endpoint = {s.endpoint: s for s in local_sessions.values()}
    high_mem_only = {"H100", "G4", "L4", "V5E1", "V6E1"}
    if hasattr(colab_client, "HIGH_MEM_ONLY_ACCELERATORS"):
        high_mem_only |= {acc.value for acc in colab_client.HIGH_MEM_ONLY_ACCELERATORS}
    elif hasattr(colab_client, "HIGH_MEM_MACHINES"):
        all_known = {"NONE", "CPU", "H100", "G4", "A100", "L4", "T4", "V5E1", "V6E1"}
        supported_hm = {acc.value for acc in colab_client.HIGH_MEM_MACHINES}
        high_mem_only |= (all_known - supported_hm)

    items: List[Dict[str, Any]] = []
    for assignment in assignments:
        endpoint = assignment.endpoint
        local = local_by_endpoint.get(endpoint)
        accel = assignment.accelerator.value
        hardware_label = "CPU" if accel == "NONE" else accel
        variant = assignment.variant.name
        shape = shape_display_label(assignment.machine_shape)

        entry: Dict[str, Any] = {
            "name": local.name if local is not None else None,
            "isOrphan": local is None,
            "endpoint": endpoint,
            "accelerator": accel,
            "hardwareLabel": hardware_label,
            "variant": variant,
            "shape": shape,
            "supportsHighMemChoice": accel not in high_mem_only,
            "colabWebUrl": _build_colab_web_url(endpoint),
        }

        proxy_info = getattr(assignment, "runtime_proxy_info", None)
        if proxy_info is not None and hasattr(proxy_info, "token_expires_in_seconds"):
            entry["tokenExpiresInSeconds"] = proxy_info.token_expires_in_seconds

        if local is not None:
            entry["kernelStatus"] = f"BUSY ({local.running})" if local.running else "IDLE"
            if getattr(local, "created_at", None):
                entry["startedAt"] = str(local.created_at)
            if local.last_execution:
                exec_file, exec_cell, exec_time = local.last_execution
                entry["lastExecution"] = {
                    "file": exec_file,
                    "cell": exec_cell,
                    "time": exec_time,
                }
            else:
                entry["lastExecution"] = None

        items.append(entry)

    return items


def _cli_version() -> Optional[str]:
    try:
        return importlib.metadata.version("google-colab-cli")
    except importlib.metadata.PackageNotFoundError:
        return None


def cmd_overview(args: argparse.Namespace) -> Dict[str, Any]:
    state = _configure_state(args.auth, args.public_api)
    cred_check = _check_credentials_non_interactive(state)
    account = _build_safe_account(cred_check, fetch_tokeninfo=args.include_account)
    cli_ver = _cli_version()

    if not account["authenticated"]:
        return {
            "fetchedAt": _utc_now_iso(),
            "cliVersion": cli_ver,
            "apiMode": "public" if args.public_api else "tunnel",
            "account": account,
            "ccu": None,
            "activeSessions": [],
        }

    ccu = _fetch_raw_ccu_info(state.client)
    sessions = _serialize_sessions(state)
    return {
        "fetchedAt": _utc_now_iso(),
        "cliVersion": cli_ver,
        "apiMode": "public" if args.public_api else "tunnel",
        "account": account,
        "ccu": ccu,
        "activeSessions": sessions,
    }


def cmd_sessions(args: argparse.Namespace) -> Dict[str, Any]:
    state = _configure_state(args.auth, args.public_api)
    cred_check = _check_credentials_non_interactive(state)
    if not cred_check.get("authenticated"):
        raise RuntimeError("HTTP 401: Google Colab credentials missing or expired")
    sessions = _serialize_sessions(state)
    return {
        "fetchedAt": _utc_now_iso(),
        "activeSessions": sessions,
    }


def cmd_environment(args: argparse.Namespace) -> Dict[str, Any]:
    state = _configure_state(args.auth, args.public_api)
    cred_check = _check_credentials_non_interactive(state)
    account = _build_safe_account(cred_check, fetch_tokeninfo=True)
    scopes = account.get("scopes") if isinstance(account.get("scopes"), list) else []
    required_scopes = [
        "https://www.googleapis.com/auth/colaboratory",
        "https://www.googleapis.com/auth/userinfo.email",
    ]
    missing_scopes = [s for s in required_scopes if s not in scopes] if account["authenticated"] else required_scopes

    return {
        "fetchedAt": _utc_now_iso(),
        "cliVersion": _cli_version(),
        "apiMode": "public" if args.public_api else "tunnel",
        "account": account,
        "missingRequiredScopes": missing_scopes,
    }


METRICS_SNIPPET = r"""
import json, os, shutil, subprocess, time
out = {}
try:
    r = subprocess.run(
        ["nvidia-smi", "--query-gpu=name,utilization.gpu,memory.total,memory.used,memory.free,temperature.gpu,power.draw", "--format=csv,noheader,nounits"],
        capture_output=True, text=True, timeout=5
    )
    if r.returncode == 0 and r.stdout.strip():
        parts = [p.strip() for p in r.stdout.strip().splitlines()[0].split(",")]
        def _f(v):
            try:
                return float(v)
            except Exception:
                return None
        out["gpuModel"] = parts[0] if len(parts) > 0 else None
        out["gpuUtilizationPercent"] = _f(parts[1]) if len(parts) > 1 else None
        out["vramTotalMb"] = _f(parts[2]) if len(parts) > 2 else None
        out["vramUsedMb"] = _f(parts[3]) if len(parts) > 3 else None
        out["vramFreeMb"] = _f(parts[4]) if len(parts) > 4 else None
        out["temperatureC"] = _f(parts[5]) if len(parts) > 5 else None
        out["powerWatts"] = _f(parts[6]) if len(parts) > 6 else None
except Exception:
    pass
try:
    with open("/proc/uptime") as f:
        out["runtimeUptimeSeconds"] = float(f.read().split()[0])
except Exception:
    pass
try:
    mem = {}
    with open("/proc/meminfo") as f:
        for line in f:
            k, v = line.split(":", 1)
            mem[k.strip()] = int(v.strip().split()[0])
    total_kb = mem.get("MemTotal")
    avail_kb = mem.get("MemAvailable", mem.get("MemFree"))
    if total_kb:
        out["systemRamTotalMb"] = round(total_kb / 1024.0, 1)
        if avail_kb is not None:
            out["systemRamUsedMb"] = round((total_kb - avail_kb) / 1024.0, 1)
except Exception:
    pass
try:
    du = shutil.disk_usage("/content")
    out["diskTotalGb"] = round(du.total / (1024 ** 3), 2)
    out["diskUsedGb"] = round(du.used / (1024 ** 3), 2)
except Exception:
    pass
try:
    load1 = os.getloadavg()[0]
    cpus = os.cpu_count() or 1
    out["cpuUtilizationPercent"] = round(min(100.0, (load1 / cpus) * 100.0), 1)
except Exception:
    pass
print("DSH_COLAB_METRICS:" + json.dumps(out))
"""


def cmd_metrics(args: argparse.Namespace) -> Dict[str, Any]:
    """Read-only GPU & system metrics sample on an IDLE named session (never interrupts BUSY kernels)."""
    from colab_cli.runtime import ColabRuntime

    state = _configure_state(args.auth, args.public_api)
    cred_check = _check_credentials_non_interactive(state)
    if not cred_check.get("authenticated"):
        raise RuntimeError("HTTP 401: Google Colab credentials missing or expired")

    local_sessions, _ = state.sync_sessions()
    session = local_sessions.get(args.session)
    if session is None:
        return {
            "target": args.session,
            "sampledAt": _utc_now_iso(),
            "available": False,
            "unavailableReason": "会话未在本地受管记录中（外部/孤立会话不主动向内核注入采样代码）",
            "connectionHealthy": True,
        }
    if session.running:
        return {
            "target": args.session,
            "sampledAt": _utc_now_iso(),
            "available": False,
            "unavailableReason": f"内核当前处于 BUSY 状态（{session.running}），为避免干扰任务已跳过采集",
            "connectionHealthy": True,
        }

    t0 = time.monotonic()
    runtime = ColabRuntime(
        session.url,
        session.token,
        kernel_id=session.kernel_id,
        session_id=session.session_id,
    )
    try:
        outputs = runtime.execute_code(METRICS_SNIPPET, allow_stdin=False, timeout=15)
        latency_ms = round((time.monotonic() - t0) * 1000.0, 1)
    finally:
        runtime.stop()

    raw_text = ""
    for item in outputs:
        if item.get("output_type") == "stream" and item.get("text"):
            txt = item["text"]
            raw_text += "".join(txt) if isinstance(txt, list) else str(txt)

    parsed: Dict[str, Any] = {}
    for line in raw_text.splitlines():
        if line.startswith("DSH_COLAB_METRICS:"):
            parsed = json.loads(line[len("DSH_COLAB_METRICS:") :])
            break

    return {
        "target": args.session,
        "sampledAt": _utc_now_iso(),
        "available": bool(parsed),
        "unavailableReason": None if parsed else "未收到运行时监控输出",
        "networkLatencyMs": latency_ms,
        "connectionHealthy": True,
        **parsed,
    }


def cmd_logout(args: argparse.Namespace) -> Dict[str, Any]:
    from colab_cli.auth import clear_oauth_token

    cleared = clear_oauth_token()
    return {"cleared": bool(cleared)}


def main() -> int:
    parser = argparse.ArgumentParser(description="DSH Colab Manager official google-colab-cli bridge")
    parser.add_argument("--auth", choices=["oauth2", "adc"], default=None)
    parser.add_argument("--public-api", action="store_true", default=False)
    sub = parser.add_subparsers(dest="command", required=True)

    p_ov = sub.add_parser("overview")
    p_ov.add_argument("--include-account", action="store_true", default=False)

    sub.add_parser("sessions")
    sub.add_parser("environment")
    sub.add_parser("logout")

    p_metrics = sub.add_parser("metrics")
    p_metrics.add_argument("--session", required=True)

    args = parser.parse_args()
    try:
        if args.command == "overview":
            data = cmd_overview(args)
        elif args.command == "sessions":
            data = cmd_sessions(args)
        elif args.command == "environment":
            data = cmd_environment(args)
        elif args.command == "metrics":
            data = cmd_metrics(args)
        elif args.command == "logout":
            data = cmd_logout(args)
        else:
            raise ValueError(f"Unknown command: {args.command}")

        print(json.dumps({"ok": True, "data": data}, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error": {
                        "code": type(exc).__name__,
                        "message": str(exc),
                    },
                },
                ensure_ascii=False,
            )
        )
        return 1


if __name__ == "__main__":
    sys.exit(main())
