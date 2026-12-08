# يولّد مستندات اختبار واقعية (HTML ← صورة) ثم يحاكي تصويرها بالهاتف (منظور، ظل، إضاءة، ضوضاء)
import asyncio, numpy as np, cv2, os, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
CSS = """body{margin:0;background:#fff;font-family:'DejaVu Sans',sans-serif;color:#111}
.p{width:1240px;height:1754px;padding:90px 100px;box-sizing:border-box;position:relative}
h1{font-size:54px;margin:0 0 10px} h2{font-size:38px;margin:30px 0 10px}
table{width:100%;border-collapse:collapse;font-size:30px;margin-top:20px} td{border:2px solid #333;padding:14px 16px}
.row{font-size:32px;margin:14px 0} .hdr{display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #1d4e89;padding-bottom:20px}
.logo{width:130px;height:130px;border-radius:50%;background:#1d4e89;color:#fff;display:grid;place-items:center;font-size:40px;font-weight:bold}
.stamp{position:absolute;bottom:180px;left:160px;width:230px;height:230px;border:8px solid #2346c8;border-radius:50%;color:#2346c8;display:grid;place-items:center;font-size:30px;transform:rotate(-14deg);opacity:.85;text-align:center}
.sig{position:absolute;bottom:200px;right:170px;font-size:60px;color:#163a8a;font-style:italic}
"""
DOCS = {
 'electricity_ar': ('rtl', """<div class=hdr><div><h1>شركة مزون للكهرباء</h1><div class=row>فاتورة كهرباء شهرية</div></div><div class=logo>مزون</div></div>
 <div class=row>رقم الفاتورة: 784512</div><div class=row>رقم الحساب: 30098812</div>
 <div class=row>تاريخ الإصدار: 05/10/2026</div><div class=row>تاريخ الاستحقاق: 25/10/2026</div>
 <table><tr><td>قراءة العداد السابقة</td><td>45210</td></tr><tr><td>قراءة العداد الحالية</td><td>46150</td></tr>
 <tr><td>الاستهلاك كيلوواط ساعة</td><td>940</td></tr><tr><td>المبلغ المستحق</td><td>23.450 ر.ع</td></tr></table>
 <h2>شكراً لكم</h2><div class=stamp>مزون<br>للكهرباء</div>"""),
 'telecom_en': ('ltr', """<div class=hdr><div><h1>Omantel</h1><div class=row>Tax Invoice - Home Broadband Internet</div></div><div class=logo>OT</div></div>
 <div class=row>Invoice No: INV-2026-00981</div><div class=row>Account: 77012345</div>
 <div class=row>Invoice Date: 01/11/2026</div><div class=row>Due Date: 20/11/2026</div>
 <table><tr><td>Fiber Internet 300 Mbps</td><td>OMR 17.000</td></tr><tr><td>VAT 5%</td><td>OMR 0.850</td></tr>
 <tr><td>Total Amount Due</td><td>OMR 17.850</td></tr></table><h2>Thank you for choosing Omantel</h2><div class=sig>Signature</div>"""),
 'car_ar': ('rtl', """<div class=hdr><div><h1>شرطة عمان السلطانية</h1><div class=row>الإدارة العامة للمرور</div></div><div class=logo>ROP</div></div>
 <h2>ملكية مركبة</h2>
 <div class=row>رقم اللوحة: 12345 أ ب</div><div class=row>نوع المركبة: تويوتا كامري</div><div class=row>سنة الصنع: 2022</div>
 <div class=row>رقم الشاصي: JTNB11HK503214789</div><div class=row>اسم المالك: خالد سعيد</div>
 <div class=row>تاريخ التسجيل: 14/03/2026</div><div class=row>تاريخ الانتهاء: 14/03/2027</div><div class=stamp>المرور</div>"""),
 'farm_ar': ('rtl', """<div class=hdr><div><h1>مؤسسة الواحة للأعلاف</h1><div class=row>فاتورة توريد أعلاف للمزرعة</div></div><div class=logo>واحة</div></div>
 <div class=row>رقم الفاتورة: 5521</div><div class=row>التاريخ: 12/09/2026</div>
 <table><tr><td>أعلاف أغنام 20 كيس</td><td>80.000</td></tr><tr><td>برسيم مجفف</td><td>35.500</td></tr><tr><td>الإجمالي</td><td>115.500 ر.ع</td></tr></table>"""),
 'bank_en': ('ltr', """<div class=hdr><div><h1>Bank Muscat</h1><div class=row>Account Statement</div></div><div class=logo>BM</div></div>
 <div class=row>Statement Date: 30/09/2026</div><div class=row>Account Number: 0301-0045-8812</div><div class=row>IBAN: OM81 0270 0000 0003 0100 4588</div>
 <table><tr><td>Opening Balance</td><td>OMR 1,250.300</td></tr><tr><td>Salary credit</td><td>OMR 900.000</td></tr><tr><td>Transfer</td><td>OMR 120.000</td></tr><tr><td>Closing Balance</td><td>OMR 2,030.300</td></tr></table>"""),
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':1240,'height':1754})
        for name,(d,body) in DOCS.items():
            await pg.set_content(f"<html dir={d}><style>{CSS}</style><body><div class=p>{body}</div></body></html>")
            await pg.screenshot(path=f"{OUT}/{name}_flat.png")
        await b.close()
asyncio.run(main())

rng = np.random.default_rng(7)
def photo(flat_path, out_path, size=(4032,3024), angle=8, blur=0, seed=0):
    doc = cv2.imread(flat_path)
    H,W = size[1], size[0]
    # خلفية خشبية/طاولة
    bg = np.zeros((H,W,3),np.float32)
    x = np.linspace(0,1,W)[None,:]; y=np.linspace(0,1,H)[:,None]
    bg[...,0]=60+30*np.sin(x*40+y*3); bg[...,1]=90+30*np.sin(x*40+y*3); bg[...,2]=130+35*np.sin(x*40+y*3)
    bg += rng.normal(0,6,bg.shape)
    h,w = doc.shape[:2]
    s = 0.78*H/h
    dw,dh = w*s, h*s
    cx,cy = W/2+rng.uniform(-80,80), H/2
    src = np.float32([[0,0],[w,0],[w,h],[0,h]])
    a = np.deg2rad(angle)
    corners = np.float32([[-dw/2,-dh/2],[dw/2,-dh/2],[dw/2,dh/2],[-dw/2,dh/2]])
    R = np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])
    dst = (corners@R.T)+[cx,cy]
    dst[0]+= [60,40]; dst[1]+=[-50,30]  # منظور (التصوير بزاوية)
    M = cv2.getPerspectiveTransform(src, dst.astype(np.float32))
    warped = cv2.warpPerspective(doc, M, (W,H), flags=cv2.INTER_CUBIC)
    mask = cv2.warpPerspective(np.ones((h,w),np.float32), M, (W,H))
    # ظل خلف الورقة
    sh = cv2.GaussianBlur(cv2.warpPerspective(np.ones((h,w),np.float32), M, (W,H)), (0,0), 25)
    sh = np.roll(sh, (25,25), (0,1))
    img = bg*(1-0.45*sh[...,None])
    img = img*(1-mask[...,None]) + warped.astype(np.float32)*mask[...,None]
    # إضاءة غير متساوية + ظل يد
    light = 0.72+0.35*(1-((x-0.3)**2+(y-0.2)**2))
    img *= light[...,None]
    hand = np.exp(-(((x-0.85)/0.18)**2+((y-0.75)/0.25)**2))
    img *= (1-0.35*hand)[...,None]
    img += rng.normal(0,4,img.shape)
    img = np.clip(img,0,255).astype(np.uint8)
    if blur: img = cv2.GaussianBlur(img,(0,0),blur)
    cv2.imwrite(out_path, img, [cv2.IMWRITE_JPEG_QUALITY, 92])

for n in DOCS: photo(f"{OUT}/{n}_flat.png", f"{OUT}/{n}.jpg", angle=rng.uniform(-9,9))
photo(f"{OUT}/electricity_ar_flat.png", f"{OUT}/electricity_ar_blurry.jpg", blur=9, angle=4)
# نسخة مكررة (نفس المستند صورة مختلفة قليلاً)
photo(f"{OUT}/electricity_ar_flat.png", f"{OUT}/electricity_ar_again.jpg", angle=-3)
# صور شخصية/عائلية اصطناعية (منظر طبيعي + وجوه)
W,H=3024,4032
x=np.linspace(0,1,W)[None,:]; y=np.linspace(0,1,H)[:,None]
land=np.zeros((H,W,3),np.float32)
land[...,0]=np.where(y<0.55,235-80*y,40+20*np.sin(x*30)) ; land[...,1]=np.where(y<0.55,170-60*y,140+30*np.sin(x*20)); land[...,2]=np.where(y<0.55,90+40*y,60)
land += rng.normal(0,10,land.shape)
cv2.circle(land,(2200,800),260,(80,210,255),-1)
cv2.imwrite(f"{OUT}/photo_landscape.jpg", np.clip(land,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,90])
fam=np.zeros((H,W,3),np.float32); fam[...]= (120,60,150); fam[:, :W//2] = (40,140,70)
fam += rng.normal(0,12,fam.shape)
for (cx,cy) in [(900,1500),(2100,1600),(1500,2600)]:
    cv2.ellipse(fam,(cx,cy),(330,430),0,0,360,(120,160,215),-1)   # بشرة (BGR)
    cv2.ellipse(fam,(cx,cy+900),(600,600),0,0,360,(30,30,200),-1)
cv2.imwrite(f"{OUT}/photo_family.jpg", np.clip(fam,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,90])
print("fixtures ok", sorted(os.listdir(OUT)))
