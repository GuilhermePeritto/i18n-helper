import { enUS as componentesEnUS } from './componentes/en-US';
import { enUS as nfceEnUS } from './financeiro/nfce/en-US';
import { ptBR as componentesPtBR } from './componentes/pt-BR';
import { ptBR as nfcePtBR } from './financeiro/nfce/pt-BR';

export const resources = {
    'en-US': {
        componentes: componentesEnUS,
        nfce: nfceEnUS,
    },
    'pt-BR': {
        componentes: componentesPtBR,
        nfce: nfcePtBR,
    },
};
