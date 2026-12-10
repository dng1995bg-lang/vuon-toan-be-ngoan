"""
Automated integration & security test suite for Vườn Toán Bé Ngoan.
Covers HTTP API, SQLite transactions, play_id idempotency, IDOR protection, CSRF/Origin checks,
and JavaScriptCore verification of all 18 games & XML-valid Phiếu Bé Ngoan SVG generation.
"""

import http.client
import json
import os
import re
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
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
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


class VuonToanBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ["QUIET_LOGS"] = "1"
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = Path(cls.tmpdir.name) / "test.db"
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

    def test_01_health_and_static_index(self):
        c = HttpClient(self.port)
        status, data = c.req("GET", "/api/health")
        self.assertEqual(status, 200)
        self.assertTrue(data["ok"])

        status_html, html = c.req("GET", "/")
        self.assertEqual(status_html, 200)
        self.assertIn("Vườn Toán Bé Ngoan", html)

    def test_02_demo_login_and_dashboard(self):
        c = HttpClient(self.port)
        st, data = c.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st, 200)
        self.assertEqual(data["user"]["role"], "parent")
        self.assertEqual(len(data["children"]), 2)

        bong_id = data["children"][0]["id"]
        st2, dash = c.req("GET", f"/api/children/{bong_id}/dashboard")
        self.assertEqual(st2, 200)
        self.assertEqual(dash["child"]["name"], "Bé Bông")
        self.assertGreaterEqual(len(dash["certificates"]), 3)

    def test_03_register_child_crud_and_sessions_idempotency(self):
        c = HttpClient(self.port)
        st, reg = c.req(
            "POST",
            "/api/auth/register",
            {
                "email": "testparent@example.com",
                "password": "secret123",
                "full_name": "Bố Nam",
                "role": "parent",
                "child_name": "Bé Mít",
                "child_age": 5,
                "child_avatar": "fox",
            },
        )
        self.assertEqual(st, 201)
        child_id = reg["children"][0]["id"]

        # Reject mismatched game_id & topic_id
        st_bad, _ = c.req(
            "POST",
            f"/api/children/{child_id}/sessions",
            {"topic_id": "numbers", "game_id": "pat-matrix-3x3", "score": 5, "total": 5},
        )
        self.assertEqual(st_bad, 400)

        # Record valid session with play_id
        play_payload = {
            "play_id": "unique-play-001",
            "topic_id": "patterns",
            "game_id": "pat-matrix-3x3",
            "game_title": "Ma Trận 3×3 Siêu Trí Tuệ",
            "score": 5,
            "total": 5,
            "first_try_correct": 4,
            "duration_sec": 62,
        }
        st_s1, res1 = c.req("POST", f"/api/children/{child_id}/sessions", play_payload)
        self.assertEqual(st_s1, 201)
        self.assertEqual(res1["flowers"], 3)
        self.assertIsNotNone(res1["certificate"])
        stars_after_first = res1["total_stars"]

        # Retry exact same play_id — must deduplicate and NOT add extra stars!
        st_s2, res2 = c.req("POST", f"/api/children/{child_id}/sessions", play_payload)
        self.assertEqual(st_s2, 201)
        self.assertTrue(res2.get("deduplicated"))
        self.assertEqual(res2["total_stars"], stars_after_first)

        # Create custom Phiếu Bé Ngoan & edit its note
        st_cc, cc = c.req(
            "POST",
            f"/api/children/{child_id}/certificates",
            {
                "title": "Phiếu Bé Ngoan Cuối Tuần",
                "reason": "Tự giác dọn đồ chơi",
                "praise_note": "Bố khen Bé Mít rất ngoan!",
                "theme": "crown",
                "flowers": 3,
            },
        )
        self.assertEqual(st_cc, 201)
        cert_id = cc["certificate"]["id"]

        st_upd, upd = c.req(
            "PUT",
            f"/api/certificates/{cert_id}",
            {"praise_note": "Bố mẹ thưởng bé đi công viên nhé!"},
        )
        self.assertEqual(st_upd, 200)
        self.assertIn("công viên", upd["certificate"]["praise_note"])

        # Cannot delete last remaining child
        st_del_fail, _ = c.req("DELETE", f"/api/children/{child_id}")
        self.assertEqual(st_del_fail, 400)

        # Add second child then delete it cleanly
        st_add2, added = c.req("POST", "/api/children", {"name": "Bé Na", "age": 4, "avatar": "cat"})
        self.assertEqual(st_add2, 201)
        c2_id = added["child"]["id"]
        st_del_ok, _ = c.req("DELETE", f"/api/children/{c2_id}")
        self.assertEqual(st_del_ok, 200)

    def test_04_security_idor_origin_and_framing(self):
        parent = HttpClient(self.port)
        st, pdata = parent.req("POST", "/api/auth/login", {"email": "phuhuynh@vuontoan.vn", "password": "123456"})
        self.assertEqual(st, 200)
        bong_id = pdata["children"][0]["id"]

        teacher = HttpClient(self.port)
        st_t, _ = teacher.req("POST", "/api/auth/login", {"email": "giaovien@vuontoan.vn", "password": "123456"})
        self.assertEqual(st_t, 200)

        # IDOR: teacher must NOT read or mutate parent's child
        st_idor, _ = teacher.req("GET", f"/api/children/{bong_id}/dashboard")
        self.assertEqual(st_idor, 404)

        # Cross-origin mutation rejected with 403
        st_csrf, _ = teacher.req(
            "POST",
            "/api/children",
            {"name": "Hack", "age": 4},
            headers={"Origin": "https://evil.example"},
        )
        self.assertEqual(st_csrf, 403)

        # Wrong Content-Type rejected with 415
        st_ct, _ = teacher.req(
            "POST",
            "/api/children",
            b'{"name":"A"}',
            headers={"Content-Type": "text/plain"},
        )
        self.assertEqual(st_ct, 415)

        # Non-finite JSON rejected with 400
        st_nan, _ = teacher.req("POST", "/api/children", b'{"name":"A","age":NaN}')
        self.assertEqual(st_nan, 400)

    def test_05_js_all_18_games_and_certificate_xml(self):
        jsc = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not jsc.exists():
            self.skipTest("JavaScriptCore CLI not present")

        root = Path(__file__).resolve().parent.parent / "static" / "js"
        files = [
            root / "curriculum.js",
            root / "svg-art.js",
            root / "games" / "numbers.js",
            root / "games" / "split_merge.js",
            root / "games" / "thinking.js",
            root / "games" / "measurement.js",
            root / "games" / "time_daily.js",
            root / "games" / "patterns.js",
        ]
        engine_lines = (root / "games" / "engine.js").read_text().splitlines()
        s_idx = next(i for i, l in enumerate(engine_lines) if l.startswith("export function shuffle"))
        e_idx = next(i for i, l in enumerate(engine_lines[s_idx:], s_idx) if l.startswith("export class"))
        combined = "\n".join(engine_lines[s_idx:e_idx]) + "\n" + "\n".join(f.read_text() for f in files)
        combined = re.sub(r"^import .*\n|^export ", "", combined, flags=re.M)
        combined += r"""
const sound = { playCount() {}, playTap() {}, speak() {}, voiceEnabled: false };
const VN_NUMBERS = ['Không','Một','Hai','Ba','Bốn','Năm','Sáu','Bảy','Tám','Chín','Mười'];
const api = { isLocked: () => false, markCorrect() {}, markWrong() {}, showHint() {} };
const builders = {
  numbers: buildNumberGameRounds,
  split_merge: buildSplitMergeRounds,
  thinking: buildThinkingRounds,
  measurement: buildMeasurementRounds,
  time_daily: buildTimeRounds,
  patterns: buildPatternMatrixRounds,
};
if (ALL_GAMES.length !== 18) throw new Error('Expected 18 games, got ' + ALL_GAMES.length);
for (const g of ALL_GAMES) {
  const rounds = builders[g.topicId](g.id, 5);
  if (rounds.length !== 5) throw new Error(g.id + ' did not return 5 rounds');
  for (const r of rounds) {
    const stage = { innerHTML: '', querySelectorAll: () => [], querySelector: () => ({ addEventListener() {}, querySelectorAll: () => [] }) };
    r.render(stage, api);
    if (!stage.innerHTML || stage.innerHTML.length < 40) throw new Error(g.id + ' empty stage');
  }
}
const certSvg = renderCertificateSvg({
  id: 99,
  title: 'Phiếu Bé Ngoan Xuất Sắc Đặc Biệt Dành Cho Thiên Tài Toán Nhí',
  reason: 'Hoàn thành xuất sắc Ma Trận 3×3 & Quy Luật với 5/5 câu đúng ngay lần đầu',
  praise_note: 'Bé Bông \u0007\u0008 rất chăm ngoan & thông minh <3! Bố mẹ và cô giáo rất tự hào về con mỗi ngày học toán thật vui nhé!',
  issuer_name: 'Cô Lan Hương & Vườn Toán Bé Ngoan',
  theme: 'crown',
  flowers: 3,
  awarded_at: '2026-12-10T10:00:00Z'
}, 'Bé Bông & Bạn Thỏ');
print('CERT_SVG_START');
print(certSvg);
print('CERT_SVG_END');
"""
        proc = subprocess.run([str(jsc), "-e", combined], capture_output=True, text=True, check=True)
        out = proc.stdout
        svg_str = out.split("CERT_SVG_START\n")[1].split("\nCERT_SVG_END")[0]
        # Verify XML well-formedness (catches any unescaped chars or illegal XML 1.0 control chars!)
        parsed_svg = ET.fromstring(svg_str)
        self.assertTrue(parsed_svg.tag.endswith("svg"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
