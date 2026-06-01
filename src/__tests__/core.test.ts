import * as fs from 'fs/promises';
import * as path from 'path';
import assert from 'node:assert/strict';
import { buildNamespaceIndex } from '../core/indexer';
import { detectAllTranslations, detectI18nReferenceAtPosition, detectTranslationAtPosition } from '../core/parser';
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
    supportedLocales: ['pt-BR', 'en-US', 'es-ES'],
    moduleRoots: ['src/modules', 'src/components', 'src/hooks'],
    namespaceResolution: {
        strategy: 'resourcesIndexFirst',
        fallbackToFilesystem: true,
    },
};

const run = async (): Promise<void> => {
    const sampleFile = path.join(workspaceRoot, 'src/modules/domain/feature/sample.tsx');
    const sampleContent = await fs.readFile(sampleFile, 'utf-8');
    const index = await buildNamespaceIndex(workspaceRoot, projectConfig, gateway);

    const target = "tFeature('date')";
    const targetOffset = sampleContent.indexOf(target) + target.indexOf('date') + 1;
    const detected = detectTranslationAtPosition(sampleContent, targetOffset, projectConfig.defaultNamespace);
    assert.ok(detected);
    assert.equal(detected.namespace, 'feature');
    assert.equal(detected.key, 'date');

    const resolved = await resolveTranslationLocation(
        index,
        'feature',
        'date',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );

    assert.ok(resolved.best);
    assert.ok(resolved.best?.filePath.endsWith(path.join('domain', 'feature', 'pt-BR.ts')));

    const resolvedEs = await resolveTranslationLocation(
        index,
        'feature',
        'date',
        'es-ES',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );
    assert.ok(resolvedEs.best);
    assert.ok(resolvedEs.best?.filePath.endsWith(path.join('domain', 'feature', 'es-ES.ts')));

    const inlineTarget = "t('common:description')";
    const inlineOffset = sampleContent.indexOf(inlineTarget) + inlineTarget.indexOf('description') + 1;
    const inlineDetected = detectTranslationAtPosition(sampleContent, inlineOffset, projectConfig.defaultNamespace);
    assert.ok(inlineDetected);
    assert.equal(inlineDetected.namespace, 'common');
    assert.equal(inlineDetected.key, 'description');

    const detectedTranslations = detectAllTranslations(sampleContent, projectConfig.defaultNamespace);
    assert.ok(detectedTranslations.some(item => item.namespace === 'feature' && item.key === 'date'));
    assert.ok(detectedTranslations.some(item => item.namespace === 'feature' && item.key === 'missing.key'));
    assert.ok(detectedTranslations.some(item => item.namespace === 'common' && item.key === 'description'));

    // array namespace: useTranslation(['feature', 'common']) should expose all namespaces
    const multiNsItem = detectedTranslations.find(item => item.key === 'description' && item.namespaces !== undefined);
    assert.ok(multiNsItem, 'should detect array namespace binding');
    assert.deepEqual(multiNsItem?.namespaces, ['feature', 'common']);

    // pluralization: tFeature('pluralKey', { count: 1 }) — file has pluralKey_one / pluralKey_other
    const pluralResolved = await resolveTranslationLocation(
        index,
        'feature',
        'pluralKey',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );
    assert.ok(pluralResolved.best, 'should find pluralKey via _one/_other suffix');

    // spread pattern: key in global/sub/pt-BR.ts resolved via namespace 'global'
    const spreadResolved = await resolveTranslationLocation(
        index,
        'global',
        'spreadKey',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );
    assert.ok(spreadResolved.best, 'should find spreadKey inside global namespace sub-file');

    // parent namespace from filesystem scan: 'domain' gets domain/feature/pt-BR.ts via scan
    const parentNsResolved = await resolveTranslationLocation(
        index,
        'domain',
        'date',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );
    assert.ok(parentNsResolved.best, 'filesystem scan should add sub-files to parent namespace');

    const missingResolution = await resolveTranslationLocation(
        index,
        'feature',
        'missing.key',
        'pt-BR',
        sampleFile,
        async filePath => gateway.readFile(filePath),
    );
    assert.equal(missingResolution.best, null);

    const namespaceTarget = "useTranslation('feature')";
    const namespaceOffset = sampleContent.indexOf(namespaceTarget) + namespaceTarget.indexOf('feature') + 1;
    const namespaceDetected = detectI18nReferenceAtPosition(sampleContent, namespaceOffset, projectConfig.defaultNamespace);
    assert.ok(namespaceDetected);
    assert.equal(namespaceDetected?.kind, 'namespace');
    assert.equal(namespaceDetected?.namespace, 'feature');

    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/pt-BR'), { recursive: true });
    const localeFirstFile = path.join(workspaceRoot, 'src/i18n/locales/pt-BR/app.ts');
    await fs.writeFile(localeFirstFile, "export const ptBR = { featureActionStart: 'Iniciar' };", 'utf-8');
    await fs.mkdir(path.join(workspaceRoot, 'src/i18n/locales/app/feature'), { recursive: true });
    const nestedLocaleLastFile = path.join(workspaceRoot, 'src/i18n/locales/app/feature/es-ES.ts');
    await fs.writeFile(nestedLocaleLastFile, "export const esES = { featureTitlePlural: 'Funciones' };", 'utf-8');
    const indexWithLocaleFirst = await buildNamespaceIndex(workspaceRoot, projectConfig, gateway);
    assert.ok(indexWithLocaleFirst.app);
    assert.ok(indexWithLocaleFirst.app['pt-BR'].some(filePath => filePath.endsWith(path.join('pt-BR', 'app.ts'))));
    assert.ok(indexWithLocaleFirst.app['es-ES'].some(filePath => filePath.endsWith(path.join('app', 'feature', 'es-ES.ts'))));
};

void run();
