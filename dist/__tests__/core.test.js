"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const strict_1 = __importDefault(require("node:assert/strict"));
const indexer_1 = require("../core/indexer");
const parser_1 = require("../core/parser");
const resolver_1 = require("../core/resolver");
const workspaceRoot = path.resolve(__dirname, '../../src/__tests__/fixtures');
const gateway = {
    readFile: async (absolutePath) => fs.readFile(absolutePath, 'utf-8'),
    fileExists: async (absolutePath) => {
        try {
            await fs.stat(absolutePath);
            return true;
        }
        catch {
            return false;
        }
    },
    globFiles: async (_relativePattern) => {
        const root = path.join(workspaceRoot, 'src/i18n/locales');
        const results = [];
        const walk = async (dirPath) => {
            const entries = await fs.readdir(dirPath, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dirPath, entry.name);
                if (entry.isDirectory()) {
                    await walk(fullPath);
                }
                else if (entry.name.endsWith('.ts')) {
                    results.push(fullPath);
                }
            }
        };
        await walk(root);
        return results;
    },
};
const projectConfig = {
    defaultNamespace: 'global',
    localesRoot: 'src/i18n/locales',
    localesIndexFile: 'src/i18n/locales/index.ts',
    supportedLocales: ['pt-BR', 'en-US'],
    moduleRoots: ['src/modules', 'src/components', 'src/hooks'],
    namespaceResolution: {
        strategy: 'resourcesIndexFirst',
        fallbackToFilesystem: true,
    },
};
const run = async () => {
    const sampleFile = path.join(workspaceRoot, 'src/modules/financeiro/nfce/sample.tsx');
    const sampleContent = await fs.readFile(sampleFile, 'utf-8');
    const index = await (0, indexer_1.buildNamespaceIndex)(workspaceRoot, projectConfig, gateway);
    const target = "tNfce('data')";
    const targetOffset = sampleContent.indexOf(target) + target.indexOf('data') + 1;
    const detected = (0, parser_1.detectTranslationAtPosition)(sampleContent, targetOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(detected);
    strict_1.default.equal(detected.namespace, 'nfce');
    strict_1.default.equal(detected.key, 'data');
    const resolved = await (0, resolver_1.resolveTranslationLocation)(index, 'nfce', 'data', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(resolved.best);
    strict_1.default.ok(resolved.best?.filePath.endsWith(path.join('financeiro', 'nfce', 'pt-BR.ts')));
    const inlineTarget = "t('componentes:descricao')";
    const inlineOffset = sampleContent.indexOf(inlineTarget) + inlineTarget.indexOf('descricao') + 1;
    const inlineDetected = (0, parser_1.detectTranslationAtPosition)(sampleContent, inlineOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(inlineDetected);
    strict_1.default.equal(inlineDetected.namespace, 'componentes');
    strict_1.default.equal(inlineDetected.key, 'descricao');
    const namespaceTarget = "useTranslation('nfce')";
    const namespaceOffset = sampleContent.indexOf(namespaceTarget) + namespaceTarget.indexOf('nfce') + 1;
    const namespaceDetected = (0, parser_1.detectI18nReferenceAtPosition)(sampleContent, namespaceOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(namespaceDetected);
    strict_1.default.equal(namespaceDetected?.kind, 'namespace');
    strict_1.default.equal(namespaceDetected?.namespace, 'nfce');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/pt-BR'), { recursive: true });
    const localeFirstFile = path.join(workspaceRoot, 'src/i18n/locales/pt-BR/loja.ts');
    await fs.writeFile(localeFirstFile, "export const ptBR = { nfceAtivacaoInicioAcaoIniciar: 'Iniciar' };", 'utf-8');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/loja/nfce'), { recursive: true });
    const nestedLocaleLastFile = path.join(workspaceRoot, 'src/i18n/locales/loja/nfce/en-US.ts');
    await fs.writeFile(nestedLocaleLastFile, "export const enUS = { nfceComumTituloPlural: 'NFC-e' };", 'utf-8');
    const indexWithLocaleFirst = await (0, indexer_1.buildNamespaceIndex)(workspaceRoot, projectConfig, gateway);
    strict_1.default.ok(indexWithLocaleFirst.loja);
    strict_1.default.ok(indexWithLocaleFirst.loja['pt-BR'].some(filePath => filePath.endsWith(path.join('pt-BR', 'loja.ts'))));
    strict_1.default.ok(indexWithLocaleFirst.loja['en-US'].some(filePath => filePath.endsWith(path.join('loja', 'nfce', 'en-US.ts'))));
};
void run();
