import { enUS as commonEnUS } from './common/en-US';
import { enUS as featureEnUS } from './domain/feature/en-US';
import { esES as commonEsES } from './common/es-ES';
import { esES as featureEsES } from './domain/feature/es-ES';
import { ptBR as commonPtBR } from './common/pt-BR';
import { ptBR as featurePtBR } from './domain/feature/pt-BR';
import { ptBR as globalPtBR } from './global/pt-BR';

export const resources = {
    'en-US': {
        common: commonEnUS,
        feature: featureEnUS,
    },
    'es-ES': {
        common: commonEsES,
        feature: featureEsES,
    },
    'pt-BR': {
        common: commonPtBR,
        feature: featurePtBR,
        global: globalPtBR,
    },
};
