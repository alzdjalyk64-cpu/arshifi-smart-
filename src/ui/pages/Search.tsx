import { useEffect, useMemo, useRef, useState } from 'react';
import { FaMagnifyingGlass, FaMicrophone, FaSliders, FaXmark, FaFileLines } from 'react-icons/fa6';
import { DocCard, Empty, TopBar } from '../components/common';
import { confirmDialog, toast, tr, useDataVersion, useRoute, useSettings } from '../store';
import { search, type SearchFilters } from '../../core/search';
import { folderName, listFolders } from '../../core/repo';
import { updateSettings } from '../../core/settings';
import { normalize } from '../../core/textnorm';

type SR = { lang: string; interimResults: boolean; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void; stop: () => void };

export default function Search() {
  const ver = useDataVersion();
  const s = useSettings();
  const r = useRoute();
  const [q, setQ] = useState(r.query.get('q') || '');
  const [f, setF] = useState<SearchFilters>({});
  const [showF, setShowF] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<SR | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { const t = setTimeout(() => history.replaceState(history.state, '', `#/search${q ? `?q=${encodeURIComponent(q)}` : ''}`), 400); return () => clearTimeout(t); }, [q]);

  const hits = useMemo(() => search(q, f), [q, f, ver]);
  const SpeechRec = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
    || (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;

  const voice = async () => {
    if (!SpeechRec) return;
    if (listening) { rec.current?.stop(); return; }
    if (!s.voiceConsent) {
      const ok = await confirmDialog(tr('البحث الصوتي', 'Voice search'),
        tr('يستخدم البحث الصوتي خدمة التعرف على الكلام في متصفحك، وقد يرسل المتصفح الصوت إلى خوادم مزوده (مثل Apple أو Google) لتحويله إلى نص. لا تُرسل مستنداتك أو نصوصها. هل توافق؟',
          'Voice search uses your browser’s speech recognition, which may send audio to its provider (e.g. Apple or Google). Your documents and their text are never sent. Do you agree?'),
        { okText: tr('موافق', 'Agree') });
      if (!ok) return;
      await updateSettings({ voiceConsent: true });
    }
    const R = new SpeechRec();
    R.lang = s.lang === 'en' ? 'en-US' : 'ar-OM';
    R.interimResults = true;
    R.onresult = e => { const t = Array.from(e.results).map(x => x[0].transcript).join(' '); setQ(t); };
    R.onerror = () => { setListening(false); toast(tr('تعذر التعرف على الصوت', 'Speech not recognised'), { kind: 'warn' }); };
    R.onend = () => setListening(false);
    rec.current = R;
    setListening(true);
    R.start();
  };

  const terms = normalize(q).split(' ').filter(t => t.length > 1);
  const hl = (snip: string) => {
    if (!snip || !terms.length) return snip;
    const words = snip.split(/(\s+)/);
    return words.map((w, i) => (terms.some(t => normalize(w).includes(t)) ? <mark key={i}>{w}</mark> : w));
  };
  const activeFilters = Object.values(f).filter(v => v !== undefined && v !== '' && v !== false).length;

  return (
    <div className="page">
      <TopBar title={tr('البحث الذكي', 'Smart search')} />
      <div className="search-bar">
        <FaMagnifyingGlass />
        <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder={tr('اسم، نص، جهة، تاريخ، مبلغ، رقم فاتورة…', 'Name, text, issuer, date, amount, invoice no…')} aria-label={tr('بحث', 'Search')} enterKeyHint="search" />
        {q && <button className="icon-btn" onClick={() => setQ('')} aria-label={tr('مسح', 'Clear')}><FaXmark /></button>}
        {SpeechRec && <button className={'icon-btn' + (listening ? ' on' : '')} onClick={voice} aria-label={tr('بحث صوتي', 'Voice search')}><FaMicrophone /></button>}
        <button className={'icon-btn' + (showF || activeFilters ? ' on' : '')} onClick={() => setShowF(v => !v)} aria-label={tr('الفلاتر', 'Filters')}><FaSliders /></button>
      </div>
      {showF && (
        <div className="card" style={{ marginTop: 10 }}>
          <label className="field"><span>{tr('المحفظة', 'Folder')}</span>
            <select className="input" value={f.folderId || ''} onChange={e => setF({ ...f, folderId: e.target.value || undefined })}>
              <option value="">{tr('كل المحافظ', 'All folders')}</option>
              {listFolders().map(x => <option key={x.id} value={x.id}>{folderName(x, s.lang)}</option>)}
            </select>
          </label>
          <div className="row">
            <label className="field" style={{ flex: 1 }}><span>{tr('من تاريخ', 'From')}</span><input className="input" type="date" value={f.from || ''} onChange={e => setF({ ...f, from: e.target.value || undefined })} /></label>
            <label className="field" style={{ flex: 1 }}><span>{tr('إلى تاريخ', 'To')}</span><input className="input" type="date" value={f.to || ''} onChange={e => setF({ ...f, to: e.target.value || undefined })} /></label>
          </div>
          <div className="row">
            <label className="field" style={{ flex: 1 }}><span>{tr('أقل مبلغ', 'Min amount')}</span><input className="input" type="number" step="0.001" value={f.minAmount ?? ''} onChange={e => setF({ ...f, minAmount: e.target.value === '' ? undefined : +e.target.value })} /></label>
            <label className="field" style={{ flex: 1 }}><span>{tr('أعلى مبلغ', 'Max amount')}</span><input className="input" type="number" step="0.001" value={f.maxAmount ?? ''} onChange={e => setF({ ...f, maxAmount: e.target.value === '' ? undefined : +e.target.value })} /></label>
          </div>
          <div className="row between">
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={!!f.favorite} onChange={e => setF({ ...f, favorite: e.target.checked || undefined })} /> {tr('المفضلة فقط', 'Favourites only')}</label>
            <button className="btn ghost small" onClick={() => setF({})}>{tr('مسح الفلاتر', 'Clear filters')}</button>
          </div>
        </div>
      )}
      <p className="muted small" style={{ margin: '12px 2px' }}>{q || activeFilters ? tr(`${hits.length} نتيجة`, `${hits.length} results`) : tr('كل المستندات', 'All documents')}</p>
      {hits.length ? (
        <div className="doc-list">{hits.slice(0, 200).map(h => <DocCard key={h.doc.id} doc={h.doc} showFolder snippet={h.snippet ? hl(h.snippet) : undefined} />)}</div>
      ) : <Empty icon={<FaFileLines />} text={q ? tr('لا توجد نتائج مطابقة', 'No matching results') : tr('لا توجد مستندات بعد', 'No documents yet')} />}
      <p className="muted small" style={{ textAlign: 'center', marginTop: 18 }}>{tr('البحث يتم محلياً على جهازك ولا تُرسل بيانات المستندات لأي جهة. المحافظ المقفلة لا تظهر في البحث حتى تُفتح.', 'Search runs locally; nothing is sent anywhere. Locked folders are excluded until unlocked.')}</p>
    </div>
  );
}
