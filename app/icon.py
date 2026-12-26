from playwright.sync_api import sync_playwright
art='''<path fill="none" stroke="#3fe0a0" stroke-width="7" stroke-linecap="round" opacity=".55" d="M26 44q16-20 30-7t28-10"/><path fill="none" stroke="#a5f5d0" stroke-width="2.500" stroke-linecap="round" d="M26 41q16-20 30-7t28-10"/><path fill="#5d78d6" d="M18 82L46 48l14 17 9-9 25 26z"/><path fill="#fff" d="M46 48l-9 11 6-2 4 4 4-4 4.500 2.500z"/><path fill="#fff" d="M0 78q54-10 108 0v30H0z"/><path fill="none" stroke="#c01f3c" stroke-width="3.500" stroke-linecap="round" stroke-dasharray=".1 6" d="M45 91q22-5 11-12"/>'''
with sync_playwright() as p:
    b=p.chromium.launch()
    def shot(o,px,svg):
        g=b.new_page(viewport={'width':px,'height':px});g.set_content(f'<style>body{{margin:0}}svg{{display:block}}</style><svg width="{px}" height="{px}" viewBox="0 0 108 108">{svg}</svg>');g.screenshot(path=o,omit_background=True)
    for d,px in(('xxxhdpi',432),('xxhdpi',324)):shot(f'res/mipmap-{d}/ic_front.png',px,art)
    shot('icon-preview.png',432,'<defs><clipPath id="c"><circle cx="54" cy="54" r="36"/></clipPath></defs><g clip-path="url(#c)"><path fill="#0e1a40" d="M0 0h108v108H0z"/>'+art+'</g>')
