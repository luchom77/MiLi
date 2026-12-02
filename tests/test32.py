import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        names = iter(['Clients', 'Mapubli', 'Samples'])
        def dlg(d):
            asyncio.ensure_future(d.accept(next(names, '')) if d.type=='prompt' else d.accept())
        pg.on('dialog', dlg)
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.click('#btnNewFolder'); await pg.wait_for_timeout(200)            # Clients (top)
        await pg.click('.frow[data-folder=all]', button='right'); await pg.wait_for_timeout(100)
        await pg.keyboard.press('Escape')
        fid = await pg.evaluate("folders.find(f=>f.name==='Clients').id")
        await pg.click(f'.frow[data-folder={fid}]', button='right'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='ctx1.png')
        await pg.click('#ctxMenu button:has-text("New folder inside")'); await pg.wait_for_timeout(200)   # Mapubli inside Clients
        sub = await pg.evaluate("folders.find(f=>f.name==='Mapubli').id")
        bid = await pg.evaluate("library[0].id")
        await pg.evaluate(f"moveToFolder('{bid}','{sub}')"); await pg.wait_for_timeout(200)
        # copy Clients, paste at top level
        await pg.click(f'.frow[data-folder={fid}]', button='right'); await pg.click('#ctxMenu button:has-text("Copy")')
        await pg.click('.frow[data-folder=all]', button='right'); await pg.click('#ctxMenu button:has-text("Paste")'); await pg.wait_for_timeout(300)
        # paste again into its own subfolder
        await pg.click(f'.frow[data-folder={sub}]', button='right'); await pg.click('#ctxMenu button:has-text("Paste")'); await pg.wait_for_timeout(300)
        print(json.dumps(await pg.evaluate("folders.map(f=>[f.name, folderPath(f.id)])")))
        print('boxes', await pg.evaluate("library.length"), await pg.evaluate("library.filter(b=>b.folder).map(b=>folderPath(b.folder))"))
        # cut Mapubli to top
        await pg.click(f'.frow[data-folder={sub}]', button='right'); await pg.click('#ctxMenu button:has-text("Move to top level")'); await pg.wait_for_timeout(200)
        print('after move', await pg.evaluate(f"folderPath('{sub}')"))
        await pg.click(f'.frow[data-folder={fid}]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='ctx2.png')
        # ctrl+c / ctrl+v on selected folder
        await pg.click('#list'); await pg.keyboard.press('Control+c'); await pg.keyboard.press('Control+v'); await pg.wait_for_timeout(300)
        print('n folders', await pg.evaluate("folders.length"))
        await pg.reload(); await pg.wait_for_function('window.appReady')
        print('after reload', await pg.evaluate("folders.length"), await pg.evaluate("library.length"))
        # delete Clients with children
        await pg.click(f'.frow[data-folder={fid}]', button='right'); await pg.click('#ctxMenu button:has-text("Delete")'); await pg.wait_for_timeout(300)
        print(json.dumps(await pg.evaluate("folders.map(f=>folderPath(f.id))")))
        print(errs); await b.close()
asyncio.run(main())
