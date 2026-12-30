"""Make one HTML file of the page that works without flo2: one-file.py [where]. It holds no design, and fetches nothing."""
import pathlib, re, subprocess, sys
here = pathlib.Path(__file__).resolve().parent
page = here / "page"
FILES = ["elements", "designs", "hubs", "drawing", "exports", "tiers", "standing", "word", "alone"]  # each after those it imports


def module(name):
    """A module as a function that gives back what it exports, since a file opened from a disk may not import another."""
    text, out = (page / f"{name}.js").read_text(), []

    def imports(m):
        assert m[2] in FILES[:FILES.index(name)], f"{name}.js imports {m[2]}.js, which is not before it in FILES"
        return f"const {{ {re.sub(r' as ', ': ', m[1].strip())} }} = of_{m[2]};"

    def exports(m):
        out.append(m[2])
        return f"{m[1]} {m[2]}"

    text = re.sub(r'^import \{([^}]*)\} from "\./([\w-]+)\.js";', imports, text, flags=re.M)
    text = re.sub(r"^export ((?:async )?function|const) ([\w$]+)", exports, text, flags=re.M)
    text = re.sub(r"^export \{([^}]*)\};\n", lambda m: out.extend(n.strip() for n in m[1].split(",")) or "", text, flags=re.M)
    assert not re.search(r"^(import|export)\b", text, re.M), f"{name}.js imports or exports in a way this does not know"
    return f"const of_{name} = (() => {{\n{text}\nreturn {{ {', '.join(out)} }};\n}})();\n"


def git(*words):
    run = subprocess.run(["git", "-C", str(here), *words], capture_output=True, text=True)
    return run.stdout.strip() if run.returncode == 0 else ""


version = git("log", "-1", "--format=%cs %h") or "of unknown version"
if git("status", "--porcelain", "--", "page", "one-file.py"):
    version += " and later changes"
library = page / "vendor/litegraph.core-0.7.14.js"
scripts = [library.read_text(), "\n".join(map(module, FILES))]
assert not any(re.search(r"</script|<!--", s, re.I) for s in scripts), "a script would end early inside the file"
html = (page / "index.html").read_text()


def put(old, new):
    global html
    assert html.count(old) == 1, old
    html = html.replace(old, new)


put('  <meta charset="utf-8">\n', f"""  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
  <meta name="flo2-gui" content="{version}">
""")
put("<title>Draw a design · flo2</title>", "<title>Look at a hub · flo2</title>")
put('  <link rel="icon" href="icon.svg">\n', "")
put('  <link rel="stylesheet" href="page.css">\n', f"  <style>\n{(page / 'page.css').read_text()}  </style>\n")
put('  <script src="vendor/litegraph.core-0.7.14.js"></script>\n', f"  <!-- The library that draws, litegraph.js 0.7.14:\n{(page / 'vendor/litegraph.LICENSE.txt').read_text()}-->\n  <script>\n{scripts[0]}\n  </script>\n")
put('  <script type="module" src="start.js"></script>\n', f'  <script>\n"use strict";\n{scripts[1]}  </script>\n')
to = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else here / "flo2-gui.html")
to.write_text(html)
print(f"{to}: flo2-gui {version}, {len(html.encode()):,} bytes")
