#!/usr/bin/env python3
import http.server
import json
import os
import re
import shutil
import subprocess
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
HOST = "127.0.0.1"
PORT = 8080
GAME_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")


def valid_name(value):
    name = urllib.parse.unquote(value)
    if not GAME_NAME.fullmatch(name):
        raise ValueError("nombre de juego invalido")
    return name


def as_text(value):
    if value is None:
        return ""
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    return value


def run_process(args, timeout=120):
    try:
        result = subprocess.run(
            args,
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return result.returncode, result.stdout + result.stderr
    except subprocess.TimeoutExpired as error:
        output = as_text(error.stdout) + as_text(error.stderr)
        return 124, output + "\nTiempo de espera agotado.\n"
    except OSError as error:
        return 127, str(error) + "\n"


def run_cli(args, timeout=120):
    return run_process([os.path.join(ROOT, "lia")] + args, timeout)


def bmp_files():
    return sorted(
        (os.path.join(ROOT, name) for name in os.listdir(ROOT) if name.endswith(".bmp")),
        key=lambda path: os.stat(path).st_mtime_ns,
        reverse=True,
    )


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _json(self, obj, code=200):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _file(self, path, content_type):
        try:
            with open(path, "rb") as source:
                data = source.read()
        except OSError:
            return self._json({"error": "no existe"}, 404)
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _code(self, name):
        try:
            with open(os.path.join(ROOT, "games", name, "main.c"), encoding="utf-8") as source:
                return source.read()
        except OSError:
            return ""

    def _name(self, prefix):
        return valid_name(urllib.parse.urlparse(self.path).path[len(prefix):])

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path in ("/", "/index.html"):
            return self._file(os.path.join(ROOT, "index.html"), "text/html; charset=utf-8")
        if path == "/api/games":
            games_dir = os.path.join(ROOT, "games")
            games = sorted(
                name for name in os.listdir(games_dir)
                if os.path.isdir(os.path.join(games_dir, name)) and GAME_NAME.fullmatch(name)
            ) if os.path.isdir(games_dir) else []
            return self._json(games)
        if path.startswith("/api/code/"):
            try:
                name = self._name("/api/code/")
            except ValueError as error:
                return self._json({"error": str(error)}, 400)
            return self._json({"code": self._code(name)})
        if path.startswith("/shot/"):
            try:
                name = valid_name(path[len("/shot/"):-4]) if path.endswith(".bmp") else ""
                if not name:
                    raise ValueError("captura invalida")
            except ValueError as error:
                return self._json({"error": str(error)}, 400)
            return self._file(os.path.join(ROOT, name + ".bmp"), "image/bmp")
        return self._json({"error": "ruta desconocida"}, 404)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        try:
            length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            return self._json({"error": "Content-Length invalido"}, 400)
        if length > 4 * 1024 * 1024:
            return self._json({"error": "cuerpo demasiado grande"}, 413)
        body = self.rfile.read(length).decode("utf-8") if length else ""
        try:
            if path.startswith("/api/code/"):
                name = self._name("/api/code/")
                directory = os.path.join(ROOT, "games", name)
                os.makedirs(directory, exist_ok=True)
                with open(os.path.join(directory, "main.c"), "w", encoding="utf-8") as target:
                    target.write(body)
                return self._json({"ok": True})
            if path.startswith("/api/build/"):
                name = self._name("/api/build/")
                code, log = run_cli(["build", name])
                return self._json({"ok": code == 0, "log": log})
            if path.startswith("/api/shot/"):
                name = self._name("/api/shot/")
                code, log = run_cli(["build", name])
                if code != 0:
                    return self._json({"ok": False, "log": log})
                before = {path: os.stat(path).st_mtime_ns for path in bmp_files()}
                code, shot_log = run_process([os.path.join(ROOT, "build", name), "shot"], timeout=15)
                log += shot_log
                if code != 0:
                    return self._json({"ok": False, "log": log})
                expected = os.path.join(ROOT, name + ".bmp")
                candidates = [
                    path for path in bmp_files()
                    if before.get(path) != os.stat(path).st_mtime_ns
                ]
                if not candidates:
                    return self._json({"ok": False, "log": log + "No se genero una captura BMP nueva.\n"})
                if os.path.abspath(candidates[0]) != os.path.abspath(expected):
                    shutil.copyfile(candidates[0], expected)
                if not os.path.isfile(expected):
                    return self._json({"ok": False, "log": log + "No se genero la captura BMP.\n"})
                return self._json({
                    "ok": True,
                    "log": log,
                    "shot": "/shot/" + urllib.parse.quote(name) + ".bmp",
                })
            if path.startswith("/api/new/"):
                name = self._name("/api/new/")
                if os.path.exists(os.path.join(ROOT, "games", name)):
                    return self._json({"ok": False, "log": "El juego ya existe.\n"})
                code, log = run_cli(["new", name])
                return self._json({"ok": code == 0, "log": log})
        except ValueError as error:
            return self._json({"error": str(error)}, 400)
        return self._json({"error": "ruta desconocida"}, 404)


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer((HOST, PORT), H)
    print("LIA FORGE en http://%s:%d" % (HOST, PORT))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
