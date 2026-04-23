import { window } from 'vscode';
import type { ILocaleCandidate } from '../types/interfaces';

export const pickCandidate = async (candidates: ILocaleCandidate[]): Promise<ILocaleCandidate | null> => {
    if (!candidates.length) {
        return null;
    }
    if (candidates.length === 1) {
        return candidates[0];
    }

    const items = candidates.map(candidate => ({
        label: candidate.labelValue,
        description: `${candidate.namespace} (${candidate.locale})`,
        candidate: candidate,
    }));

    const selected = await window.showQuickPick(items, {
        placeHolder: 'Selecione o arquivo de tradução de destino',
    });
    return selected ? selected.candidate : null;
};
