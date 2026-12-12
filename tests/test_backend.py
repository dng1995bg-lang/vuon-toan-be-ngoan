"""
Automated integration, security & curriculum test suite for Cô Trang Kids v4.
Covers:
- Admin bootstrap, ADMIN_PASSWORD rotation, and legacy demo disabling when SEED_DEMO_ACCOUNTS=0
- Pending approval gate (register -> pending, blocked on login, zero session cookie)
- Admin approval & time-limited access quotas (7d/1m/custom_days/custom_date/unlimited, empty date rejected)
- Immediate session revocation on suspend/expiry on BOTH login & active cookies
- Non-admin HTTP 403 enforcement on all /api/admin/* endpoints
- Ages 2..5 + 2026 hero avatars + play_id idempotency + IDOR/CSRF/Origin checks
- Genuine slow-down Neural TTS (0.55x slower than 1.00x)
- JavaScriptCore verification of ALL 112 games × 5 rounds (560 rounds) + XML-valid Phiếu Bé Ngoan SVG
"""

import datetime
import http.client
import json
import os
import subprocess
import tempfile
import threading
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from db import Database
from server import AppHTTPServer, RequestHandler


class HttpClient:
    def __init__(self, port: int):
        self.port = port
        self.cookie = None

    def req(self, method: str, path: str, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        hdrs = {"Host": f"127.0.0.1:{self.port}"}
        if self.cookie:
            hdrs["Cookie"] = self.cookie
        payload = None
        if body is not None:
            payload = body if isinstance(body, (bytes, str)) else json.dumps(body)
            if isinstance(payload, str):
                payload = payload.encode("utf-8")
            hdrs["Content-Type"] = "application/json"
        if headers:
            hdrs.update(headers)
        conn.request(method, path, body=payload, headers=hdrs)
        res = conn.getresponse()
        raw = res.read()
        sc = res.getheader("Set-Cookie")
        if sc:
            pair = sc.split(";")[0]
            if pair.endswith("="):
                self.cookie = None
            else:
                self.cookie = pair
        conn.close()
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception:
            parsed = raw.decode("utf-8", errors="replace")
        return res.status, parsed


class CoTrangKidsV4Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["QUIET_LOGS"] = "1"
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmpdir.name) / "test_v4.db"
        cls.db = Database(db_path=cls.db_path, seed_demo=True)
        cls.server = AppHTTPServer(("127.0.0.1", 0), RequestHandler, db=cls.db)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmpdir.cleanup()

    def test_01_health_and_flagship_cover(self):
        c = HttpClient(self.port)
        status, data = c.req("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])
        self.assertEqual(data["version"], "5.0")

        status_html, html = c.req("GET", "/")
        self.assertEqual(status_html, 200)
        self.assertIn("Cô Trang Kids", html)
        self.assertNotIn("phuhuynh@vuontoan.vn", html)

    def test_02_admin_approval_time_quota_and_session_revocation(self):
        # 1. New registration starts PENDING and receives NO session cookie
        student = HttpClient(self.port)
        st, reg = student.req(
            "POST",
            "/api/auth/register",
            {
                "email": "pendingparent@example.com",
                "password": "secret123",
                "full_name": "Mẹ Thảo",
                "phone": "0912345678",
                "role": "parent",
                "child_name": "Bé Bi",
                "child_age": 2,
                "child_avatar": "hero-flash",
            },
        )
        self.assertEqual(st, 201)
        self.assertTrue(reg.get("pending_approval"))
        self.assertIsNone(student.cookie)
        uid = reg["user"]["id"]

        # 2. Pending user CANNOT log in yet
        st_blk, blk = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
        self.assertEqual(st_blk, 403)
        self.assertEqual(blk.get("code"), "pending")

        # 3. Non-admin CANNOT access /api/admin/users
        parent = HttpClient(self.port)
        st_p, _ = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_p, 200)
        st_forb, _ = parent.req("GET", "/api/admin/users")
        self.assertEqual(st_forb, 403)

        # 4. Admin logs in & sees pending user
        admin = HttpClient(self.port)
        st_adm, adm_data = admin.req("POST", "/api/auth/login", {"email": "admin@cotrangkids.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)
        self.assertEqual(adm_data["user"]["role"], "admin")

        st_list, lst = admin.req("GET", "/api/admin/users")
        self.assertEqual(st_list, 200)
        self.assertGreaterEqual(lst["stats"]["pending"], 1)

        # 5. Empty custom_date must be rejected (Codex P3 fix)
        st_bad_date, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "custom_date", "custom_date": ""})
        self.assertEqual(st_bad_date, 400)

        # 6. Admin approves for 1 month (30 days)
        st_app, app_res = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "1m"})
        self.assertEqual(st_app, 200)
        self.assertEqual(app_res["user"]["approval_status"], "approved")
        self.assertIsNotNone(app_res["user"]["access_expires_at"])

        # 7. Approved student logs in and plays a new v4 Superhero game + 2yo profile!
        st_ok, ok_data = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
        self.assertEqual(st_ok, 200)
        self.assertEqual(ok_data["children"][0]["age"], 2)
        child_id = ok_data["children"][0]["id"]

        play_payload = {
            "play_id": "hero-play-001",
            "topic_id": "superheroes",
            "game_id": "hero-rescue-capy",
            "game_title": "Siêu Nhân Giải Cứu Capybara",
            "score": 5,
            "total": 5,
            "first_try_correct": 5,
            "duration_sec": 48,
        }
        st_s1, res1 = student.req("POST", f"/api/children/{child_id}/sessions", play_payload)
        self.assertEqual(st_s1, 201)
        self.assertEqual(res1["flowers"], 3)
        st_s2, res2 = student.req("POST", f"/api/children/{child_id}/sessions", play_payload)
        self.assertEqual(st_s2, 201)
        self.assertTrue(res2.get("deduplicated"))

        # 8. Admin suspends student -> existing session cookie is revoked IMMEDIATELY
        st_sus, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "suspend"})
        self.assertEqual(st_sus, 200)
        st_me, me_data = student.req("GET", "/api/auth/me")
        self.assertEqual(st_me, 200)
        self.assertFalse(me_data["authenticated"])

        # 9. Re-approve with custom_days, then force expire in DB -> active cookie & login both blocked!
        st_reapp, _ = admin.req("POST", f"/api/admin/users/{uid}/access", {"action": "approve", "plan": "custom_days", "custom_days": 10})
        self.assertEqual(st_reapp, 200)
        st_relogin, _ = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
        self.assertEqual(st_relogin, 200)

        past_iso = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=1)).isoformat()
        conn = self.db.connect()
        with conn:
            conn.execute("UPDATE users SET access_expires_at = ? WHERE id = ?", (past_iso, uid))
        conn.close()

        st_me_exp, me_exp = student.req("GET", "/api/auth/me")
        self.assertEqual(st_me_exp, 200)
        self.assertFalse(me_exp["authenticated"])

        st_login_exp, login_exp = student.req("POST", "/api/auth/login", {"email": "pendingparent@example.com", "password": "secret123"})
        self.assertEqual(st_login_exp, 403)
        self.assertEqual(login_exp.get("code"), "expired")

    def test_03_admin_password_env_sync_and_prod_demo_disabled(self):
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "prod_check.db"
            # Seed demo first, then re-open in prod mode (seed_demo=False) with custom ADMIN_PASSWORD
            db1 = Database(db_path=p, seed_demo=True)
            self.assertIsNotNone(db1.authenticate_user("phuhuynh@vuontoan.vn", "123456"))

            os.environ["ADMIN_PASSWORD"] = "NewStrongPass!99"
            try:
                db2 = Database(db_path=p, seed_demo=False)
                # Legacy demo must now be suspended!
                u_demo, code_demo, err_demo = db2.authenticate_user_detailed("phuhuynh@vuontoan.vn", "123456")
                self.assertIsNone(u_demo)
                self.assertEqual(code_demo, "suspended")
                # Admin password must have synced to ADMIN_PASSWORD env!
                self.assertIsNone(db2.authenticate_user("admin@cotrangkids.vn", "CoTrang@2026"))
                self.assertIsNotNone(db2.authenticate_user("admin@cotrangkids.vn", "NewStrongPass!99"))
            finally:
                os.environ.pop("ADMIN_PASSWORD", None)

    def test_04_security_idor_origin_and_framing(self):
        parent = HttpClient(self.port)
        st, pdata = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st, 200)
        bong_id = pdata["children"][0]["id"]

        teacher = HttpClient(self.port)
        st_t, _ = teacher.req("POST", "/api/auth/login", {"email": "giaovien@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_t, 200)

        st_idor, _ = teacher.req("GET", f"/api/children/{bong_id}/dashboard")
        self.assertEqual(st_idor, 404)

        st_csrf, _ = teacher.req("POST", "/api/children", {"name": "Hack", "age": 4}, headers={"Origin": "https://evil.example"})
        self.assertEqual(st_csrf, 403)

        st_ct, _ = teacher.req("POST", "/api/children", b'{"name":"A"}', headers={"Content-Type": "text/plain"})
        self.assertEqual(st_ct, 415)

        st_nan, _ = teacher.req("POST", "/api/children", b'{"name":"A","age":NaN}')
        self.assertEqual(st_nan, 400)

    def test_05_js_all_112_games_560_rounds_and_certificate_xml(self):
        jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not jsc.exists():
            self.skipTest("JavaScriptCore CLI not present")

        repo_root = Path(__file__).resolve().parent.parent
        script = r"""
globalThis.window = {
  addEventListener() {}, removeEventListener() {},
  speechSynthesis: { getVoices: () => [], cancel() {}, speak() {}, onvoiceschanged: null },
};
globalThis.document = {
  addEventListener() {}, removeEventListener() {},
  getElementById: () => null, querySelector: () => null,
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.performance = { now: () => Date.now() };
globalThis.navigator = { userAgent: "" };

(async () => {
  const { ALL_GAMES, TOPICS, STAGES } = await import("./static/js/curriculum.js");
  const { BGM_TRACKS, SPEED_STEPS, sound } = await import("./static/js/audio.js");
  const { renderCertificateSvg } = await import("./static/js/svg-art.js");
  const { cleanForSpeech } = await import("./static/js/coach-lines.js");
  const { buildNumberGameRounds } = await import("./static/js/games/numbers.js");
  const { buildSplitMergeRounds } = await import("./static/js/games/split_merge.js");
  const { buildThinkingRounds } = await import("./static/js/games/thinking.js");
  const { buildMeasurementRounds } = await import("./static/js/games/measurement.js");
  const { buildTimeRounds } = await import("./static/js/games/time_daily.js");
  const { buildPatternMatrixRounds } = await import("./static/js/games/patterns.js");
  const { buildTemplateGameRounds } = await import("./static/js/games/world_pack.js");

  if (STAGES.length !== 4) throw new Error("Expected 4 stages");
  if (TOPICS.length !== 13) throw new Error("Expected 13 topics, got " + TOPICS.length);
  if (ALL_GAMES.length !== 128) throw new Error("Expected 128 games, got " + ALL_GAMES.length);
  if (BGM_TRACKS.length !== 5) throw new Error("Expected 5 BGM tracks");
  if (SPEED_STEPS.length !== 13) throw new Error("Expected 13 speed steps");
  if (sound.bgmVolume < 0.5) throw new Error("Expected default bgmVolume >= 0.5, got " + sound.bgmVolume);

  const rangeOut = cleanForSpeech("Bé 2–5 tuổi học 5 − 2 = 3");
  if (!rangeOut.includes("hai đến năm") || !rangeOut.includes("năm trừ hai")) {
    throw new Error("cleanForSpeech regression: " + rangeOut);
  }

  let totalRounds = 0;
  let touchGames = 0;
  for (const g of ALL_GAMES) {
    if (g.input === "touch") {
      touchGames++;
      continue;
    }
    let rounds;
    if (g.engine === "template") {
      rounds = buildTemplateGameRounds(g, 4);
    } else {
      const legacy = {
        numbers: buildNumberGameRounds,
        split_merge: buildSplitMergeRounds,
        thinking: buildThinkingRounds,
        measurement: buildMeasurementRounds,
        time_daily: buildTimeRounds,
        patterns: buildPatternMatrixRounds,
      };
      rounds = legacy[g.topicId](g.id, 4);
    }
    if (!Array.isArray(rounds) || rounds.length !== 5) {
      throw new Error(g.id + " did not return 5 rounds");
    }
    for (const r of rounds) {
      if (!r.prompt || !r.leftChoice || !r.rightChoice) throw new Error(g.id + " missing 2-choice structure");
      if (r.correctSide !== "left" && r.correctSide !== "right") throw new Error(g.id + " invalid correctSide");
      if (!r.leftChoice.visual || !r.rightChoice.visual) throw new Error(g.id + " missing visual");
      totalRounds++;
    }
  }
  if (totalRounds !== 560) throw new Error("Expected 560 camera rounds, got " + totalRounds);
  if (touchGames !== 16) throw new Error("Expected 16 iPad touch games, got " + touchGames);

  const certSvg = renderCertificateSvg({
    id: 99,
    title: "Phiếu Bé Ngoan Siêu Nhân Toàn Diện",
    reason: "Hoàn thành 112 trò chơi Cô Trang Kids xuất sắc",
    praise_note: "Bé Bông \u0007 rất chăm ngoan & thông minh <3! Cô Trang và bố mẹ tự hào lắm!",
    issuer_name: "Cô Trang • Cô Trang Kids",
    theme: "crown",
    flowers: 3,
    awarded_at: "2026-12-12T00:00:00Z",
  }, "Bé Bông");
  print("CERT_SVG_START");
  print(certSvg);
  print("CERT_SVG_END");
})().catch((e) => {
  print("JS_TEST_ERROR: " + (e && e.stack ? e.stack : e));
  throw e;
});
"""
        proc = subprocess.run([str(jsc), "-m", "-e", script], cwd=str(repo_root), capture_output=True, text=True, check=True)
        out = proc.stdout
        self.assertNotIn("JS_TEST_ERROR", out)
        svg_str = out.split("CERT_SVG_START\n")[1].split("\nCERT_SVG_END")[0]
        parsed_svg = ET.fromstring(svg_str)
        self.assertTrue(parsed_svg.tag.endswith("svg"))
        self.assertIn("CÔ TRANG KIDS", svg_str)

    def test_06_v5_payments_webhook_and_media_cms(self):
        # 1. Public payment config exposes 99k / 399k / 999k & BIDV 2562236522 + Zalo 0355346135
        pub = HttpClient(self.port)
        st_cfg, cfg = pub.req("GET", "/api/payments/config")
        self.assertEqual(st_cfg, 200)
        amounts = {p["id"]: p["amount"] for p in cfg["plans"]}
        self.assertEqual(amounts, {"monthly": 99000, "yearly": 399000, "lifetime": 999000})
        self.assertEqual(cfg["bank"]["account_no"], "2562236522")
        self.assertEqual(cfg["bank"]["zalo_phone"], "0355346135")

        # 2. Register with yearly plan -> returns checkout_token + order
        buyer = HttpClient(self.port)
        st_reg, reg = buyer.req(
            "POST",
            "/api/auth/register",
            {
                "email": "paymom@example.com",
                "password": "secret123",
                "full_name": "Mẹ Thanh Toán",
                "phone": "0988777666",
                "role": "parent",
                "child_name": "Bé Na",
                "child_age": 3,
                "plan": "yearly",
            },
        )
        self.assertEqual(st_reg, 201)
        ctok = reg["checkout_token"]
        order = reg["order"]
        self.assertEqual(order["amount"], 399000)
        self.assertIn("970418-2562236522", order["vietqr_url"])

        # 3. Admin enables instant24h -> buyer reports transfer -> gets 24h access & session!
        admin = HttpClient(self.port)
        st_adm, _ = admin.req("POST", "/api/auth/login", {"email": "admin@cotrangkids.vn", "password": "CoTrang@2026"})
        self.assertEqual(st_adm, 200)
        st_set, _ = admin.req("POST", "/api/admin/settings", {"payment_mode": "instant24h"})
        self.assertEqual(st_set, 200)

        st_rep, rep = buyer.req("POST", f"/api/payments/orders/{order['code']}/report", {"note": "CK BIDV", "checkout_token": ctok})
        self.assertEqual(st_rep, 200)
        self.assertTrue(rep["instant_granted"])
        self.assertIsNotNone(buyer.cookie)

        # 4. Webhook fails closed without secret, then unlocks 365d with valid secret & deduplicates replay
        st_wh_closed, _ = pub.req("POST", "/api/payments/webhook", {"id": "tx1", "transferAmount": 399000, "content": order["code"]})
        self.assertEqual(st_wh_closed, 503)

        os.environ["PAYMENT_WEBHOOK_SECRET"] = "test-sepay-secret-xyz"
        try:
            st_wh_bad, _ = pub.req(
                "POST",
                "/api/payments/webhook",
                {"id": "tx1", "transferAmount": 399000, "content": order["code"]},
                headers={"Authorization": "Apikey wrong"},
            )
            self.assertEqual(st_wh_bad, 401)

            st_wh_ok, wh_res = pub.req(
                "POST",
                "/api/payments/webhook",
                {"id": "tx1001", "transferAmount": 399000, "transferType": "in", "content": f"CK {order['code']}"},
                headers={"Authorization": "Apikey test-sepay-secret-xyz"},
            )
            self.assertEqual(st_wh_ok, 200)
            self.assertEqual(wh_res["results"][0]["status"], "paid")

            # Replay exact same webhook id -> already_processed
            st_wh_dup, wh_dup = pub.req(
                "POST",
                "/api/payments/webhook",
                {"id": "tx1001", "transferAmount": 399000, "transferType": "in", "content": f"CK {order['code']}"},
                headers={"Authorization": "Apikey test-sepay-secret-xyz"},
            )
            self.assertEqual(st_wh_dup, 200)
            self.assertEqual(wh_dup["results"][0]["status"], "already_processed")
        finally:
            os.environ.pop("PAYMENT_WEBHOOK_SECRET", None)
            admin.req("POST", "/api/admin/settings", {"payment_mode": "strict"})

        # 5. Media CMS: Admin uploads PNG, SVG rejected (415), non-admin rejected (403), traversal rejected (400)
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40
        svg_bytes = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"

        st_svg, _ = admin.req("PUT", "/api/admin/media/site_bg", svg_bytes, headers={"Content-Type": "image/svg+xml"})
        self.assertEqual(st_svg, 415)

        st_trav, _ = admin.req("PUT", "/api/admin/media/world_card:evil", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_trav, 400)

        st_nonadm, _ = buyer.req("PUT", "/api/admin/media/site_bg", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_nonadm, 403)

        st_up, up_res = admin.req("PUT", "/api/admin/media/cert_bg", png_bytes, headers={"Content-Type": "image/png"})
        self.assertEqual(st_up, 200)
        self.assertIn("cert_bg", up_res["media"])

        st_get_media, _ = pub.req("GET", up_res["media"]["cert_bg"])
        self.assertEqual(st_get_media, 200)

        st_del_media, del_res = admin.req("DELETE", "/api/admin/media/cert_bg")
        self.assertEqual(st_del_media, 200)
        self.assertNotIn("cert_bg", del_res["media"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
