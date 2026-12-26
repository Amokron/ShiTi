"""Exercise the compiled empty page in isolated Chromium contexts, without network access."""
from pathlib import Path
from playwright.sync_api import sync_playwright

html = Path(__file__).resolve().parents[1] / "web/index.html"
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for mode in ("table", "manual", "edge", "sync"):
        page = browser.new_page(offline=True, reduced_motion="reduce")
        page.set_default_timeout(4000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(html.as_uri())
        def click(action):
            page.locator(f'[data-a="{action}"]:visible').first.click()
        get = page.evaluate
        assert get("!seed.length && !Object.keys(rationale).length && !bank && !round && !verify(db).banks.length")
        row = {"q":"QA", "g":"Test", "o":["A1","B1"], "a":"A", "h":"", "n":1, "id":"u1"}
        if mode == "table":
            for w,h in [(1340,780),(390,844),(320,570)]:
                page.set_viewport_size({"width":w,"height":h})
                assert get("document.documentElement.scrollWidth<=innerWidth")
            click("import")
            page.fill("#newName","QA")
            page.fill("#paste","分组,题干,A,B,答案\nTest,QA,A1,B1,A\nTest,QA2,,,OK")
            click("parse")
            click("commit")
            click("batch")
            click("pickA")
            click("submit")
            assert get("item().ok===true")
            click("next")
            click("reveal")
            click("got")
            page.reload()
            assert get("verify(db).banks[0].records.u1.right===1")
        elif mode == "manual":
            click("newq")
            page.fill("#firstSubject","QA")
            page.fill("#stemInput","QA")
            page.fill("#optsInput","A1\nB1")
            page.fill("#answerInput","A")
            click("addOne")
            assert get("verify(db).banks.length===1 && bank.qs.length===1")
        elif mode == "edge":
            click("newq")
            send = "(row)=>shitiImport({cmd:'import',rows:[row],subject:'QA'})"
            assert not get(send,row)["ok"] and get("modal.open")
            click("close")
            assert get(send,row)["added"]==1
            assert get(send,row)["skipped"]==1
            assert get("bank.qs.length===1 && !!round")
        else:
            get("""(row)=>syncReceive({type:'data',body:JSON.stringify(
              {v:1,current:0,large:false,banks:[fresh('QA',[row])]})})""",row)
            assert get("verify(db).banks.length===1 && !!round && !linkError")
        page.close()
        assert not errors,errors
        print("PASS",mode)
    browser.close()
