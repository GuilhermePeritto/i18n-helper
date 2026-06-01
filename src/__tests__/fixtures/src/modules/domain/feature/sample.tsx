import React from 'react';
import { useTranslation } from 'react-i18next';

export const Sample = () => {
    const { t: tFeature } = useTranslation('feature');
    const { t } = useTranslation();
    const { t: tMulti } = useTranslation(['feature', 'common']);

    return (
        <>
            <span>{tFeature('date')}</span>
            <span>{tFeature('missing.key')}</span>
            <span>{t('common:description')}</span>
            <span>{tMulti('description')}</span>
            <span>{tFeature('pluralKey', { count: 1 })}</span>
        </>
    );
};
