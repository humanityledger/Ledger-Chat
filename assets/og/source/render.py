import asyncio
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--force-color-profile=srgb','--allow-file-access-from-files'])
        pg = await br.new_page(viewport={'width':1200,'height':630}, device_scale_factor=2)
        await pg.goto('file://' + __import__('os').path.abspath(__import__('os').path.dirname(__file__)) + '/card.html'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(300)
        print(await pg.evaluate("[...document.fonts].map(f=>f.family+':'+f.status)"))
        await pg.screenshot(path='card@2x.png'); await br.close()
    im=Image.open('card@2x.png').convert('RGB')
    im.resize((1200,630),Image.LANCZOS).save('card.png', optimize=True)
    im.save('card@2x.jpg', quality=92)
asyncio.run(main())
