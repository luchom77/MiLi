import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.click('.card >> text=Shipping carton'); await pg.wait_for_timeout(300)
        print('default steps:', await pg.evaluate("JSON.stringify(viewer.defaultSteps())"))
        await pg.check('#orderOn'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='ord_default.png', clip={'x':550,'y':560,'width':950,'height':340})
        await pg.click('#btnOrder'); await pg.wait_for_timeout(200)
        async def clk(key, shift=False):
            el = pg.locator(f'.fhinge[data-hinge="{key}"]'); await el.dispatch_event('click', {'shiftKey': shift}); await pg.wait_for_timeout(80)
        # top flaps first (odd but tests the feature), then walls together, then bottom flaps
        await clk('p:t1'); await clk('p:t3', True); await clk('p:t0'); await clk('p:t2', True)
        await clk('p:p1'); await clk('p:p2', True); await clk('p:p3', True); await clk('p:glue', True)
        await pg.screenshot(path='ord_mode.png', clip={'x':550,'y':560,'width':950,'height':340})
        await pg.click('#orderDone'); await pg.wait_for_timeout(300)
        print('saved steps:', await pg.evaluate("JSON.stringify(cur.foldSteps)"))
        for t in [0.15, 0.4, 0.65, 1]:
            await pg.evaluate("stopAnim()"); await pg.evaluate(f"setFoldUI({t})"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f'ord_{int(t*100)}.png', clip={'x':550,'y':55,'width':950,'height':500})
        # double-click a fold → change its step
        h = pg.locator('.fhinge[data-hinge="p:b0"] line'); box = await h.bounding_box()
        await pg.mouse.dblclick(box['x']+box['width']*0.2, box['y']+box['height']/2); await pg.wait_for_timeout(200)
        print('popup step value:', await pg.input_value('#stepVal'))
        await pg.fill('#stepVal','1'); await pg.press('#stepVal','Enter'); await pg.wait_for_timeout(300)
        print('b0 step now:', await pg.evaluate("cur.foldSteps['p:b0']"))
        await pg.click('#btnSave'); await pg.wait_for_timeout(400)
        await pg.reload(); await pg.wait_for_function('window.appReady', timeout=20000)
        print('after reload:', await pg.evaluate("JSON.stringify(cur.foldSteps)"))
        async with pg.expect_download() as d: await pg.click('#btnFbx')
        await (await d.value).save_as('fbx_order.fbx')
        await pg.click('#btnOrderReset'); await pg.wait_for_timeout(200)
        print('after reset:', await pg.evaluate("cur.foldSteps"))
        # imported box
        async with pg.expect_file_chooser() as fc: await pg.click('#btnImportDie')
        await (await fc.value).set_files('exp_0.pdf'); await pg.wait_for_selector('#modal.open', timeout=15000)
        await pg.click('#impSave'); await pg.wait_for_timeout(800)
        await pg.click('#btnOrder'); await pg.wait_for_timeout(150)
        keys = await pg.evaluate("foldLines().map(h=>h.key)")
        for k in keys[:3]: await clk(k)
        await pg.click('#orderDone'); await pg.wait_for_timeout(300)
        print('import steps:', await pg.evaluate("JSON.stringify(cur.fold3d.steps)"))
        print(errs); await b.close()
asyncio.run(main())
