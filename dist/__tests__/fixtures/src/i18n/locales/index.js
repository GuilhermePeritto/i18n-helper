"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resources = void 0;
const en_US_1 = require("./componentes/en-US");
const en_US_2 = require("./financeiro/nfce/en-US");
const pt_BR_1 = require("./componentes/pt-BR");
const pt_BR_2 = require("./financeiro/nfce/pt-BR");
exports.resources = {
    'en-US': {
        componentes: en_US_1.enUS,
        nfce: en_US_2.enUS,
    },
    'pt-BR': {
        componentes: pt_BR_1.ptBR,
        nfce: pt_BR_2.ptBR,
    },
};
