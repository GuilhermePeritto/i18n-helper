import * as fs from 'fs/promises';
import * as path from 'path';
import assert from 'node:assert/strict';
import { buildNamespaceIndex } from '../core/indexer';
import { detectI18nReferenceAtPosition, detectTranslationAtPosition } from '../core/parser';
import { resolveTranslationLocation } from '../core/resolver';
import type { IProjectI18nConfig, IWorkspaceFileGateway } from '../types/interfaces';

const workspaceRoot = path.resolve(__dirname, '../../src/__tests__/fixtures');

const gateway: IWorkspaceFileGateway = {
    readFile: async (absolutePath: string): Promise<string> => fs.readFile(absolutePath, 'utf-8'),
    fileExists: async (absolutePath: string): Promise<boolean> => {
        try {
            await fs.stat(absolutePath);
            return true;
        } catch {
            return false;
        }
    },
    globFiles: async (_relativePattern: string): Promise<string[]> => {
        const root = path.join(workspaceRoot, 'src/i18n/locales');
        const results: string[] = [];
        const walk = async (dirPath: string): Promise<void> => {
            const entries = await fs.readdir(dirPath, { withFileTypes: true });
            for (const entry of entries) {
                const fullPath = path.join(dirPath, entry.name);
                if (entry.isDirectory()) {
                    await walk(fullPath);
                } else if (entry.name.endsWith('.ts')) {
                    results.push(fullPath);
                }
            }
        };
        await walk(root);
        return results;
    },
};

const projectConfig: IProjectI18nConfig = {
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

const run = async (): Promise<void> => {
    const sampleFile = path.join(workspaceRoot, 'src/modules/financeiro/nfce/sample.tsx');
    const sampleContent = await fs.readFile(sampleFile, 'utf-8');
    const index = await buildNamespaceIndex(workspaceRoot, projectConfig, gateway);

    const target = "tNfce('data')";
    const targetOffset = sampleContent.indexOf(target) + target.indexOf('data') + 1;
    const detected = detectTranslationAtPosition(sampleContent, targetOffset, projectConfig.defaultNamespace);
    assert.ok(detected);
    assert.equal(detected.namespace, 'nfce');
    assert.equal(detected.key, 'data');

    const resolved = await resolveTranslationLocation(
        index,
        'nfce',
        'data',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );

    assert.ok(resolved.best);
    assert.ok(resolved.best?.filePath.endsWith(path.join('financeiro', 'nfce', 'pt-BR.ts')));

    const inlineTarget = "t('componentes:descricao')";
    const inlineOffset = sampleContent.indexOf(inlineTarget) + inlineTarget.indexOf('descricao') + 1;
    const inlineDetected = detectTranslationAtPosition(sampleContent, inlineOffset, projectConfig.defaultNamespace);
    assert.ok(inlineDetected);
    assert.equal(inlineDetected.namespace, 'componentes');
    assert.equal(inlineDetected.key, 'descricao');

    const namespaceTarget = "useTranslation('nfce')";
    const namespaceOffset = sampleContent.indexOf(namespaceTarget) + namespaceTarget.indexOf('nfce') + 1;
    const namespaceDetected = detectI18nReferenceAtPosition(sampleContent, namespaceOffset, projectConfig.defaultNamespace);
    assert.ok(namespaceDetected);
    assert.equal(namespaceDetected?.kind, 'namespace');
    assert.equal(namespaceDetected?.namespace, 'nfce');

    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/pt-BR'), { recursive: true });
    const localeFirstFile = path.join(workspaceRoot, 'src/i18n/locales/pt-BR/loja.ts');
    await fs.writeFile(localeFirstFile, "export const ptBR = { nfceAtivacaoInicioAcaoIniciar: 'Iniciar' };", 'utf-8');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/loja/nfce'), { recursive: true });
    const nestedLocaleLastFile = path.join(workspaceRoot, 'src/i18n/locales/loja/nfce/en-US.ts');
    await fs.writeFile(nestedLocaleLastFile, "export const enUS = { nfceComumTituloPlural: 'NFC-e' };", 'utf-8');
    const indexWithLocaleFirst = await buildNamespaceIndex(workspaceRoot, projectConfig, gateway);
    assert.ok(indexWithLocaleFirst.loja);
    assert.ok(indexWithLocaleFirst.loja['pt-BR'].some(filePath => filePath.endsWith(path.join('pt-BR', 'loja.ts'))));
    assert.ok(indexWithLocaleFirst.loja['en-US'].some(filePath => filePath.endsWith(path.join('loja', 'nfce', 'en-US.ts'))));
};

void run();
