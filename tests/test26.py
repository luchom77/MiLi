import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        async with pg.expect_file_chooser() as fc: await pg.click('#btnImportDie')
        await (await fc.value).set_files('testfiles/mixed.pdf'); await pg.wait_for_selector('#modal.open', timeout=15000)
        await pg.fill('#impT','10'); await pg.click('#impSave'); await pg.wait_for_timeout(900)
        for t,nm in [(0,'mx_flat'),(0.55,'mx_half'),(1,'mx_built')]:
            await pg.evaluate(f"setFoldUI({t})"); await pg.click('#btnReset'); await pg.wait_for_timeout(150)
            await pg.mouse.move(1020,330)
            for _ in range(4 if t==0 else 3): await pg.mouse.wheel(0,-120); await pg.wait_for_timeout(30)
            await pg.wait_for_timeout(250)
            await pg.screenshot(path=nm+'.png', clip={'x':550,'y':55,'width':950,'height':500})
        await pg.screenshot(path='mx_die.png', clip={'x':550,'y':560,'width':950,'height':340})
        await b.close()
asyncio.run(main())
