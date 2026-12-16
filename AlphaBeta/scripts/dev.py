"""Initialize private local configuration and run the four services."""
import fcntl
import http.client
import json
import os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
import re
import secrets
import signal
import socket
import subprocess
import sys
import time
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
STATE = Path(os.getenv("ALPHABETA_STATE", ROOT / ".local")).resolve()
CONFIG = STATE / "config"
ROLES = ("projects", "renderer", "generator", "editor", "gateway")
os.umask(0o077)

def configure_editor():
    gateway = CONFIG / 'gateway.json'
    cfg = json.loads(gateway.read_text())
    host, port = cfg['Listen'].rsplit(':', 1)
    target = CONFIG / 'editor.json'
    if not target.exists():
        with target.open('x') as file:
            json.dump(dict(Listen=f"{host}:{int(port)+4}", EditorKey=secrets.token_hex(32)), file)
    editor = json.loads(target.read_text())
    if 'EditorURL' not in cfg:
        cfg.update(EditorURL='http://'+editor['Listen'], EditorKey=editor['EditorKey'])
        temp = gateway.with_suffix('.new')
        with temp.open('x') as file: json.dump(cfg,file,indent=2)
        temp.replace(gateway)

def access_file(state):
    private = state / "config" / "access.txt"
    display = state / "access.txt"
    return private if private.exists() or display.is_symlink() else display

def run_alphabeta(args, stdin=None):
    for candidate in (STATE / "bin" / "alphabeta", ROOT / ".local" / "bin" / "alphabeta"):
        if os.access(candidate, os.X_OK):
            res = subprocess.run([str(candidate), *args], input=stdin, text=True, capture_output=True)
            if res.returncode == 0:
                return res.stdout
            msg = res.stderr or res.stdout
            if "usage:" not in msg and "unknown service" not in msg:
                raise SystemExit(msg.strip() or f"alphabeta {' '.join(args)} failed")
    res = subprocess.run(["go", "run", "./cmd/platform", *args], input=stdin, text=True, capture_output=True, cwd=str(ROOT))
    if res.returncode != 0:
        raise SystemExit((res.stderr or res.stdout).strip() or f"alphabeta {' '.join(args)} failed")
    return res.stdout

def initialize():
    CONFIG.mkdir(parents=True, exist_ok=True, mode=0o700)
    existing = [p.is_file() for p in [*(CONFIG / (r + ".json") for r in ROLES if r!="editor"), access_file(STATE)]]
    if all(existing):
        gateway_cfg = CONFIG / "gateway.json"
        users = json.loads(gateway_cfg.read_text()).get("Users", {})
        if any(not str(h).startswith("$argon2id") for h in users.values()):
            run_alphabeta(["migrate-users", str(gateway_cfg)])
        configure_editor()
        return
    if any(existing):
        raise SystemExit("Local configuration is incomplete. Restore the missing files from backup.")
    base = int(os.getenv("ALPHABETA_PORT", "8480"))
    ports = {name: f"127.0.0.1:{base+i}" for i, name in enumerate(("gateway","projects","generator","renderer"))}
    urls = {name: "http://" + addr for name, addr in ports.items()}
    gateway_key, gen_key, render_key, password = [secrets.token_hex(32) for _ in range(4)]
    password_hash = run_alphabeta(["hash-password"], stdin=password + "\n").strip()
    configs = {
        "gateway": dict(CoreURL=urls["projects"], RendererURL=urls["renderer"], GatewayKey=gateway_key,
                        RendererKey=render_key, AppOrigin=f"http://app.alphabeta.localhost:{base}",
                        SiteOrigin=f"http://alphabeta.localhost:{base}", SessionKey=secrets.token_hex(32),
                        Users={"owner": password_hash}),
        "projects": dict(SiteOrigin=f"http://alphabeta.localhost:{base}", DB=str(STATE/"projects"/"projects.db"), GeneratorURL=urls["generator"],
                         RendererURL=urls["renderer"], GatewayKey=gateway_key,
                         GeneratorKey=gen_key, RendererKey=render_key),
        "renderer": dict(Dist=os.getenv("ALPHABETA_DIST", str(ROOT/"automotive"/"dist")), RendererKey=render_key),
        "generator": dict(GeneratorKey=gen_key),
    }
    (STATE / "projects").mkdir(mode=0o700, exist_ok=True)
    for role, cfg in configs.items():
        with (CONFIG / (role + ".json")).open("x") as file:
            json.dump(dict(Listen=ports[role], **cfg), file, indent=2)
    with access_file(STATE).open("x") as file:
        file.write(f"Login: {configs['gateway']['AppOrigin']}/login\nAccount: owner\nPassword: " + password + "\n")

    configure_editor()

def command(role):
    return [str(STATE/"bin"/"alphabeta"),role,str(CONFIG/(role+".json"))]

def configured_endpoints():
    base = int(os.getenv("ALPHABETA_PORT", "8480"))
    defaults = {
        "gateway": f"127.0.0.1:{base}",
        "projects": f"127.0.0.1:{base+1}",
        "generator": f"127.0.0.1:{base+2}",
        "renderer": f"127.0.0.1:{base+3}",
        "editor": f"127.0.0.1:{base+4}",
    }
    endpoints = []
    for role in ROLES:
        path = CONFIG / f"{role}.json"
        addr = defaults[role]
        if path.is_file():
            cfg = json.loads(path.read_text())
            if cfg.get("Listen"):
                addr = cfg["Listen"]
        host, port = addr.rsplit(":", 1)
        endpoints.append((role, host, int(port)))
    return endpoints

def port_in_use(host, port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.settimeout(0.2)
        if probe.connect_ex((host, port)) == 0:
            return True
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as binder:
        binder.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            binder.bind((host, port))
        except OSError:
            return True
    return False

def stack_lock_held(lock_path):
    if not lock_path.is_file():
        return None
    with lock_path.open("r") as handle:
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            return None
        except OSError:
            return handle.read().strip() or "unknown"

def ensure_ports_available():
    busy = [f"{role} ({host}:{port})" for role, host, port in configured_endpoints() if port_in_use(host, port)]
    if busy:
        raise SystemExit("Cannot proceed; ports already in use: " + ", ".join(busy))

def ensure_stack_available():
    holder = stack_lock_held(STATE / "dev.lock")
    if holder is not None:
        raise SystemExit(f"AlphaBeta stack already running for {STATE} (supervisor PID {holder}).")
    ensure_ports_available()

def acquire_stack_lock():
    STATE.mkdir(parents=True, mode=0o700, exist_ok=True)
    lock_path = STATE / "dev.lock"
    handle = lock_path.open("a+")
    try:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        handle.seek(0)
        holder = handle.read().strip() or "unknown"
        handle.close()
        raise SystemExit(f"AlphaBeta stack already running for {STATE} (supervisor PID {holder}).")
    handle.seek(0)
    handle.truncate()
    handle.write(f"{os.getpid()}\n")
    handle.flush()
    return handle

def stop_children(children):
    for _, child in reversed(children):
        try:
            os.killpg(child.pid, signal.SIGTERM)
        except (ProcessLookupError, PermissionError):
            pass
    deadline = time.monotonic() + 5.0
    for _, child in reversed(children):
        if child.poll() is None:
            try:
                child.wait(timeout=max(0.05, deadline - time.monotonic()))
            except subprocess.TimeoutExpired:
                pass
    for _, child in reversed(children):
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass
        if child.poll() is None:
            child.wait()

def run_supervisor():
    lock_handle = acquire_stack_lock()
    children = []
    exit_code = 0
    stop_requested = False

    def request_stop(_signum, _frame):
        nonlocal stop_requested
        stop_requested = True

    signal.signal(signal.SIGINT, request_stop)
    signal.signal(signal.SIGTERM, request_stop)
    signal.signal(signal.SIGHUP, request_stop)
    try:
        ensure_ports_available()
        binary = STATE / "bin" / "alphabeta"
        if not os.access(binary, os.X_OK):
            raise SystemExit(f"Missing executable binary: {binary}")
        for role in ROLES:
            children.append((role, subprocess.Popen(command(role), start_new_session=True)))
        while not stop_requested:
            for role, child in children:
                rc = child.poll()
                if rc is not None:
                    print(f"Service {role} exited unexpectedly with code {rc}; shutting down stack.", file=sys.stderr)
                    exit_code = rc if rc > 0 else 1
                    stop_requested = True
                    break
            if not stop_requested:
                time.sleep(0.2)
    except KeyboardInterrupt:
        pass
    finally:
        stop_children(children)
        try:
            fcntl.flock(lock_handle.fileno(), fcntl.LOCK_UN)
        except OSError:
            pass
        lock_handle.close()
    if exit_code:
        raise SystemExit(exit_code)

def first_project(rows):
    # ALPHABETA_PROJECT selects a project; otherwise open the account's first listed project.
    for row in rows if isinstance(rows, list) else []:
        if isinstance(row, dict) and re.fullmatch(r"[0-9a-f]{48}", str(row.get("projectId", ""))):
            return row["projectId"]
    raise SystemExit("No project found. Create one in the Builder or set ALPHABETA_PROJECT.")

def open_builder(open_url=None):
    # Use the selected local stack without initializing or modifying its state.
    access = (access_file(STATE) if "ALPHABETA_STATE" in os.environ else
              ROOT / ".local" / "access.txt").resolve()
    state = access.parent.parent if access.parent.name == "config" else access.parent
    cfg = json.loads((state / "config/gateway.json").read_text())
    host, port = cfg["Listen"].rsplit(":", 1)
    origin = f"http://app.alphabeta.localhost:{int(port)}"
    if host != "127.0.0.1" or cfg["AppOrigin"] != origin:
        raise SystemExit("The Builder shortcut requires the local development gateway.")
    project = os.getenv("ALPHABETA_PROJECT")
    if project is not None and not re.fullmatch(r"[0-9a-f]{48}", project):
        raise SystemExit("Invalid local project ID.")
    fields = dict(line.split(": ", 1) for line in access.read_text().splitlines() if ": " in line)
    conn = http.client.HTTPConnection(host, int(port), timeout=5)
    try:
        headers = {"Host": origin.split("//")[1], "Origin": origin, "Content-Type": "application/x-www-form-urlencoded"}
        conn.request("POST", "/login", urlencode({"user": fields["Account"], "password": fields["Password"]}), headers)
        response = conn.getresponse()
        cookie = response.getheader("Set-Cookie", "")
        response.read()
        if response.status != 303 or not cookie.startswith("alphabeta_session="):
            raise SystemExit("Local sign-in failed. Check the active development credentials.")
        session = {"Host": headers["Host"], "Cookie": cookie.split(";", 1)[0]}
        if project is None:
            conn.request("GET", "/api/projects", headers=session)
            listing = conn.getresponse()
            rows = json.loads(listing.read()) if listing.status == 200 else []
            project = first_project(rows)
        conn.request("GET", "/api/projects/" + project, headers=session)
        if conn.getresponse().status != 200:
            raise SystemExit("This account cannot open the selected project.")
    finally:
        conn.close()

    # Transfer the gateway's ordinary session into the browser once, via loopback.
    ticket = "/" + secrets.token_urlsafe(32)
    class Handoff(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.headers.get("Host") != authority or not secrets.compare_digest(self.path.encode(), ticket.encode()):
                self.send_error(404)
                return
            self.send_response(303)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Set-Cookie", cookie)
            self.send_header("Set-Cookie", f"alphabeta_builder_{port}={project}; Path=/; SameSite=Strict; Max-Age=28800")
            self.send_header("Location", origin + "/editor/" + project)
            self.end_headers()
            self.server.delivered = True

    class LocalServer(HTTPServer):
        def get_request(self):
            sock, addr = super().get_request()
            sock.settimeout(2)
            return sock, addr

    with LocalServer((host, 0), Handoff) as server:
        authority = f"app.alphabeta.localhost:{server.server_port}"
        server.timeout = 1
        server.delivered = False
        url = "http://" + authority + ticket
        if open_url:
            open_url(url)
        else:
            subprocess.run(["open", "-a", "Google Chrome", url], check=True)
        deadline = time.monotonic() + 30
        while not server.delivered and time.monotonic() < deadline:
            server.handle_request()
        if not server.delivered:
            raise SystemExit("Chrome did not open the Builder in time. Run make builder again.")
    print("Opened the local Builder at " + origin + "/editor/" + project)

if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv)>1 else "up"
    if action == "check-ports":
        ensure_stack_available()
        sys.exit(0)
    if action == "builder":
        try:
            open_builder()
        except (OSError, http.client.HTTPException) as exc:
            raise SystemExit("Could not open the local Builder. Check that the development stack and Chrome are running. " + str(exc))
        sys.exit(0)
    if action == "up":
        ensure_stack_available()
    initialize()
    os.environ.setdefault("GOMEMLIMIT","96MiB")
    os.environ.setdefault("GOMAXPROCS","2")
    if action in ROLES:
        os.execv(command(action)[0], command(action))
    if action == "up":
        run_supervisor()
    elif action != "init":
        raise SystemExit("Use init, check-ports, up, builder, gateway, projects, generator, renderer or editor")
