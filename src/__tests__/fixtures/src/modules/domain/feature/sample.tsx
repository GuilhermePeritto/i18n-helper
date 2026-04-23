import { useTranslation } from 'react-i18next';

export const Sample = () => {
    const { t: tFeature } = useTranslation('feature');
    const { t } = useTranslation();

    return (
        <>
            <span>{tFeature('date')}</span>
            <span>{t('common:description')}</span>
        </>
    );
};
