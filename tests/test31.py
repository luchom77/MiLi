import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(APP + ''); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.wait_for_timeout(300); await pg.screenshot(path='home.png')
        await pg.click('.cat[data-cat=pedestals]'); await pg.wait_for_timeout(400)
        print('toast', await pg.inner_text('#toast'), 'home visible', await pg.is_visible('#home'))
        await pg.click('.cat[data-cat=cardboard]'); await pg.wait_for_timeout(600)
        print('home visible', await pg.is_visible('#home'), await pg.evaluate('location.hash'))
        await pg.screenshot(path='home_app.png')
        await pg.click('#btnHome'); await pg.wait_for_timeout(300)
        print('back home', await pg.is_visible('#home'))
        await pg.set_viewport_size({'width':1100,'height':800}); await pg.wait_for_timeout(200); await pg.screenshot(path='home_small.png')
        print(errs); await b.close()
asyncio.run(main())
