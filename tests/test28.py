import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.click('.card >> text=Shipping carton'); await pg.wait_for_timeout(300)
        await pg.click('#btnOrderReset'); await pg.wait_for_timeout(200)
        await pg.check('#orderOn'); await pg.wait_for_timeout(200)
        before = await pg.evaluate("JSON.stringify(stepsNow())")
        c = pg.locator('.ostep.edit[data-stepkey="p:t1"]'); box = await c.bounding_box()
        await pg.mouse.click(box['x']+box['width']/2, box['y']+box['height']/2); await pg.wait_for_timeout(200)
        print('input visible:', await pg.is_visible('#stepEdit'), 'value', await pg.input_value('#stepEdit'))
        await pg.screenshot(path='stepinline.png', clip={'x':550,'y':560,'width':950,'height':340})
        await pg.fill('#stepEdit','7'); await pg.press('#stepEdit','Enter'); await pg.wait_for_timeout(300)
        after = await pg.evaluate("JSON.stringify(stepsNow())")
        print('before', before); print('after ', after)
        print('angle popup still opens on double-click:', end=' ')
        h = pg.locator('.fhinge[data-hinge="p:p1"] line'); bb = await h.bounding_box()
        await pg.mouse.dblclick(bb['x']+bb['width']/2, bb['y']+bb['height']*0.2); await pg.wait_for_timeout(200)
        print(await pg.is_visible('#angEdit'))
        print(errs); await b.close()
asyncio.run(main())
