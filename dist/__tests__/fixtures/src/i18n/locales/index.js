"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resources = void 0;
const en_US_1 = require("./common/en-US");
const en_US_2 = require("./domain/feature/en-US");
const es_ES_1 = require("./common/es-ES");
const es_ES_2 = require("./domain/feature/es-ES");
const pt_BR_1 = require("./common/pt-BR");
const pt_BR_2 = require("./domain/feature/pt-BR");
const pt_BR_3 = require("./global/pt-BR");
exports.resources = {
    'en-US': {
        common: en_US_1.enUS,
        feature: en_US_2.enUS,
    },
    'es-ES': {
        common: es_ES_1.esES,
        feature: es_ES_2.esES,
    },
    'pt-BR': {
        common: pt_BR_1.ptBR,
        feature: pt_BR_2.ptBR,
        global: pt_BR_3.ptBR,
    },
};
