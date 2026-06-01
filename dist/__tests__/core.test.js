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
    supportedLocales: ['pt-BR', 'en-US', 'es-ES'],
    moduleRoots: ['src/modules', 'src/components', 'src/hooks'],
    namespaceResolution: {
        strategy: 'resourcesIndexFirst',
        fallbackToFilesystem: true,
    },
};
const run = async () => {
    const sampleFile = path.join(workspaceRoot, 'src/modules/domain/feature/sample.tsx');
    const sampleContent = await fs.readFile(sampleFile, 'utf-8');
    const index = await (0, indexer_1.buildNamespaceIndex)(workspaceRoot, projectConfig, gateway);
    const target = "tFeature('date')";
    const targetOffset = sampleContent.indexOf(target) + target.indexOf('date') + 1;
    const detected = (0, parser_1.detectTranslationAtPosition)(sampleContent, targetOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(detected);
    strict_1.default.equal(detected.namespace, 'feature');
    strict_1.default.equal(detected.key, 'date');
    const resolved = await (0, resolver_1.resolveTranslationLocation)(index, 'feature', 'date', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(resolved.best);
    strict_1.default.ok(resolved.best?.filePath.endsWith(path.join('domain', 'feature', 'pt-BR.ts')));
    const resolvedEs = await (0, resolver_1.resolveTranslationLocation)(index, 'feature', 'date', 'es-ES', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(resolvedEs.best);
    strict_1.default.ok(resolvedEs.best?.filePath.endsWith(path.join('domain', 'feature', 'es-ES.ts')));
    const inlineTarget = "t('common:description')";
    const inlineOffset = sampleContent.indexOf(inlineTarget) + inlineTarget.indexOf('description') + 1;
    const inlineDetected = (0, parser_1.detectTranslationAtPosition)(sampleContent, inlineOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(inlineDetected);
    strict_1.default.equal(inlineDetected.namespace, 'common');
    strict_1.default.equal(inlineDetected.key, 'description');
    const detectedTranslations = (0, parser_1.detectAllTranslations)(sampleContent, projectConfig.defaultNamespace);
    strict_1.default.ok(detectedTranslations.some(item => item.namespace === 'feature' && item.key === 'date'));
    strict_1.default.ok(detectedTranslations.some(item => item.namespace === 'feature' && item.key === 'missing.key'));
    strict_1.default.ok(detectedTranslations.some(item => item.namespace === 'common' && item.key === 'description'));
    // array namespace: useTranslation(['feature', 'common']) should expose all namespaces
    const multiNsItem = detectedTranslations.find(item => item.key === 'description' && item.namespaces !== undefined);
    strict_1.default.ok(multiNsItem, 'should detect array namespace binding');
    strict_1.default.deepEqual(multiNsItem?.namespaces, ['feature', 'common']);
    // pluralization: tFeature('pluralKey', { count: 1 }) — file has pluralKey_one / pluralKey_other
    const pluralResolved = await (0, resolver_1.resolveTranslationLocation)(index, 'feature', 'pluralKey', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(pluralResolved.best, 'should find pluralKey via _one/_other suffix');
    // spread pattern: key in global/sub/pt-BR.ts resolved via namespace 'global'
    const spreadResolved = await (0, resolver_1.resolveTranslationLocation)(index, 'global', 'spreadKey', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(spreadResolved.best, 'should find spreadKey inside global namespace sub-file');
    // parent namespace from filesystem scan: 'domain' gets domain/feature/pt-BR.ts via scan
    const parentNsResolved = await (0, resolver_1.resolveTranslationLocation)(index, 'domain', 'date', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.ok(parentNsResolved.best, 'filesystem scan should add sub-files to parent namespace');
    const missingResolution = await (0, resolver_1.resolveTranslationLocation)(index, 'feature', 'missing.key', 'pt-BR', sampleFile, async (filePath) => gateway.readFile(filePath));
    strict_1.default.equal(missingResolution.best, null);
    const namespaceTarget = "useTranslation('feature')";
    const namespaceOffset = sampleContent.indexOf(namespaceTarget) + namespaceTarget.indexOf('feature') + 1;
    const namespaceDetected = (0, parser_1.detectI18nReferenceAtPosition)(sampleContent, namespaceOffset, projectConfig.defaultNamespace);
    strict_1.default.ok(namespaceDetected);
    strict_1.default.equal(namespaceDetected?.kind, 'namespace');
    strict_1.default.equal(namespaceDetected?.namespace, 'feature');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/pt-BR'), { recursive: true });
    const localeFirstFile = path.join(workspaceRoot, 'src/i18n/locales/pt-BR/app.ts');
    await fs.writeFile(localeFirstFile, "export const ptBR = { featureActionStart: 'Iniciar' };", 'utf-8');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/app/feature'), { recursive: true });
    const nestedLocaleLastFile = path.join(workspaceRoot, 'src/i18n/locales/app/feature/es-ES.ts');
    await fs.writeFile(nestedLocaleLastFile, "export const esES = { featureTitlePlural: 'Funciones' };", 'utf-8');
    const indexWithLocaleFirst = await (0, indexer_1.buildNamespaceIndex)(workspaceRoot, projectConfig, gateway);
    strict_1.default.ok(indexWithLocaleFirst.app);
    strict_1.default.ok(indexWithLocaleFirst.app['pt-BR'].some(filePath => filePath.endsWith(path.join('pt-BR', 'app.ts'))));
    strict_1.default.ok(indexWithLocaleFirst.app['es-ES'].some(filePath => filePath.endsWith(path.join('app', 'feature', 'es-ES.ts'))));
};
void run();
