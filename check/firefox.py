"""The main moves once more in Firefox, through geckodriver. No packages."""
import json, os, subprocess, sys, time, urllib.request
here = os.path.dirname(os.path.abspath(__file__))
server = subprocess.Popen([sys.executable, os.path.join(here, "..", "serve.py"), "18865"], stdout=subprocess.DEVNULL)
driver = subprocess.Popen(["geckodriver", "--port", "18866"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base, failed, sid = "http://127.0.0.1:18866", 0, None


def call(method, path, body=None):
    r = urllib.request.Request(base + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=40))["value"]


def check(name, ok, detail=""):
    global failed
    failed += not ok
    print("PASS " if ok else "FAIL ", "Firefox:", name, "" if ok else f"[{detail}]")


try:
    for _ in range(40):
        try: call("GET", "/status"); break
        except OSError: time.sleep(0.25)
    sid = "/session/" + call("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "firefox", "moz:firefoxOptions": {"args": ["-headless", "--width=1280", "--height=860"]}}}})["sessionId"]
    run = lambda js: call("POST", sid + "/execute/sync", {"script": "return (" + js + ")", "args": []})
    to = lambda p, ms=0: {"type": "pointerMove", "x": round(p[0]), "y": round(p[1]), "duration": ms}
    down, up, wait, gap = {"type": "pointerDown", "button": 0}, {"type": "pointerUp", "button": 0}, {"type": "pause", "duration": 400}, {"type": "pause", "duration": 90}
    def act(*steps): call("POST", sid + "/actions", {"actions": [{"type": "pointer", "id": "m", "parameters": {"pointerType": "mouse"}, "actions": [wait, *steps]}]}); time.sleep(0.25)
    def type_(text):
        for c in text: call("POST", sid + "/actions", {"actions": [{"type": "key", "id": "k", "actions": [{"type": "keyDown", "value": c}, {"type": "keyUp", "value": c}]}]})
    middle = lambda q: run("(()=>{const r=document.querySelector('" + q + "').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
    where = lambda *a: run("page.drawing.where(" + ",".join(map(json.dumps, a)) + ")")
    inside = "page.design.top.boxes[0].inside"
    boxes = lambda: run(inside + ".boxes")
    def go():
        call("POST", sid + "/url", {"url": "http://localhost:18865/?check"})
        for _ in range(40):
            if run("!!window.page"): break
            time.sleep(0.05)
        time.sleep(0.2)

    go()
    c = middle("#canvas")
    type_("Yard")
    system = run("page.design.top.boxes[0]")
    check("a new drawing is the whole system, and takes its name", system["name"] == "Yard", system)
    act(to(where(system["id"])), down, gap, up, gap, down, gap, up)
    act(to([c[0] - 260, c[1]]), down, gap, up, gap, down, gap, up)
    type_("Pump"); act(to(middle("#panel textarea")), down, up); type_("Moves water.")
    b = boxes()
    check("a double-click adds a part, and its fields take whole words", len(b) == 1 and b[0]["name"] == "Pump" and b[0]["text"] == "Moves water.", b)
    act(to([c[0] + 100, c[1]]), down, gap, up, gap, down, gap, up); type_("Valve")
    pump, valve = [x["id"] for x in boxes()]
    act(to(where(pump, "out")), down, to(where(valve), 200), up); type_("flow")
    w = run(inside + ".wires")
    check("a wire is drawn and named", len(w) == 1 and w[0]["from"] == pump and w[0]["to"] == valve and w[0]["name"] == "flow", w)
    x, t = boxes()[0]["x"], where(pump)
    act(to(t), down, to([t[0], t[1] + 80], 200), up)
    check("a box is dragged", boxes()[0]["y"] > b[0]["y"] + 30, boxes()[0])
    z = run("page.drawing.zoom")
    call("POST", sid + "/actions", {"actions": [{"type": "wheel", "id": "w", "actions": [{"type": "scroll", "x": round(c[0]), "y": round(c[1]), "deltaX": 0, "deltaY": -200, "duration": 50}]}]}); time.sleep(0.2)
    check("the wheel zooms", run("page.drawing.zoom") > z)
    run("document.getElementById('fit').click()")
    act(to(where(pump)), down, gap, up, gap, down, gap, up)
    check("a double-click looks inside", run("page.path.at(-1)") == pump, run("page.path.join()"))
    before = run("JSON.stringify(page.design)")
    go()
    check("opened again, the drawing is the same", run("JSON.stringify(page.design)") == before)
    act(to(where(system["id"])), down, gap, up, gap, down, gap, up)
    act(to(where(valve)), down, gap, up)
    call("POST", sid + "/actions", {"actions": [{"type": "key", "id": "k", "actions": [{"type": "keyDown", "value": "\ue017"}, {"type": "keyUp", "value": "\ue017"}]}]})
    check("Delete takes a box and its wire", len(boxes()) == 1 and not run(inside + ".wires.length"))
finally:
    if sid: call("DELETE", sid)
    driver.terminate(); server.terminate()
sys.exit(1 if failed else 0)
