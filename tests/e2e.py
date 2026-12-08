# اختبارات شاملة عبر متصفح Chrome حقيقي (Playwright)
import asyncio, json, sys, os
from playwright.async_api import async_playwright
FX = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fx'
URL = 'http://localhost:8765/?nosw'
SHOTS = '/tmp/shots'; os.makedirs(SHOTS, exist_ok=True)
results = []
def check(name, ok, info=''):
    results.append((name, bool(ok), info)); print(('PASS' if ok else 'FAIL'), name, info, flush=True)

DOCS_JS = """async () => {
  const db = await new Promise((r,j)=>{const q=indexedDB.open('arshifi-smart');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
  const all = s => new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});
  const docs = await all('docs'); const folders = await all('folders');
  const fn = id => (folders.find(f=>f.id===id)||{}).system || (folders.find(f=>f.id===id)||{}).name;
  return docs.map(d=>({id:d.id,title:d.title,folder:fn(d.folderId),conf:d.confidence,fields:d.fields,src:d.sourceName,dpi:d.dpi,pages:d.pageCount,size:d.size,deleted:d.deletedAt,enc:d.enc,textLen:(d.text||'').length,sharp:d.sharpness,why:d.reviewReason,text:(d.text||'').slice(0,900)}));
}"""

async def wait_text(pg, text, timeout=300000):
    await pg.wait_for_function(f"document.body.innerText.includes({json.dumps(text)})", timeout=timeout)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-ui-for-media-stream'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
        pg = await ctx.new_page()
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
        net_external=[]
        pg.on('request', lambda r: (not r.url.startswith('http://localhost:8765') and not r.url.startswith('blob:') and not r.url.startswith('data:')) and net_external.append(r.url))
        await pg.goto(URL); await pg.wait_for_timeout(1500)

        # 1) الاستيراد الذكي لمجموعة صور مختلطة
        await pg.goto(URL + '#/import'); await pg.wait_for_timeout(500)
        files = [f'{FX}/{f}' for f in ['electricity_ar.jpg','telecom_en.jpg','car_ar.jpg','bank_en.jpg','photo_family.jpg','photo_landscape.jpg','electricity_ar_again.jpg','electricity_ar_blurry.jpg']]
        t0=asyncio.get_event_loop().time()
        await pg.set_input_files('input[type=file]', files)
        await wait_text(pg, 'اكتمل الاستيراد')
        dt=asyncio.get_event_loop().time()-t0
        await pg.screenshot(path=f'{SHOTS}/import_done.png', full_page=True)
        docs = await pg.evaluate(DOCS_JS)
        by = {d['src']: d for d in docs}
        print(json.dumps(docs, ensure_ascii=False, indent=0)[:3000])
        check('import: electricity -> electricity', by.get('electricity_ar.jpg',{}).get('folder')=='electricity')
        check('import: telecom -> telecom', by.get('telecom_en.jpg',{}).get('folder')=='telecom')
        check('import: car -> cars', by.get('car_ar.jpg',{}).get('folder')=='cars')
        check('import: bank statement -> banks', by.get('bank_en.jpg',{}).get('folder')=='banks')
        check('import: family photo ignored', 'photo_family.jpg' not in by)
        check('import: landscape ignored', 'photo_landscape.jpg' not in by)
        check('import: duplicate blocked', 'electricity_ar_again.jpg' not in by)
        body = await pg.inner_text('body')
        check('import: time', True, f'{dt:.1f}s for {len(files)} images')
        check('import: blurry handled', 'electricity_ar_blurry.jpg' not in by or by['electricity_ar_blurry.jpg']['folder'] in ('review','electricity'), str(by.get('electricity_ar_blurry.jpg',{}).get('folder')))
        e = by.get('electricity_ar.jpg',{}).get('fields',{})
        check('extract: electricity amount 23.45 OMR', e.get('amount')==23.45 and e.get('currency')=='OMR', json.dumps(e, ensure_ascii=False))
        check('extract: electricity due date', e.get('dueDate')=='2026-10-25')
        t = by.get('telecom_en.jpg',{}).get('fields',{})
        check('extract: telecom invoice/amount', t.get('invoiceNo')=='INV-2026-00981' and t.get('amount')==17.85, json.dumps(t))
        c = by.get('car_ar.jpg',{}).get('fields',{})
        check('extract: car expiry', c.get('expiryDate')=='2027-03-14', json.dumps(c, ensure_ascii=False))
        check('pdf: dpi recorded', all((d.get('dpi') or 0)>=200 for d in docs), str([d.get('dpi') for d in docs]))
        check('privacy: no external requests', not net_external, str(net_external[:5]))
        check('no page errors', not errs, str(errs[:5]))
        json.dump(docs, open('/tmp/docs_after_import.json','w'), ensure_ascii=False)
        await b.close()
    print('SUMMARY', sum(r[1] for r in results), '/', len(results))
asyncio.run(main())
