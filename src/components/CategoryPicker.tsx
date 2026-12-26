import { confirmAction } from './Confirmation';
import { IOSSelect } from './IOSSelect';
import React, { useId, useState } from 'react';
import { Category, CategoryActions, CategoryType } from '../types';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { CATEGORY_PRESETS } from '../services/categoryCatalog';
import { useLanguage } from '../contexts/LanguageContext';
interface Props extends CategoryActions {
  categories: Category[];
  type: CategoryType;
  value: string;
  onChange: (id: string) => void;
  legacyCategoryId?: string;
}
export const CategoryPicker: React.FC<Props> = ({categories,type,value,onChange,legacyCategoryId,onCreateCategory,onUpdateCategory,onDeleteCategory}) => {
  const {t,language}=useLanguage();
  const id=useId();
  const [expanded,setExpanded]=useState(false);
  const [name,setName]=useState('');
  const [editing,setEditing]=useState<string|null>(null);
  const [error,setError]=useState('');
  const options=categories.filter(c=>c.type===type || (c.id===legacyCategoryId && type==='lend'));
  const run=(fn:()=>void)=>{try{fn();setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}};
  const add=(entry?:typeof CATEGORY_PRESETS.expense[number])=>run(()=>{
    if(!onCreateCategory)return;
    const title=entry?entry[language]:name.trim();
    if(!title)return;
    if(editing && !entry){onUpdateCategory?.(editing,title);setEditing(null);}
    else {
      const existing=categories.find(c=>c.type===type&&c.name.toLocaleLowerCase()===title.toLocaleLowerCase());
      const created=existing||onCreateCategory({name:title,type,iconName:entry?.iconName||'Tag',color:entry?.color||'#235a6e'});
      onChange(created.id);
    }
    setName('');
  });
  return <div className="min-w-0 space-y-2">
    <label htmlFor={id} className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]">{t('category')}</label>
    <IOSSelect label={t('chooseCategory')} layout="grid" id={id} value={value} onChange={e=>onChange(e.target.value)} className="lg-input w-full">
      <option value="">{t('chooseCategory')}</option>
      {options.map(c=><option key={c.id} value={c.id} data-icon={c.iconName} data-color={c.color}>{c.name}{c.type!==type?' ('+t('legacyCategory')+')':''}</option>)}
    </IOSSelect>
    {onCreateCategory&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)} className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"><Plus size={16}/>{t('customizeCategories')}</button>}
    {expanded&&<div className="space-y-3 rounded-2xl border border-[var(--glass-border-outer)] bg-[var(--glass-well)] p-3">
      <p className="text-xs font-semibold text-[var(--fg-muted)] flex items-center gap-1.5"><span className="sm-seal-dot" aria-hidden="true"/><span>{t('categoryTemplates')}</span></p>
      <div className="flex flex-wrap gap-2">{CATEGORY_PRESETS[type].map(entry=><button type="button" key={entry.vi} onClick={()=>add(entry)} className="min-h-11 rounded-xl border border-[var(--glass-border-outer)] bg-[var(--glass-control)] px-3 text-xs text-[var(--fg)]">{entry[language]}</button>)}</div>
      <label className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]" htmlFor={id+'-name'}>{t(editing?'renameCategory':'manualCategory')}</label>
      <div className="flex gap-2">
        <input id={id+'-name'} value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder={t('categoryName')} className="lg-input min-w-0 flex-1 text-sm" onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}}/>
        <button type="button" disabled={!name.trim()} onClick={()=>add()} aria-label={t(editing?'saveChanges':'addCategoryAction')} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl px-3 disabled:opacity-40" style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}><Check size={18}/></button>
        {editing&&<button type="button" aria-label={t('cancel')} onClick={()=>{setEditing(null);setName('');}} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--fg-muted)] hover:text-[var(--fg)]"><X size={18}/></button>}
      </div>
      <div className="max-h-48 space-y-1 overflow-y-auto">{categories.filter(c=>c.type===type).map(c=><div key={c.id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 break-words text-[var(--fg)]">{c.name}</span>
        {onUpdateCategory&&<button type="button" aria-label={t('renameCategory')+': '+c.name} className="min-h-11 min-w-11 p-2 text-[var(--accent)]" onClick={()=>{setEditing(c.id);setName(c.name);}}><Pencil size={16}/></button>}
        {onDeleteCategory&&<button type="button" aria-label={t('delete')+': '+c.name} className="min-h-11 min-w-11 p-2 text-[var(--expense)]" onClick={async()=>{if(await confirmAction(t('deleteCategoryConfirm',{name:c.name}), {destructive:true}))run(()=>{onDeleteCategory(c.id);if(value===c.id)onChange('');});}}><Trash2 size={16}/></button>}
      </div>)}</div>
      <p className="text-xs text-[var(--fg-muted)]">{t('categoryDeleteHint')}</p>
    </div>}
    {error&&<p role="alert" className="text-sm text-[var(--expense)]">{error}</p>}
  </div>;
};
