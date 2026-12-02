import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        h = lambda: pg.evaluate("[document.getElementById('view3d').getBoundingClientRect().height, document.querySelector('.view2d').getBoundingClientRect().height, viewer && document.querySelector('#view3d canvas').height]")
        print('start', await h())
        bb = await pg.locator('#split').bounding_box(); x, y = bb['x']+bb['width']/2, bb['y']+3
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, y+200, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
        print('down 200', await h()); await pg.screenshot(path='split1.png')
        bb = await pg.locator('#split').bounding_box(); y = bb['y']+3
        await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x, 50, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
        print('up max', await h())
        await pg.reload(); await pg.wait_for_function('window.appReady'); await pg.wait_for_timeout(300)
        print('after reload', await h())
        await pg.dblclick('#split'); await pg.wait_for_timeout(300); print('reset', await h())
        print(errs); await b.close()
asyncio.run(main())
