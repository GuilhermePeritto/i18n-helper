import { useTranslation } from 'react-i18next';

export const Sample = () => {
    const { t: tNfce } = useTranslation('nfce');
    const { t } = useTranslation();

    return (
        <>
            <span>{tNfce('data')}</span>
            <span>{t('componentes:descricao')}</span>
        </>
    );
};
