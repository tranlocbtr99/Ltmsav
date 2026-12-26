import React, { useState } from 'react';
import { Category, CategoryActions, CategoryType } from '../types';
import { CategoryPicker } from './CategoryPicker';
import { useLanguage } from '../contexts/LanguageContext';
import { GlassTabs } from '../ui/glass';

export const CategoryManager: React.FC<CategoryActions & { categories: Category[] }> = ({
  categories,
  ...actions
}) => {
  const { t } = useLanguage();
  const [type, setType] = useState<CategoryType>('expense');
  const [selected, setSelected] = useState('');

  return (
    <section aria-label={t('categoryManagerTitle')} className="space-y-4">
      <GlassTabs
        value={type}
        onChange={next => {
          setType(next);
          setSelected('');
        }}
        ariaLabel={t('categoryManagerTitle')}
        options={[
          { value: 'expense', label: t('expense') },
          { value: 'income', label: t('income') },
          { value: 'lend', label: t('loan') },
        ]}
      />
      <div className="sm-divider" aria-hidden="true" />
      <CategoryPicker
        categories={categories}
        type={type}
        value={selected}
        onChange={setSelected}
        {...actions}
      />
    </section>
  );
};
