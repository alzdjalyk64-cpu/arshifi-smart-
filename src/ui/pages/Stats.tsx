import { useState } from 'react';
import { FaChartColumn } from 'react-icons/fa6';
import { Empty, FolderIcon, TopBar } from '../components/common';
import { tr, useDataVersion, useSettings } from '../store';
import { computeStats, formatMoney, type GroupKey } from '../../core/stats';
import { folderName, folderStats, listFolders } from '../../core/repo';

const GROUPS: Array<[GroupKey, string, string]> = [
  ['electricity', 'الكهرباء', 'Electricity'], ['water', 'المياه', 'Water'], ['telecom', 'الاتصالات', 'Telecom'],
  ['cars', 'السيارات', 'Cars'], ['general', 'المصاريف العامة', 'General'],
];

export default function Stats() {
  useDataVersion();
  const s = useSettings();
  const data = computeStats();
  const [cur, setCur] = useState<string | null>(null);
  const cs = data.currencies.find(c => c.currency === cur) || data.currencies[0];
  const [group, setGroup] = useState<GroupKey | 'all'>('all');
  const months = cs ? cs.months.slice(-12) : [];
  const val = (m: (typeof months)[number]) => (group === 'all' ? m.total : m.byGroup[group]);
  const max = Math.max(1, ...months.map(val));
  const thisMonth = new Date().toISOString().slice(0, 7);
  const lastMonth = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const cm = cs?.months.find(m => m.month === thisMonth);
  const lm = cs?.months.find(m => m.month === lastMonth);
  const fs = folderStats();

  return (
    <div className="page">
      <TopBar title={tr('الإحصائيات المالية', 'Financial statistics')} back="/settings" />
      {!cs ? (
        <Empty icon={<FaChartColumn />} text={tr('لا توجد مبالغ مستخرجة بعد. ستظهر الإحصائيات عند حفظ فواتير تحتوي مبالغ وعملات.', 'No amounts yet. Statistics appear once bills with amounts and currencies are saved.')} />
      ) : (
        <>
          {data.currencies.length > 1 && (
            <div className="tabs">{data.currencies.map(c => <button key={c.currency} className={c.currency === cs.currency ? 'on' : ''} onClick={() => setCur(c.currency)}>{c.currency}</button>)}</div>
          )}
          <div className="stats-row">
            <div className="stat-chip"><b style={{ fontSize: '1rem' }}>{formatMoney(cm?.total || 0, cs.currency, s.lang)}</b><span>{tr('هذا الشهر', 'This month')}</span></div>
            <div className="stat-chip"><b style={{ fontSize: '1rem' }}>{formatMoney(lm?.total || 0, cs.currency, s.lang)}</b><span>{tr('الشهر الماضي', 'Last month')}</span></div>
            <div className="stat-chip"><b style={{ fontSize: '1rem' }}>{formatMoney(cs.yearTotals[thisMonth.slice(0, 4)] || 0, cs.currency, s.lang)}</b><span>{tr('هذه السنة', 'This year')}</span></div>
          </div>
          <div className="card" style={{ marginTop: 12 }}>
            <div className="row between"><h3>{tr('مقارنة المصاريف بين الأشهر', 'Monthly comparison')}</h3></div>
            <div className="tabs">
              <button className={group === 'all' ? 'on' : ''} onClick={() => setGroup('all')}>{tr('الكل', 'All')}</button>
              {GROUPS.map(([k, ar, en]) => <button key={k} className={group === k ? 'on' : ''} onClick={() => setGroup(k)}>{s.lang === 'en' ? en : ar}</button>)}
            </div>
            <div className="bars" role="img" aria-label={tr('رسم المصاريف الشهرية', 'Monthly spending chart')}>
              {months.map(m => (
                <div key={m.month} className="bar" title={formatMoney(val(m), cs.currency, s.lang)}>
                  <b>{val(m) ? val(m).toFixed(cs.currency === 'OMR' ? 1 : 0) : ''}</b>
                  <i style={{ height: `${(val(m) / max) * 100}%` }} />
                  <span>{m.month.slice(2)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h3>{tr('حسب الفئة', 'By category')} ({cs.currency})</h3>
            {GROUPS.map(([k, ar, en]) => (
              <div key={k} className="legend-row"><span>{s.lang === 'en' ? en : ar}</span><b>{formatMoney(cs.groupTotals[k], cs.currency, s.lang)}</b></div>
            ))}
            <h3 style={{ marginTop: 14 }}>{tr('المجموع السنوي', 'Yearly totals')}</h3>
            {Object.entries(cs.yearTotals).sort().reverse().map(([y, v]) => <div key={y} className="legend-row"><span>{y}</span><b>{formatMoney(v, cs.currency, s.lang)}</b></div>)}
            <p className="muted small">{tr('العملات المختلفة لا تُجمع معاً. المستندات المكررة لا تُحتسب مرتين.', 'Different currencies are never mixed. Duplicates are counted once.')}
              {data.unknownCurrency > 0 && ' ' + tr(`${data.unknownCurrency} مستند بمبلغ دون عملة محددة لم يُحتسب — حدد العملة من صفحة المستند.`, `${data.unknownCurrency} document(s) with an amount but no currency were skipped — set the currency on the document page.`)}</p>
          </div>
        </>
      )}
      <div className="card">
        <h3>{tr('عدد المستندات داخل كل محفظة', 'Documents per folder')}</h3>
        {listFolders().filter(f => (fs.get(f.id)?.count || 0) > 0).map(f => (
          <a key={f.id} href={`#/folder/${f.id}`} className="legend-row" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span className="row"><FolderIcon icon={f.icon} color={f.color} small />{folderName(f, s.lang)}</span><b>{fs.get(f.id)?.count}</b>
          </a>
        ))}
      </div>
    </div>
  );
}
