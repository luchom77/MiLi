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
        await pg.click('.card >> text=Wooden keepsake'); await pg.wait_for_timeout(400)
        await pg.select_option('#p_mat', 'okoume'); await pg.wait_for_timeout(300)
        await pg.click('#btnSave'); await pg.wait_for_timeout(800)
        await pg.click('.card >> text=Shipping carton'); await pg.wait_for_timeout(400)
        await pg.screenshot(path='w_back_carton.png')
        await pg.reload(); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.click('.card >> text=Wooden keepsake'); await pg.wait_for_timeout(400)
        print('mat after reload', await pg.input_value('#p_mat'))
        await pg.screenshot(path='w_reload.png')
        print(errs); await b.close()
asyncio.run(main())
