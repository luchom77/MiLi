import pathlib
APP = (pathlib.Path(__file__).resolve().parent.parent / 'index.html').as_uri()
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP + '#cardboard'); await pg.wait_for_function('window.appReady', timeout=20000)
        await pg.click('#btnNew'); await pg.wait_for_timeout(300)
        for st in ['wclosed','wopen','wlid','wdiv']:
            await pg.select_option('#style', st); await pg.wait_for_timeout(400)
            await pg.click('#btnBuilt'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'w_{st}.png')
            await pg.evaluate("viewer.setFold(0.5)"); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f'w_{st}_mid.png', clip={'x':550,'y':0,'width':950,'height':560})
        await pg.click('#btnOpen'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='w_div_open.png', clip={'x':550,'y':0,'width':950,'height':560})
        # material + lid
        await pg.select_option('#style', 'wlid'); await pg.wait_for_timeout(300)
        for mat in ['mdf','birch','walnut','mdfblack','pine']:
            await pg.select_option('#p_mat', mat); await pg.wait_for_timeout(400)
            await pg.click('#btnBuilt'); await pg.wait_for_timeout(300)
            t = await pg.input_value('#p_T'); k = await pg.input_value('#p_kerf')
            print(mat, 'T', t, 'kerf', k)
            await pg.screenshot(path=f'w_mat_{mat}.png', clip={'x':550,'y':0,'width':950,'height':560})
        await pg.click('#btnOpen'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='w_lid_open.png', clip={'x':550,'y':0,'width':950,'height':560})
        await pg.select_option('#p_tool', 'cnc'); await pg.wait_for_timeout(400)
        print('cnc kerf', await pg.input_value('#p_kerf'), 'bit visible', await pg.is_visible('#p_bit'))
        await pg.screenshot(path='w_cnc.png')
        for bt, nm in [('#btnPdf','w.pdf'),('#btnDxf','w.dxf'),('#btnSvg','w.svg'),('#btnFbx','w.fbx')]:
            async with pg.expect_download() as d:
                await pg.click(bt)
            dl = await d.value; await dl.save_as(nm)
        print(await pg.inner_text('#stats'))
        print(errs); await b.close()
asyncio.run(main())
