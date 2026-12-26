"""Build the self-contained offline page. CLI builds never read local study data."""
from pathlib import Path
import json

HERE = Path(__file__).resolve().parent

def build(banks=()):
    def read(name):
        return (HERE / name).read_text(encoding="utf-8-sig")
    css = "\n".join(map(read, ("style.css", "ui.css", "polish.css")))
    js = "\n".join(map(read, ("../../Edge扩展/shared.js", "app.js", "ui.js",
                              "sync.js", "enhancements.js", "edge.js")))
    data = json.dumps(list(banks), ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    page = (read("page.html").replace("/*STYLE*/", css)
            .replace("/*APP*/", js + "\nbind(true);beginSync();")
            .replace("拾题 · 离线练习室", "拾题 · 学习中心")
            .replace("initial-scale=1", "initial-scale=1,viewport-fit=cover")
            .replace("__EXPLAIN__", "{}").replace("__BANK__", data))
    target = HERE / "index.html"
    target.write_bytes(page.encode("utf-8"))
    print("Built", target.name, "subjects:", len(banks))
    return target

if __name__ == "__main__":
    build()
