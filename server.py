#!/usr/bin/env python3
"""
Hangry RVCE - Full-Stack Local Server
Provides static file serving, SQLite persistence, PBKDF2-SHA256 authentication,
role-based access control (Customer vs Canteen Owner), OTP password reset,
and strict per-canteen order routing & live status tracking.
"""

import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "hangry.db")
PORT = int(os.environ.get("PORT", 8080))
HOST = os.environ.get("HOST", "0.0.0.0")

SESSION_TTL = 7 * 24 * 3600  # 7 days
OTP_TTL = 10 * 60            # 10 minutes
PBKDF2_ITERATIONS = 120_000

CANTEENS = {
    "canteen_1": "Café Mingos",
    "canteen_2": "MM Foods (Chem Dept)",
    "canteen_3": "Main Mingos",
    "canteen_4": "MM Foods (Library Block)",
}


def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iter_s, salt, hex_hash = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iter_s),
        )
        return hmac.compare_digest(dk.hex(), hex_hash)
    except Exception:
        return False


def init_db():
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('customer', 'canteen_owner')),
            canteen_id TEXT,
            created_at INTEGER NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            otp_hash TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            token TEXT NOT NULL,
            user_id INTEGER NOT NULL,
            customer_name TEXT NOT NULL,
            customer_username TEXT NOT NULL,
            customer_email TEXT NOT NULL,
            canteen_id TEXT NOT NULL,
            canteen_name TEXT NOT NULL,
            items_json TEXT NOT NULL,
            total INTEGER NOT NULL,
            earned_stamps INTEGER NOT NULL DEFAULT 0,
            pickup_slot INTEGER NOT NULL,
            pickup_day TEXT NOT NULL,
            pickup_date_str TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'placed'
                CHECK(status IN ('placed', 'preparing', 'ready', 'collected', 'cancelled')),
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)

    # Seed the 4 official canteen owner accounts (1 per canteen) and 1 demo student account
    now = int(time.time())
    seed_accounts = [
        ("mingos_owner", "mingos@rvce.edu.in", "Café Mingos Manager", "Mingos@2026", "canteen_owner", "canteen_1"),
        ("mmchem_owner", "mmchem@rvce.edu.in", "MM Foods (Chem) Manager", "Mmchem@2026", "canteen_owner", "canteen_2"),
        ("mainmingos_owner", "mainmingos@rvce.edu.in", "Main Mingos Manager", "Mainmingos@2026", "canteen_owner", "canteen_3"),
        ("mmlib_owner", "mmlib@rvce.edu.in", "MM Foods (Library) Manager", "Mmlib@2026", "canteen_owner", "canteen_4"),
        ("student_demo", "student@rvce.edu.in", "RVCE Student", "Student@2026", "customer", None),
    ]

    for uname, email, fname, pwd, role, cid in seed_accounts:
        existing = cur.execute("SELECT id FROM users WHERE username = ?", (uname,)).fetchone()
        if not existing:
            cur.execute(
                """
                INSERT INTO users (username, email, full_name, password_hash, role, canteen_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (uname, email, fname, hash_password(pwd), role, cid, now),
            )

    conn.commit()
    conn.close()


def mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    if len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
    return f"{masked_local}@{domain}"


def sanitize_user(row) -> dict:
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"],
        "full_name": row["full_name"],
        "role": row["role"],
        "canteen_id": row["canteen_id"],
        "canteen_name": CANTEENS.get(row["canteen_id"]) if row["canteen_id"] else None,
    }


def serialize_order(row) -> dict:
    return {
        "id": row["id"],
        "token": row["token"],
        "user_id": row["user_id"],
        "customer_name": row["customer_name"],
        "customer_username": row["customer_username"],
        "customer_email": row["customer_email"],
        "canteen_id": row["canteen_id"],
        "canteen_name": row["canteen_name"],
        "items": json.loads(row["items_json"]),
        "total": row["total"],
        "earned_stamps": row["earned_stamps"],
        "pickup_slot": row["pickup_slot"],
        "pickup_day": row["pickup_day"],
        "pickup_date_str": row["pickup_date_str"],
        "status": row["status"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


class HangryHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def log_message(self, format, *args):
        # Clean concise server log
        print(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    def send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, status: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length <= 0 or length > 1_000_000:
                return {}
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return None

    def get_auth_user(self, conn):
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None, None
        token = auth[7:].strip()
        if not token:
            return None, None
        now = int(time.time())
        row = conn.execute(
            """
            SELECT u.* FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ? AND s.expires_at > ?
            """,
            (token, now),
        ).fetchone()
        return row, token

    def create_session(self, conn, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        expires_at = int(time.time()) + SESSION_TTL
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at),
        )
        conn.commit()
        return token

    # ---------------- Routing ----------------
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/auth/me":
            return self.handle_me()
        if path == "/api/orders/my":
            return self.handle_my_orders()
        if path == "/api/canteen/orders":
            return self.handle_canteen_orders()
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "time": int(time.time())})

        # Serve static files
        if path == "/":
            self.path = "/login.html"
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/auth/register":
            return self.handle_register()
        if path == "/api/auth/login":
            return self.handle_customer_login()
        if path == "/api/auth/canteen-login":
            return self.handle_canteen_login()
        if path == "/api/auth/logout":
            return self.handle_logout()
        if path == "/api/auth/forgot-password":
            return self.handle_forgot_password()
        if path == "/api/auth/reset-password":
            return self.handle_reset_password()
        if path == "/api/orders":
            return self.handle_create_order()
        return self.send_json(404, {"error": "Endpoint not found"})

    def do_PATCH(self):
        path = urlparse(self.path).path
        m = re.match(r"^/api/canteen/orders/(\d+)/status$", path)
        if m:
            return self.handle_update_order_status(int(m.group(1)))
        return self.send_json(404, {"error": "Endpoint not found"})

    # ---------------- Auth Handlers ----------------
    def handle_register(self):
        data = self.read_json_body()
        if data is None:
            return self.send_json(400, {"error": "Invalid JSON body."})

        full_name = str(data.get("full_name", "")).strip()
        username = str(data.get("username", "")).strip().lower()
        email = str(data.get("email", "")).strip().lower()
        password = str(data.get("password", ""))

        if len(full_name) < 2 or len(full_name) > 60:
            return self.send_json(400, {"error": "Full name must be between 2 and 60 characters."})
        if not re.match(r"^[a-z0-9_]{3,24}$", username):
            return self.send_json(400, {"error": "Username must be 3–24 characters (letters, numbers, underscore only)."})
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return self.send_json(400, {"error": "Please enter a valid email address."})
        if len(password) < 6:
            return self.send_json(400, {"error": "Password must be at least 6 characters long."})

        conn = get_db()
        try:
            existing_u = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
            if existing_u:
                return self.send_json(409, {"error": "That username is already taken."})

            existing_e = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
            if existing_e:
                return self.send_json(409, {"error": "An account with that email ID already exists."})

            now = int(time.time())
            # Public sign-up ALWAYS assigns role='customer' (zero privilege escalation)
            cur = conn.execute(
                """
                INSERT INTO users (username, email, full_name, password_hash, role, canteen_id, created_at)
                VALUES (?, ?, ?, ?, 'customer', NULL, ?)
                """,
                (username, email, full_name, hash_password(password), now),
            )
            conn.commit()
            user_id = cur.lastrowid
            user_row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            token = self.create_session(conn, user_id)
            return self.send_json(201, {"token": token, "user": sanitize_user(user_row)})
        finally:
            conn.close()

    def handle_customer_login(self):
        data = self.read_json_body()
        if data is None:
            return self.send_json(400, {"error": "Invalid JSON body."})

        identifier = str(data.get("identifier", "")).strip().lower()
        password = str(data.get("password", ""))
        if not identifier or not password:
            return self.send_json(400, {"error": "Please enter your username/email and password."})

        conn = get_db()
        try:
            user = conn.execute(
                "SELECT * FROM users WHERE username = ? OR email = ?",
                (identifier, identifier),
            ).fetchone()

            if not user or not verify_password(password, user["password_hash"]):
                return self.send_json(401, {"error": "Invalid username/email or password."})

            if user["role"] != "customer":
                return self.send_json(403, {
                    "error": "Canteen Partner accounts must sign in through the Canteen Staff Portal."
                })

            token = self.create_session(conn, user["id"])
            return self.send_json(200, {"token": token, "user": sanitize_user(user)})
        finally:
            conn.close()

    def handle_canteen_login(self):
        data = self.read_json_body()
        if data is None:
            return self.send_json(400, {"error": "Invalid JSON body."})

        identifier = str(data.get("identifier", "")).strip().lower()
        password = str(data.get("password", ""))
        selected_canteen = str(data.get("canteen_id", "")).strip()

        if not identifier or not password:
            return self.send_json(400, {"error": "Please enter your staff username/email and password."})

        conn = get_db()
        try:
            user = conn.execute(
                "SELECT * FROM users WHERE username = ? OR email = ?",
                (identifier, identifier),
            ).fetchone()

            if not user or not verify_password(password, user["password_hash"]):
                return self.send_json(401, {"error": "Invalid canteen credentials."})

            # STRICT ROLE GATE: Normal users/students CANNOT log into canteen portal
            if user["role"] != "canteen_owner" or not user["canteen_id"]:
                print(f"[SECURITY] Blocked non-staff user '{user['username']}' from Canteen Portal login!")
                return self.send_json(403, {
                    "error": "Access Denied: Student/Customer accounts are not authorized to access the Canteen Owner Portal. Please use the Student Login."
                })

            # If user selected a specific canteen on the login form, ensure it matches their assigned canteen
            if selected_canteen and selected_canteen != user["canteen_id"]:
                assigned_name = CANTEENS.get(user["canteen_id"], user["canteen_id"])
                return self.send_json(403, {
                    "error": f"Account mismatch: This login belongs exclusively to {assigned_name}."
                })

            token = self.create_session(conn, user["id"])
            return self.send_json(200, {"token": token, "user": sanitize_user(user)})
        finally:
            conn.close()

    def handle_logout(self):
        conn = get_db()
        try:
            _, token = self.get_auth_user(conn)
            if token:
                conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                conn.commit()
            return self.send_json(200, {"ok": True})
        finally:
            conn.close()

    def handle_me(self):
        conn = get_db()
        try:
            user, _ = self.get_auth_user(conn)
            if not user:
                return self.send_json(401, {"error": "Not authenticated."})
            return self.send_json(200, {"user": sanitize_user(user)})
        finally:
            conn.close()

    def handle_forgot_password(self):
        data = self.read_json_body()
        if data is None:
            return self.send_json(400, {"error": "Invalid JSON body."})

        identifier = str(data.get("identifier", "")).strip().lower()
        portal = str(data.get("portal", "customer")).strip()

        if not identifier:
            return self.send_json(400, {"error": "Please enter your registered email ID or username."})

        conn = get_db()
        try:
            user = conn.execute(
                "SELECT * FROM users WHERE username = ? OR email = ?",
                (identifier, identifier),
            ).fetchone()

            if not user:
                return self.send_json(404, {"error": "No account found with that username or email ID."})

            if portal == "canteen" and user["role"] != "canteen_owner":
                return self.send_json(403, {"error": "Student accounts cannot reset passwords via the Canteen Portal."})
            if portal == "customer" and user["role"] != "customer":
                return self.send_json(403, {"error": "Canteen Partner accounts must reset passwords via the Canteen Staff Portal."})

            otp = f"{secrets.randbelow(900000) + 100000}"
            otp_hash = hash_password(otp)
            expires_at = int(time.time()) + OTP_TTL

            # Invalidate previous unused OTPs for this user
            conn.execute("UPDATE password_resets SET used = 1 WHERE user_id = ?", (user["id"],))
            conn.execute(
                "INSERT INTO password_resets (user_id, otp_hash, expires_at, used) VALUES (?, ?, ?, 0)",
                (user["id"], otp_hash, expires_at),
            )
            conn.commit()

            print(f"[MAIL OTP] To: {user['email']} | User: {user['username']} | OTP: {otp}")
            return self.send_json(200, {
                "ok": True,
                "email_masked": mask_email(user["email"]),
                "message": f"A 6-digit verification code has been dispatched to {mask_email(user['email'])}.",
                "dev_otp": otp,  # Exposed for local campus mail inbox simulation
            })
        finally:
            conn.close()

    def handle_reset_password(self):
        data = self.read_json_body()
        if data is None:
            return self.send_json(400, {"error": "Invalid JSON body."})

        identifier = str(data.get("identifier", "")).strip().lower()
        otp = str(data.get("otp", "")).strip()
        new_password = str(data.get("new_password", ""))

        if not identifier or not otp or len(new_password) < 6:
            return self.send_json(400, {"error": "Please provide identifier, 6-digit OTP, and a new password (min 6 chars)."})

        conn = get_db()
        try:
            user = conn.execute(
                "SELECT * FROM users WHERE username = ? OR email = ?",
                (identifier, identifier),
            ).fetchone()
            if not user:
                return self.send_json(404, {"error": "Account not found."})

            now = int(time.time())
            reset_row = conn.execute(
                """
                SELECT * FROM password_resets
                WHERE user_id = ? AND used = 0 AND expires_at > ?
                ORDER BY id DESC LIMIT 1
                """,
                (user["id"], now),
            ).fetchone()

            if not reset_row or not verify_password(otp, reset_row["otp_hash"]):
                return self.send_json(400, {"error": "Invalid or expired verification code."})

            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(new_password), user["id"]),
            )
            conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (reset_row["id"],))
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
            conn.commit()
            return self.send_json(200, {"ok": True, "message": "Password updated successfully. You can now sign in."})
        finally:
            conn.close()

    # ---------------- Order Handlers ----------------
    def handle_create_order(self):
        conn = get_db()
        try:
            user, _ = self.get_auth_user(conn)
            if not user:
                return self.send_json(401, {"error": "Please sign in as a student to place an order."})
            if user["role"] != "customer":
                return self.send_json(403, {"error": "Only student/customer accounts can place food orders."})

            data = self.read_json_body()
            if data is None:
                return self.send_json(400, {"error": "Invalid JSON body."})

            canteen_id = str(data.get("canteen_id", "")).strip()
            if canteen_id not in CANTEENS:
                return self.send_json(400, {"error": "Invalid canteen selected."})

            items = data.get("items", [])
            if not isinstance(items, list) or not items:
                return self.send_json(400, {"error": "Cart cannot be empty."})

            customer_name = str(data.get("customer_name", "")).strip() or user["full_name"]
            total = int(data.get("total", 0))
            earned_stamps = int(data.get("earned_stamps", 0))
            pickup_slot = int(data.get("pickup_slot", 0))
            pickup_day = str(data.get("pickup_day", "d"))
            pickup_date_str = str(data.get("pickup_date_str", ""))

            # Server-side 10-minute prep buffer check for today's orders
            if pickup_day == "d":
                lt = time.localtime()
                cur_m = lt.tm_hour * 60 + lt.tm_min
                if pickup_slot < cur_m + 10:
                    return self.send_json(400, {
                        "error": "Pickup time must be at least 10 minutes from current time."
                    })

            token_num = str(1000 + secrets.randbelow(9000))
            now = int(time.time())
            cur = conn.execute(
                """
                INSERT INTO orders (
                    token, user_id, customer_name, customer_username, customer_email,
                    canteen_id, canteen_name, items_json, total, earned_stamps,
                    pickup_slot, pickup_day, pickup_date_str, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?, ?)
                """,
                (
                    token_num,
                    user["id"],
                    customer_name,
                    user["username"],
                    user["email"],
                    canteen_id,
                    CANTEENS[canteen_id],
                    json.dumps(items),
                    total,
                    earned_stamps,
                    pickup_slot,
                    pickup_day,
                    pickup_date_str,
                    now,
                    now,
                ),
            )
            conn.commit()
            order_row = conn.execute("SELECT * FROM orders WHERE id = ?", (cur.lastrowid,)).fetchone()
            print(f"[NEW ORDER] #{token_num} -> {CANTEENS[canteen_id]} ({canteen_id}) from {customer_name} (@{user['username']})")
            return self.send_json(201, {"order": serialize_order(order_row)})
        finally:
            conn.close()

    def handle_my_orders(self):
        conn = get_db()
        try:
            user, _ = self.get_auth_user(conn)
            if not user:
                return self.send_json(401, {"error": "Not authenticated."})
            rows = conn.execute(
                "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20",
                (user["id"],),
            ).fetchall()
            return self.send_json(200, {"orders": [serialize_order(r) for r in rows]})
        finally:
            conn.close()

    def handle_canteen_orders(self):
        conn = get_db()
        try:
            user, _ = self.get_auth_user(conn)
            if not user:
                return self.send_json(401, {"error": "Not authenticated."})
            if user["role"] != "canteen_owner" or not user["canteen_id"]:
                return self.send_json(403, {"error": "Forbidden: Canteen Partner access required."})

            # STRICT CANTEEN ISOLATION:
            # Uses user["canteen_id"] strictly from authenticated server session.
            # Orders from the other 3 canteens are NEVER exposed here.
            rows = conn.execute(
                "SELECT * FROM orders WHERE canteen_id = ? ORDER BY created_at DESC LIMIT 100",
                (user["canteen_id"],),
            ).fetchall()
            return self.send_json(200, {
                "canteen_id": user["canteen_id"],
                "canteen_name": CANTEENS.get(user["canteen_id"]),
                "orders": [serialize_order(r) for r in rows],
            })
        finally:
            conn.close()

    def handle_update_order_status(self, order_id: int):
        conn = get_db()
        try:
            user, _ = self.get_auth_user(conn)
            if not user:
                return self.send_json(401, {"error": "Not authenticated."})
            if user["role"] != "canteen_owner" or not user["canteen_id"]:
                return self.send_json(403, {"error": "Forbidden: Canteen Partner access required."})

            data = self.read_json_body()
            if data is None:
                return self.send_json(400, {"error": "Invalid JSON body."})
            new_status = str(data.get("status", "")).strip()
            if new_status not in ("placed", "preparing", "ready", "collected", "cancelled"):
                return self.send_json(400, {"error": "Invalid order status."})

            order = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
            if not order:
                return self.send_json(404, {"error": "Order not found."})

            # STRICT OWNERSHIP CHECK: Canteen A cannot update Canteen B's order
            if order["canteen_id"] != user["canteen_id"]:
                print(f"[SECURITY] Blocked {user['username']} ({user['canteen_id']}) from modifying order #{order_id} belonging to {order['canteen_id']}!")
                return self.send_json(403, {"error": "Access Denied: This order belongs to a different canteen."})

            now = int(time.time())
            conn.execute(
                "UPDATE orders SET status = ?, updated_at = ? WHERE id = ?",
                (new_status, now, order_id),
            )
            conn.commit()
            updated = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
            return self.send_json(200, {"order": serialize_order(updated)})
        finally:
            conn.close()


def main():
    init_db()
    mimetypes.add_type("image/webp", ".webp")
    server = ThreadingHTTPServer((HOST, PORT), HangryHandler)
    print("=" * 60)
    print(f"Hangry RVCE Server running on http://127.0.0.1:{PORT}")
    print(f"Student Portal:  http://127.0.0.1:{PORT}/index.html")
    print(f"Student Login:   http://127.0.0.1:{PORT}/login.html")
    print(f"Canteen Login:   http://127.0.0.1:{PORT}/canteen-login.html")
    print(f"Canteen Portal:  http://127.0.0.1:{PORT}/canteen.html")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Hangry RVCE Server...")
        server.server_close()


if __name__ == "__main__":
    main()
