# مجموعة الاختبارات الإلزامية الكاملة — Chrome حقيقي عبر Playwright
# الاستخدام: python3 tests/e2e_full.py <fixtures_dir> <fake_camera.y4m>
import asyncio, json, sys, os, subprocess, re
from playwright.async_api import async_playwright

FX = sys.argv[1]; CAM = sys.argv[2]
BASE = 'http://localhost:8765/'
URL = BASE + '?nosw'
SHOTS = '/tmp/shots'; os.makedirs(SHOTS, exist_ok=True)
results = []
external = []

def check(name, ok, info=''):
    results.append((name, bool(ok), info)); print(('PASS ' if ok else 'FAIL ') + name + ('  — ' + info if info else ''), flush=True)

DOCS_JS = """async () => {
  const db = await new Promise((r,j)=>{const q=indexedDB.open('arshifi-smart');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)});
  const all = s => new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});
  const docs = await all('docs'); const folders = await all('folders');
  const f = id => folders.find(x=>x.id===id)||{};
  return docs.map(d=>({id:d.id,title:d.title,folder:f(d.folderId).system||f(d.folderId).name,fields:d.fields,src:d.sourceName,dpi:d.dpi,pages:d.pageCount,deleted:d.deletedAt,enc:d.enc,why:d.reviewReason,text:d.text}));
}"""
PDF_JS = """async (id) => {
  const db = await new Promise(r=>{const q=indexedDB.open('arshifi-smart');q.onsuccess=()=>r(q.result)});
  const get = (s,k) => new Promise(r=>{const q=db.transaction(s).objectStore(s).get(k);q.onsuccess=()=>r(q.result)});
  const d = await get('docs', id); const b = await get('blobs', d.pdfBlob);
  const buf = new Uint8Array(b.data instanceof Blob ? await b.data.arrayBuffer() : b.data); let s=''; for (let i=0;i<buf.length;i+=32768) s+=String.fromCharCode(...buf.subarray(i,i+32768)); return {b64: btoa(s), enc: b.enc};
}"""

def watch(pg, errs):
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text + ' @ ' + str(m.location.get('url','')) + ' route=' + pg.url))
    pg.on('request', lambda r: (not r.url.startswith('http://localhost:8765') and not r.url.startswith(('blob:', 'data:'))) and external.append(r.url))

async def wait_text(pg, text, timeout=180000):
    await pg.wait_for_function(f"document.body.innerText.includes({json.dumps(text)})", timeout=timeout)

async def docs(pg): return await pg.evaluate(DOCS_JS)

async def save_pdf(pg, doc_id, path):
    import base64
    r = await pg.evaluate(PDF_JS, doc_id)
    open(path, 'wb').write(base64.b64decode(r['b64']))
    return r

async def main():
    async with async_playwright() as p:
        chrome = '/usr/bin/google-chrome'
        # ================= 1) التصوير المباشر عبر الكاميرا (كاميرا وهمية تبث صورة فاتورة هاتف) =================
        bc = await p.chromium.launch(executable_path=chrome, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CAM}'])
        ctx = await bc.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, permissions=['camera'])
        pg = await ctx.new_page(); errs = []; watch(pg, errs)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.goto(URL + '#/camera'); await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f'{SHOTS}/camera_live.png')
        body = await pg.inner_text('body')
        check('camera: live edge detection', 'تم اكتشاف المستند' in body, body[:80].replace('\n', ' '))
        await pg.click('button.shutter')
        await wait_text(pg, 'حُفظ', 120000)
        await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{SHOTS}/camera_saved.png')
        toast = await pg.inner_text('.toasts')
        D = await docs(pg)
        check('camera: bill captured, classified & auto-saved (no save button)', len(D) == 1 and D[0]['folder'] == 'telecom', toast.replace('\n', ' '))
        # وضع الصفحات المتعددة: إضافة صفحة مصوّرة إلى المستند نفسه (PDF واحد)
        await pg.goto(URL + f'#/camera?append={D[0]["id"]}'); await pg.wait_for_timeout(3000)
        await pg.click('button.shutter'); await pg.wait_for_function("!document.body.innerText.includes('جارٍ تحسين الصورة')", timeout=120000); await pg.wait_for_timeout(800)
        await pg.click('text=إنهاء'); await pg.wait_for_timeout(4000)
        D = await docs(pg)
        check('camera: multi-page mode -> pages combined in one PDF', len(D) == 1 and D[0]['pages'] == 2, f'pages={[d["pages"] for d in D]}')
        check('camera: no page errors', not errs, str(errs[:3]))
        await bc.close()

        b = await p.chromium.launch(executable_path=chrome)
        # ================= 2) مستند غير واضح =================
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
        pg = await ctx.new_page(); errs = []; watch(pg, errs)
        await pg.goto(URL + '#/import'); await pg.wait_for_timeout(800)
        await pg.set_input_files('input[type=file]', [f'{FX}/electricity_ar_blurry.jpg'])
        await wait_text(pg, 'اكتمل الاستيراد')
        D = await docs(pg)
        await ctx.close()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
        pg = await ctx.new_page(); watch(pg, errs)
        check('unclear document -> «قيد المراجعة»', len(D) == 1 and D[0]['folder'] == 'review', f"reason={D[0]['why'] if D else None}")

        # ================= 3) محفظة جديدة + التصنيف داخلها =================
        await pg.goto(URL + '#/folders?new=1'); await pg.wait_for_timeout(600)
        await pg.fill('input[placeholder="مثال: مستندات المزرعة"]', 'المزرعة')
        await pg.fill('textarea', 'أعلاف، مزرعة، برسيم')
        await pg.click('.sheet button:has-text("حفظ")'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{SHOTS}/folders_after_new.png')

        # ================= 4) استيراد مجموعة مختلطة (مستندات + صور شخصية + مكرر) =================
        await pg.goto(URL + '#/import'); await pg.wait_for_timeout(500)
        if await pg.locator('button:has-text("استيراد جديد")').count(): await pg.click('button:has-text("استيراد جديد")'); await pg.wait_for_timeout(300)
        files = ['electricity_ar.jpg', 'telecom_en.jpg', 'car_ar.jpg', 'bank_en.jpg', 'farm_ar.jpg', 'photo_family.jpg', 'photo_landscape.jpg', 'electricity_ar_again.jpg']
        await pg.set_input_files('input[type=file]', [f'{FX}/{f}' for f in files])
        await wait_text(pg, 'اكتمل الاستيراد', 600000)
        await pg.screenshot(path=f'{SHOTS}/import_done.png', full_page=True)
        D = await docs(pg); by = {d['src']: d for d in D}
        check('import: electricity bill -> «فواتير الكهرباء»', by.get('electricity_ar.jpg', {}).get('folder') == 'electricity')
        check('import: Omantel bill -> «الهاتف والإنترنت»', by.get('telecom_en.jpg', {}).get('folder') == 'telecom')
        check('import: vehicle registration -> «السيارات»', by.get('car_ar.jpg', {}).get('folder') == 'cars')
        check('import: bank statement -> «البنوك»', by.get('bank_en.jpg', {}).get('folder') == 'banks')
        check('new user folder used by classifier (farm -> «المزرعة»)', by.get('farm_ar.jpg', {}).get('folder') == 'المزرعة', str(by.get('farm_ar.jpg', {}).get('folder')))
        check('import: personal/family photos ignored', 'photo_family.jpg' not in by and 'photo_landscape.jpg' not in by)
        check('import: duplicate detected & not imported', 'electricity_ar_again.jpg' not in by)
        imp = await pg.inner_text('body')
        check('import: progress counters shown', all(k in imp for k in ['صورة فُحصت', 'مستند مكتشف', 'مكرر', 'متجاهل']))
        el = by.get('electricity_ar.jpg', {}); te = by.get('telecom_en.jpg', {})
        check('Arabic OCR read correctly', 'مزون' in (el.get('text') or '') and 'تاريخ الاستحقاق' in (el.get('text') or ''))
        check('English OCR read correctly', 'Omantel' in (te.get('text') or '') and 'Invoice' in (te.get('text') or ''))
        check('extraction: amount/currency/due date (electricity)', el.get('fields', {}).get('amount') == 23.45 and el['fields'].get('currency') == 'OMR' and el['fields'].get('dueDate') == '2026-10-25', json.dumps(el.get('fields'), ensure_ascii=False))
        check('extraction: invoice number (telecom)', te.get('fields', {}).get('invoiceNo') == 'INV-2026-00981')
        check('extraction: farm total via row re-read', by.get('farm_ar.jpg', {}).get('fields', {}).get('amount') == 115.5, json.dumps(by.get('farm_ar.jpg', {}).get('fields'), ensure_ascii=False))
        check('auto-naming: issuer + type + date', 'مزون' in el.get('title', '') and '2026-10-05' in el.get('title', ''), el.get('title', ''))

        # ================= 5) جودة PDF =================
        r = await save_pdf(pg, el['id'], '/tmp/t_el.pdf')
        info = subprocess.run(['pdfimages', '-list', '/tmp/t_el.pdf'], capture_output=True, text=True).stdout
        dims = re.findall(r'image\s+(\d+)\s+(\d+)', info)
        txt = subprocess.run(['pdftotext', '/tmp/t_el.pdf', '-'], capture_output=True, text=True).stdout
        pinfo = subprocess.run(['pdfinfo', '/tmp/t_el.pdf'], capture_output=True, text=True).stdout
        check('PDF valid & opens', 'Pages:' in pinfo, re.search(r'Page size:.*', pinfo).group(0) if 'Page size' in pinfo else '')
        check('PDF keeps full processed resolution (no downscale)', dims and int(dims[0][0]) >= 1600, str(dims))
        check('PDF searchable (invisible text layer)', '784512' in txt and 'مزون' in txt, txt[:80].replace('\n', ' '))
        r2 = await save_pdf(pg, te['id'], '/tmp/t_te.pdf')
        txt2 = subprocess.run(['pdftotext', '/tmp/t_te.pdf', '-'], capture_output=True, text=True).stdout
        check('PDF searchable (English)', 'Omantel' in txt2 and 'INV-2026-00981' in txt2)
        subprocess.run(['pdftoppm', '-r', '60', '-png', '-f', '1', '-l', '1', '/tmp/t_el.pdf', f'{SHOTS}/pdf_el'])

        # ================= 6) البحث =================
        await pg.goto(URL + '#/search'); await pg.wait_for_timeout(400)
        for q, want in [('مزون', 'electricity_ar.jpg'), ('17.850', 'telecom_en.jpg'), ('INV-2026-00981', 'telecom_en.jpg'), ('2026-10', 'electricity_ar.jpg'), ('تويوتا', 'car_ar.jpg')]:
            await pg.fill('input[aria-label="بحث"]', q); await pg.wait_for_timeout(400)
            hits = await pg.eval_on_selector_all('.doc-card', 'els => els.map(e => e.getAttribute("href"))')
            want_id = by[want]['id']
            check(f'search "{q}"', hits[:1] == [f'#/doc/{want_id}'], f'{len(hits)} hits')
        await pg.screenshot(path=f'{SHOTS}/search.png')

        # ================= 7) عرض المستند وإدارة الصفحات =================
        await pg.goto(URL + f'#/doc/{el["id"]}'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{SHOTS}/doc_view.png', full_page=True)
        n_canvas = await pg.eval_on_selector_all('.viewer canvas', 'e => e.length')
        check('document viewer renders PDF', n_canvas >= 1)
        await pg.click('.tabs button:has-text("الصفحات")'); await pg.wait_for_timeout(800)
        await pg.click('.card button:has(svg) >> nth=1')  # تدوير يمين
        await pg.wait_for_timeout(2500)
        await save_pdf(pg, el['id'], '/tmp/t_rot.pdf')
        rot = subprocess.run(['pdfinfo', '/tmp/t_rot.pdf'], capture_output=True, text=True).stdout
        check('page rotation saved', re.search(r'Page rot:\s+90', rot) is not None, re.search(r'Page rot:.*', rot).group(0) if 'rot' in rot else rot[:50])
        # دمج مستندين
        await pg.goto(URL + f'#/folder/sys-electricity'); await pg.wait_for_timeout(500)

        # نقل مستند (تعلم من التصحيح)
        bank = by['bank_en.jpg']
        await pg.goto(URL + f'#/doc/{bank["id"]}'); await pg.wait_for_timeout(1500)
        await pg.click('button:has-text("نقل")'); await pg.wait_for_timeout(300)
        await pg.click('.menu-list button:has-text("الرواتب وشهادات العمل")'); await pg.wait_for_timeout(600)
        rules = await pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('arshifi-smart');q.onsuccess=()=>r(q.result)});return await new Promise(r=>{const q=db.transaction('rules').objectStore('rules').getAll();q.onsuccess=()=>r(q.result.length)})}""")
        check('learning: correction stored as local rules', rules > 0, f'{rules} rules')
        # سلة المحذوفات + الاسترجاع
        await pg.click('button.btn.small.danger'); await pg.wait_for_timeout(300)
        await pg.click('.sheet button:has-text("حذف")'); await pg.wait_for_timeout(600)
        await pg.goto(URL + '#/trash'); await pg.wait_for_timeout(500)
        await pg.click('button:has-text("استرجاع")'); await pg.wait_for_timeout(500)
        D = await docs(pg)
        check('trash: delete & restore', any(d['id'] == bank['id'] and not d['deleted'] for d in D))

        # ================= 8) تغيير الخط وتطبيقه على جميع الصفحات =================
        await pg.goto(URL + '#/settings/language'); await pg.wait_for_timeout(400)
        await pg.click('button.setting:has-text("Tajawal")'); await pg.wait_for_timeout(400)
        fonts = []
        for path in ['#/', '#/folders', f'#/folder/sys-cars', f'#/doc/{el["id"]}', '#/settings', '#/reminders', '#/trash', '#/search']:
            await pg.goto(URL + path); await pg.wait_for_timeout(300)
            fonts.append(await pg.evaluate("getComputedStyle(document.querySelector('.page h1, .page .app-title') || document.body).fontFamily"))
        check('font change applies to all pages', all('Tajawal' in f for f in fonts), fonts[0])

        # ================= 9) تغيير الخلفية وتطبيقها على كل المحافظ =================
        await pg.goto(URL + '#/studio'); await pg.wait_for_timeout(500)
        await pg.set_input_files('#root input[type=file]', f'{FX}/photo_landscape.jpg'); await pg.wait_for_timeout(1500)
        await pg.click('button:has-text("تطبيق على كامل التطبيق")'); await pg.wait_for_timeout(800)
        bgs = []
        for path in ['#/', '#/folders', '#/folder/sys-water', '#/folder/sys-courts', '#/settings']:
            await pg.goto(URL + path); await pg.wait_for_timeout(400)
            bgs.append(await pg.evaluate("document.querySelector('.app-bg').classList.contains('has-image') && getComputedStyle(document.documentElement).getPropertyValue('--bg-image').includes('blob:')"))
        await pg.screenshot(path=f'{SHOTS}/custom_bg_folder.png')
        check('background change applies to all folders/pages', all(bgs), str(bgs))
        await pg.goto(URL + '#/studio'); await pg.wait_for_timeout(400)
        await pg.click('button:has-text("استعادة التصميم الملكي الأصلي")'); await pg.click('.sheet button:has-text("موافق")'); await pg.wait_for_timeout(600)
        royal = await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg-image').trim()")
        check('restore royal design in one tap', royal == 'none', royal)

        # ================= 10) حفظ البيانات بعد إغلاق التطبيق =================
        n_before = len([d for d in await docs(pg) if not d['deleted']])
        await pg.close()
        pg = await ctx.new_page(); watch(pg, errs)
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        home = await pg.inner_text('body')
        n_after = len([d for d in await docs(pg) if not d['deleted']])
        check('data persists after closing & reopening', n_before == n_after and n_after >= 5, f'{n_before} -> {n_after}')
        await pg.screenshot(path=f'{SHOTS}/home_with_docs.png', full_page=True)

        # ================= 11) النسخ الاحتياطي والاستعادة (عادي ومشفر) =================
        await pg.goto(URL + '#/settings/backup'); await pg.wait_for_timeout(400)
        async with pg.expect_download() as dl:
            await pg.click('button:has-text("نسخة غير مشفرة")')
        d1 = await dl.value; await d1.save_as('/tmp/backup.zip')
        async with pg.expect_download() as dl2:
            await pg.click('button:has-text("نسخة مشفرة بكلمة مرور")')
            await pg.fill('.sheet input', 'Abu-Naif-2026'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
            await pg.fill('.sheet input', 'Abu-Naif-2026'); await pg.keyboard.press('Enter')
        d2 = await dl2.value; await d2.save_as('/tmp/backup.arshifi')
        zl = subprocess.run(['unzip', '-l', '/tmp/backup.zip'], capture_output=True, text=True).stdout
        check('backup zip contains manifest, data and files', 'manifest.json' in zl and 'data.json' in zl and '.pdf' in zl)
        head = open('/tmp/backup.arshifi', 'rb').read(12)
        check('encrypted backup is not readable as zip', head == b'ARSHIFI-ENC1')
        for label, path, pwd in [('plain', '/tmp/backup.zip', None), ('encrypted', '/tmp/backup.arshifi', 'Abu-Naif-2026')]:
            c2 = await b.new_context(viewport={'width': 390, 'height': 844}); p2 = await c2.new_page(); watch(p2, errs)
            await p2.goto(URL + '#/settings/backup'); await p2.wait_for_timeout(600)
            await p2.set_input_files('#root input[type=file]', path); await p2.wait_for_timeout(800)
            if pwd:
                await p2.fill('.sheet input', 'wrong-pass'); await p2.keyboard.press('Enter'); await p2.wait_for_timeout(1500)
                await p2.fill('.sheet input', pwd); await p2.keyboard.press('Enter')
            await wait_text(p2, 'النسخة سليمة', 60000)
            await p2.click('button:has-text("دمج مع الأرشيف الحالي")')
            await wait_text(p2, 'تمت الاستعادة', 60000)
            D2 = [d for d in await docs(p2) if not d['deleted']]
            check(f'restore on another device ({label})', len(D2) == n_after and any(d['folder'] == 'المزرعة' for d in D2), f'{len(D2)} docs')
            await c2.close()
        # نسخة تالفة
        raw = bytearray(open('/tmp/backup.zip', 'rb').read()); raw[len(raw) // 2] ^= 0xFF; open('/tmp/backup_bad.zip', 'wb').write(raw)
        c3 = await b.new_context(); p3 = await c3.new_page()
        await p3.goto(URL + '#/settings/backup'); await p3.wait_for_timeout(500)
        await p3.set_input_files('#root input[type=file]', '/tmp/backup_bad.zip'); await p3.wait_for_timeout(2500)
        t3 = await p3.inner_text('body')
        check('corrupt backup detected before restore', 'تالفة' in t3 or 'ليس نسخة' in t3)
        await c3.close()

        # ================= 12) القفل والتشفير =================
        await pg.goto(URL + '#/settings/security'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{SHOTS}/security.png', full_page=True)
        await pg.click('.setting:has-text("رمز سري للتطبيق") button', timeout=8000); await pg.wait_for_timeout(300)
        for k in '2468': await pg.keyboard.press(k)
        await pg.wait_for_timeout(300)
        for k in '2468': await pg.keyboard.press(k)
        await pg.wait_for_timeout(800)
        await pg.click('.setting:has-text("تشفير الأرشيف") .switch'); await pg.wait_for_timeout(300)
        await pg.fill('.sheet input', '2468'); await pg.keyboard.press('Enter')
        await wait_text(pg, 'تم تشفير الأرشيف', 60000)
        enc = await pg.evaluate("""async()=>{const db=await new Promise(r=>{const q=indexedDB.open('arshifi-smart');q.onsuccess=()=>r(q.result)});
          const all=s=>new Promise(r=>{const q=db.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});
          const d=await all('docs'), bl=await all('blobs'); const kv=await all('kv');
          return {docsEnc:d.every(x=>x.enc&&!x.text&&!x.title), blobsEnc:bl.every(x=>x.enc), plainPin: JSON.stringify(kv).includes('2468')}}""")
        check('encryption at rest: docs & files encrypted', enc['docsEnc'] and enc['blobsEnc'], json.dumps(enc))
        check('PIN never stored in plain text', not enc['plainPin'])
        await pg.reload(); await pg.wait_for_timeout(1200)
        locked = await pg.inner_text('body')
        check('app lock screen on reopen', 'أدخل الرمز السري' in locked)
        await pg.screenshot(path=f'{SHOTS}/lock.png')
        for k in '1111': await pg.keyboard.press(k)
        await pg.wait_for_timeout(1500)
        check('wrong PIN rejected', 'أدخل الرمز السري' in await pg.inner_text('body'))
        for k in '2468': await pg.keyboard.press(k)
        await pg.wait_for_timeout(2500)
        n_unlocked = len([d for d in await docs(pg)])
        await pg.goto(URL + '#/'); await pg.wait_for_timeout(800)
        home = await pg.inner_text('body')
        check('unlock with PIN decrypts archive', 'مستند محفوظ' in home and n_unlocked >= 5)
        await pg.goto(URL + f'#/doc/{el["id"]}'); await pg.wait_for_timeout(2500)
        check('encrypted PDF opens after unlock', await pg.eval_on_selector_all('.viewer canvas', 'e => e.length') >= 1)

        check('no runtime errors during suite', not errs, str(errs[:4]))
        await ctx.close()

        # ================= 13) العمل دون إنترنت (عامل الخدمة) =================
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, service_workers='allow')
        pg = await ctx.new_page(); errs2 = []; watch(pg, errs2)
        await pg.goto(BASE); await pg.wait_for_timeout(1500)
        await pg.evaluate("navigator.serviceWorker.ready"); await pg.wait_for_timeout(2500)
        await pg.reload(); await pg.wait_for_timeout(1500)
        await ctx.set_offline(True)
        await pg.reload(); await pg.wait_for_timeout(2000)
        off = await pg.inner_text('body')
        check('offline: app shell loads without internet', 'أرشيفي الذكي' in off and 'استيراد الصور بذكاء' in off)
        await pg.goto(BASE + '#/settings/storage'); await pg.wait_for_timeout(800)
        check('offline: settings & navigation work', 'المساحة المستخدمة' in await pg.inner_text('body'))
        await pg.screenshot(path=f'{SHOTS}/offline.png')
        await ctx.close()

        # ================= 14) التوافق مع الأجهزة =================
        devices = [('iphone_se', 375, 667, True), ('iphone_15pm', 430, 932, True), ('android_pixel', 412, 915, True), ('ipad_portrait', 820, 1180, True), ('ipad_landscape', 1180, 820, True), ('desktop', 1440, 900, False)]
        for name, w, h, mob in devices:
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mob else 1, is_mobile=mob and w < 1000, has_touch=mob)
            q = await c.new_page()
            await q.goto(URL); await q.wait_for_timeout(1200)
            overflow = await q.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
            await q.screenshot(path=f'{SHOTS}/dev_{name}.png')
            check(f'responsive: {name} {w}x{h} (no horizontal overflow)', not overflow)
            await c.close()
        await b.close()
    check('privacy: zero requests to external servers', not external, str(external[:3]))
    ok = sum(r[1] for r in results)
    print(f'SUMMARY {ok}/{len(results)}')
    json.dump(results, open('/tmp/test_results.json', 'w'), ensure_ascii=False)

asyncio.run(main())
