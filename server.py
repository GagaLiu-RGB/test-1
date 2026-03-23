#!/usr/bin/env python3
import json
import os
import queue
import threading
import uuid
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent
PUBLIC_DIR = ROOT / "public"
DATA_DIR = ROOT / "data"
DATA_FILE = DATA_DIR / "avatars.json"


def ensure_storage():
    DATA_DIR.mkdir(exist_ok=True)
    if not DATA_FILE.exists():
        DATA_FILE.write_text("[]", encoding="utf-8")


def load_avatars():
    ensure_storage()
    try:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return []


def save_avatars(avatars):
    DATA_FILE.write_text(json.dumps(avatars, ensure_ascii=False, indent=2), encoding="utf-8")


class AvatarStore:
    def __init__(self):
        self._lock = threading.Lock()
        self._avatars = load_avatars()
        self._subscribers = []

    def list(self):
        with self._lock:
            return list(self._avatars)

    def create(self, payload):
        with self._lock:
            avatar = {
                "id": str(uuid.uuid4()),
                "name": payload.get("name", "").strip() or "未命名宠物",
                "breed": payload.get("breed", "混血小可爱"),
                "style": payload.get("style", "watercolor"),
                "shape": payload.get("shape", "circle"),
                "furColor": payload.get("furColor", "#d6a267"),
                "accentColor": payload.get("accentColor", "#e97878"),
                "mood": payload.get("mood", "开心"),
                "decorations": payload.get("decorations", []),
                "notes": payload.get("notes", ""),
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "updatedAt": datetime.now(timezone.utc).isoformat(),
            }
            self._avatars.insert(0, avatar)
            save_avatars(self._avatars)
        self.broadcast({"type": "created", "avatar": avatar})
        return avatar

    def update(self, avatar_id, payload):
        with self._lock:
            for avatar in self._avatars:
                if avatar["id"] == avatar_id:
                    avatar.update({
                        "name": payload.get("name", avatar["name"]).strip() or avatar["name"],
                        "breed": payload.get("breed", avatar["breed"]),
                        "style": payload.get("style", avatar["style"]),
                        "shape": payload.get("shape", avatar["shape"]),
                        "furColor": payload.get("furColor", avatar["furColor"]),
                        "accentColor": payload.get("accentColor", avatar["accentColor"]),
                        "mood": payload.get("mood", avatar["mood"]),
                        "decorations": payload.get("decorations", avatar["decorations"]),
                        "notes": payload.get("notes", avatar["notes"]),
                        "updatedAt": datetime.now(timezone.utc).isoformat(),
                    })
                    save_avatars(self._avatars)
                    updated = dict(avatar)
                    break
            else:
                return None
        self.broadcast({"type": "updated", "avatar": updated})
        return updated

    def delete(self, avatar_id):
        with self._lock:
            for index, avatar in enumerate(self._avatars):
                if avatar["id"] == avatar_id:
                    deleted = self._avatars.pop(index)
                    save_avatars(self._avatars)
                    break
            else:
                return None
        self.broadcast({"type": "deleted", "avatar": deleted})
        return deleted

    def subscribe(self):
        client = queue.Queue()
        with self._lock:
            self._subscribers.append(client)
        return client

    def unsubscribe(self, client):
        with self._lock:
            if client in self._subscribers:
                self._subscribers.remove(client)

    def broadcast(self, event):
        dead = []
        with self._lock:
            subscribers = list(self._subscribers)
        for client in subscribers:
            try:
                client.put(event, timeout=0.1)
            except queue.Full:
                dead.append(client)
        for client in dead:
            self.unsubscribe(client)


STORE = AvatarStore()


def read_json(handler):
    length = int(handler.headers.get("Content-Length", "0"))
    if length <= 0:
        return {}
    raw = handler.rfile.read(length)
    if not raw:
        return {}
    return json.loads(raw.decode("utf-8"))


def json_response(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(body)


class RequestHandler(BaseHTTPRequestHandler):
    server_version = "PetAvatarStudio/1.0"

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/healthz":
            json_response(self, HTTPStatus.OK, {"ok": True})
            return
        if parsed.path == "/api/avatars":
            json_response(self, HTTPStatus.OK, {"items": STORE.list()})
            return
        if parsed.path == "/api/events":
            self.handle_sse()
            return
        self.serve_static(parsed.path)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/avatars":
            payload = read_json(self)
            avatar = STORE.create(payload)
            json_response(self, HTTPStatus.CREATED, {"item": avatar})
            return
        self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    def do_PUT(self):
        parsed = urlparse(self.path)
        parts = parsed.path.rstrip("/").split("/")
        if len(parts) == 4 and parts[:3] == ["", "api", "avatars"]:
            payload = read_json(self)
            avatar = STORE.update(parts[3], payload)
            if avatar is None:
                self.send_error(HTTPStatus.NOT_FOUND, "Avatar not found")
                return
            json_response(self, HTTPStatus.OK, {"item": avatar})
            return
        self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    def do_DELETE(self):
        parsed = urlparse(self.path)
        parts = parsed.path.rstrip("/").split("/")
        if len(parts) == 4 and parts[:3] == ["", "api", "avatars"]:
            avatar = STORE.delete(parts[3])
            if avatar is None:
                self.send_error(HTTPStatus.NOT_FOUND, "Avatar not found")
                return
            json_response(self, HTTPStatus.OK, {"item": avatar})
            return
        self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    def handle_sse(self):
        client = STORE.subscribe()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        try:
            self.wfile.write(b"retry: 3000\n")
            snapshot = json.dumps({"type": "snapshot", "items": STORE.list()}, ensure_ascii=False)
            self.wfile.write(f"data: {snapshot}\n\n".encode("utf-8"))
            self.wfile.flush()
            while True:
                try:
                    event = client.get(timeout=15)
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
                    continue
                data = json.dumps(event, ensure_ascii=False)
                self.wfile.write(f"data: {data}\n\n".encode("utf-8"))
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            STORE.unsubscribe(client)

    def serve_static(self, path):
        file_path = (PUBLIC_DIR / path.lstrip("/")).resolve()
        if path in {"", "/"}:
            file_path = PUBLIC_DIR / "index.html"
        if not str(file_path).startswith(str(PUBLIC_DIR.resolve())) or not file_path.exists() or file_path.is_dir():
            self.send_error(HTTPStatus.NOT_FOUND, "Not found")
            return
        content_type = "text/plain; charset=utf-8"
        if file_path.suffix == ".html":
            content_type = "text/html; charset=utf-8"
        elif file_path.suffix == ".css":
            content_type = "text/css; charset=utf-8"
        elif file_path.suffix == ".js":
            content_type = "application/javascript; charset=utf-8"
        elif file_path.suffix == ".json":
            content_type = "application/json; charset=utf-8"
        body = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        return


def main():
    ensure_storage()
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8123"))
    server = ThreadingHTTPServer((host, port), RequestHandler)
    print(f"Pet Avatar Studio running on http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
