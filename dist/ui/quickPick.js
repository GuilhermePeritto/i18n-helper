"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pickCandidate = void 0;
const vscode_1 = require("vscode");
const pickCandidate = async (candidates) => {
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
    const selected = await vscode_1.window.showQuickPick(items, {
        placeHolder: 'Selecione o arquivo de tradução de destino',
    });
    return selected ? selected.candidate : null;
};
exports.pickCandidate = pickCandidate;
