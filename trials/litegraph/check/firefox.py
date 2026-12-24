"""The main moves once more in Firefox, through geckodriver. No packages."""
import base64, json, os, subprocess, sys, time, urllib.request
here = os.path.dirname(os.path.abspath(__file__))
server = subprocess.Popen([sys.executable, os.path.join(here, "..", "serve.py"), "18865"], stdout=subprocess.DEVNULL)
driver = subprocess.Popen(["geckodriver", "--port", "18866"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base, failed = "http://127.0.0.1:18866", 0
def call(method, path, body=None):
    r = urllib.request.Request(base + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=40))["value"]
def check(name, ok):
    global failed; failed += not ok; print("PASS " if ok else "FAIL ", "Firefox:", name)
sid = None
try:
    for _ in range(40):
        try: call("GET", "/status"); break
        except OSError: time.sleep(0.25)
    sid = "/session/" + call("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "firefox", "moz:firefoxOptions": {"args": ["-headless", "--width=1280", "--height=860"]}}}})["sessionId"]
    run = lambda js: call("POST", sid + "/execute/sync", {"script": "return (" + js + ")", "args": []})
    def act(*steps): call("POST", sid + "/actions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"}, "actions": list(steps)}]}); time.sleep(0.2)
    to = lambda p, ms=0: {"type": "pointerMove", "x": round(p[0]), "y": round(p[1]), "duration": ms}
    down, up, wait = {"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}, {"type": "pause", "duration": 400}
    where = lambda *a: run("trial.drawing.where(" + ",".join(map(json.dumps, a)) + ")")
    call("POST", sid + "/url", {"url": "http://localhost:18865/"}); time.sleep(0.8)
    x = run("trial.design.top.boxes.find(b=>b.id==='tank').x"); t = where("tank")
    act(wait, to(t), down, to([t[0] + 60, t[1]], 200), up)
    check("a box is dragged", run("trial.design.top.boxes.find(b=>b.id==='tank').x") > x + 30)
    n = run("trial.design.top.wires.length")
    act(wait, to(where("pump", "p3")), down, to(where("heater", "h3"), 200), up)
    check("a wire is made", run("trial.design.top.wires.length") == n + 1)
    act(wait, to(where("tank", "t1")), down, to(where("control", "c3"), 200), up)
    check("a wrong wire is refused with a reason", "refused: water" in run("document.getElementById('message').textContent"))
    z = run("trial.drawing.zoom"); c = where("control")
    call("POST", sid + "/actions", {"actions": [{"type": "wheel", "id": "w", "actions": [{"type": "scroll", "x": round(c[0]), "y": round(c[1]), "deltaX": 0, "deltaY": -200, "duration": 50}]}]}); time.sleep(0.2)
    check("the wheel zooms", run("trial.drawing.zoom") > z)
    run("document.getElementById('fit').click()"); h = where("heater")
    act(wait, to(h), down, up, down, up)
    check("a double-click looks inside", run("trial.path.join()") == "heater")
    run("document.querySelector('#trail button').click()"); time.sleep(0.4); gap = {"type": "pause", "duration": 90}
    act(wait, to(where("tank")), down, gap, up, gap, down, gap, up)
    check("so does one at the speed of a hand", run("trial.path.join()") == "tank")
    run("document.querySelector('#trail button').click()"); run("document.querySelector('#palette button').click()"); time.sleep(0.2)
    for field in ("#panel label input", "#panel label textarea"):
        e = list(call("POST", sid + "/element", {"using": "css selector", "value": field}).values())[0]
        run("document.querySelector('" + field + "').value=''"); call("POST", sid + "/element/" + e + "/click", {})
        for c in "pump": call("POST", sid + "/actions", {"actions": [{"type": "key", "id": "k", "actions": [{"type": "keyDown", "value": c}, {"type": "keyUp", "value": c}]}]})
        check("a new box's field takes a whole word from one click", run("document.querySelector('" + field + "').value") == "pump")
finally:
    if sid: call("DELETE", sid)
    driver.terminate(); server.terminate()
sys.exit(1 if failed else 0)
