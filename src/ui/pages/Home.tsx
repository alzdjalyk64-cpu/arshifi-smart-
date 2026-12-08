import { FaGear, FaMagnifyingGlass, FaImage, FaCamera, FaWandMagicSparkles, FaPlus, FaBell } from 'react-icons/fa6';
import { DocCard, FolderIcon, Signature, asset, FolderTile } from '../components/common';
import { navigate, tr, useDataVersion, useSettings } from '../store';
import { allDocs, folderStats, isFolderLocked, listFolders } from '../../core/repo';
import { activeReminders, daysUntil } from '../../core/reminders';
import { importState } from '../../core/importer';

export default function Home() {
  useDataVersion();
  const s = useSettings();
  const stats = folderStats();
  const folders = listFolders().filter(f => !f.hidden && !f.parentId);
  const pinned = folders.filter(f => f.pinned);
  const docs = allDocs();
  const recent = docs.filter(d => !isFolderLocked(d.folderId)).slice(0, 5);
  const reminders = activeReminders().slice(0, 3);
  const total = docs.length;
  const imp = importState();

  return (
    <div className="page">
      <section className="hero">
        {s.showDecor && <img className="decor-fort" src={asset('brand/fort.png')} alt="" aria-hidden />}
        {s.showDecor && <img className="decor-flag" src={asset('brand/flag.png')} alt="" aria-hidden />}
        <a href="#/settings" className="round-btn gear-btn" aria-label={tr('الإعدادات', 'Settings')}><FaGear /></a>
        <img className="emblem" src={asset('brand/emblem.png')} alt="" aria-hidden />
        <h1 className="app-title">{tr('أرشيفي الذكي', 'My Smart Archive')}</h1>
        <div className="ornament" aria-hidden><i className="s" /><i /><i className="s" /></div>
      </section>

      <div className="search-bar" role="search" onClick={() => navigate('/search')}>
        <FaMagnifyingGlass />
        <input readOnly placeholder={tr('ابحث في مستنداتك وفواتيرك …', 'Search your documents and bills…')} aria-label={tr('بحث', 'Search')}
          onFocus={() => navigate('/search')} />
      </div>

      <button className="btn btn-hero gold" onClick={() => navigate('/import')}>
        <span className="ico-box"><FaImage /></span>
        {tr('استيراد الصور بذكاء', 'Smart import from photos')}
        <FaWandMagicSparkles className="sparkle" />
      </button>
      {imp.running && <div className="pill" style={{ marginTop: 8 }}>{tr('الاستيراد جارٍ', 'Import running')}: {imp.scanned}/{imp.total}</div>}
      <button className="btn btn-hero outline" onClick={() => navigate('/camera')}>
        <span className="ico-box"><FaCamera /></span>
        {tr('تصوير مستند', 'Scan document')}
      </button>

      <div className="stats-row">
        <div className="stat-chip"><b>{total}</b><span>{tr('مستند محفوظ', 'saved documents')}</span></div>
        <div className="stat-chip"><b>{folders.filter(f => (stats.get(f.id)?.count || 0) > 0).length}</b><span>{tr('محفظة مستخدمة', 'folders in use')}</span></div>
        <div className="stat-chip"><b>{activeReminders().length}</b><span>{tr('تذكير مستحق', 'due reminders')}</span></div>
      </div>

      <div className="home-cols">
        <div>
          <div className="section-head">
            <h2>{tr('المحافظ المفضلة', 'Pinned folders')}</h2>
            <a href="#/folders">{tr('جميع المحافظ', 'All folders')}</a>
          </div>
          <div className="grid">
            {pinned.map(f => <FolderTile key={f.id} folder={f} count={stats.get(f.id)?.count || 0} />)}
            <a href="#/folders?new=1" className="tile add">
              <div className="fold-ico" style={{ filter: 'none' }}>
                <svg className="shape" viewBox="0 0 92 68" preserveAspectRatio="none" aria-hidden>
                  <path d="M6 10a6 6 0 0 1 6-6h20l8 8h40a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" fill="none" stroke="var(--gold)" strokeWidth="2.5" strokeDasharray="7 5" />
                </svg>
                <span className="glyph" style={{ color: 'var(--gold)' }}><FaPlus /></span>
              </div>
              <span className="label">{tr('إضافة محفظة', 'Add folder')}</span>
            </a>
          </div>
        </div>

        <div>
          {reminders.length > 0 && (
            <>
              <div className="section-head"><h2>{tr('تذكيرات مهمة', 'Important reminders')}</h2><a href="#/reminders">{tr('الكل', 'All')}</a></div>
              <div className="doc-list">
                {reminders.map(r => {
                  const d = daysUntil(r.due);
                  return (
                    <a key={r.id} className="doc-card" href={r.docId ? `#/doc/${r.docId}` : '#/reminders'}>
                      <div className="thumb ph" style={{ width: 44, height: 44, background: 'var(--gold-grad)', color: '#1b1305' }}><FaBell /></div>
                      <div className="meta"><div className="title">{r.title}</div><div className="sub"><span>{r.due}</span></div></div>
                      <span className={'pill ' + (d < 0 ? 'err' : d <= 3 ? 'warn' : '')}>
                        {d < 0 ? tr(`متأخر ${-d} يوم`, `${-d}d overdue`) : d === 0 ? tr('اليوم', 'Today') : tr(`بعد ${d} يوم`, `in ${d}d`)}
                      </span>
                    </a>
                  );
                })}
              </div>
            </>
          )}
          <div className="section-head"><h2>{tr('المضافة حديثاً', 'Recently added')}</h2>{total > 0 && <a href="#/search">{tr('عرض الكل', 'View all')}</a>}</div>
          {recent.length ? (
            <div className="doc-list">{recent.map(d => <DocCard key={d.id} doc={d} showFolder />)}</div>
          ) : (
            <div className="card muted small" style={{ textAlign: 'center' }}>
              <FolderIcon icon="folder" small />
              <p style={{ margin: '8px 0 0' }}>{tr('لا توجد مستندات بعد. صوّر مستنداً أو استورد صورك وسيتم تصنيفها وحفظها تلقائياً.', 'No documents yet. Scan or import photos and they will be classified and saved automatically.')}</p>
            </div>
          )}
        </div>
      </div>

      <Signature />
    </div>
  );
}
