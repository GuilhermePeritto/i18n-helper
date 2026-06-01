import * as path from 'path';
import {
    CancellationToken,
    Definition,
    DefinitionProvider,
    Location,
    Position,
    ProviderResult,
    TextDocument,
    Uri,
    window,
    workspace,
} from 'vscode';
import { getExtensionSettings, readProjectConfig } from '../core/config';
import { buildNamespaceIndex, type INamespaceIndex } from '../core/indexer';
import { detectI18nReferenceAtPosition } from '../core/parser';
import { buildCandidates, resolveTranslationLocation } from '../core/resolver';
import { pickCandidate } from '../ui/quickPick';
import type { ILocaleCandidate, IProjectI18nConfig, IWorkspaceFileGateway, TSupportedLocale } from '../types/interfaces';
import type { IDetectedTranslation, TTranslationValidationResult } from '../types/interfaces';

const extensionLabel = 'i18n Toolkit';

const workspaceGateway: IWorkspaceFileGateway = {
    readFile: async (absolutePath: string): Promise<string> => {
        const bytes = await workspace.fs.readFile(Uri.file(absolutePath));
        return Buffer.from(bytes).toString('utf-8');
    },
    fileExists: async (absolutePath: string): Promise<boolean> => {
        try {
            await workspace.fs.stat(Uri.file(absolutePath));
            return true;
        } catch {
            return false;
        }
    },
    globFiles: async (relativePattern: string): Promise<string[]> => {
        const uris = await workspace.findFiles(relativePattern);
        return uris.map(item => item.fsPath);
    },
};

const buildLocaleSearchOrder = (preferredLocale: TSupportedLocale, supportedLocales: TSupportedLocale[]): TSupportedLocale[] => {
    const uniqueSupported = supportedLocales.filter((locale, index) => supportedLocales.indexOf(locale) === index);
    const filtered = uniqueSupported.filter(locale => locale !== preferredLocale);
    return [preferredLocale, ...filtered];
};

const showExtensionWarning = (message: string): void => {
    void window.showWarningMessage(`${extensionLabel}: ${message}`);
};

const showExtensionError = (message: string, error: unknown): void => {
    const details = error instanceof Error ? error.message : 'Erro desconhecido';
    void window.showErrorMessage(`${extensionLabel}: ${message}. Detalhes: ${details}.`);
};

interface INamespaceIndexCacheEntry {
    signature: string;
    expiresAt: number;
    value: INamespaceIndex;
}

const namespaceIndexCache = new Map<string, INamespaceIndexCacheEntry>();
const namespaceIndexCacheTtlMs = 15000;

const getProjectConfigSignature = (projectConfig: IProjectI18nConfig): string =>
    JSON.stringify({
        localesRoot: projectConfig.localesRoot,
        localesIndexFile: projectConfig.localesIndexFile,
        supportedLocales: projectConfig.supportedLocales,
    });

const getCachedNamespaceIndex = async (
    workspaceRoot: string,
    projectConfig: IProjectI18nConfig,
): Promise<INamespaceIndex> => {
    const signature = getProjectConfigSignature(projectConfig);
    const cacheEntry = namespaceIndexCache.get(workspaceRoot);
    if (cacheEntry && cacheEntry.signature === signature && cacheEntry.expiresAt > Date.now()) {
        return cacheEntry.value;
    }

    const value = await buildNamespaceIndex(workspaceRoot, projectConfig, workspaceGateway);
    namespaceIndexCache.set(workspaceRoot, {
        signature: signature,
        expiresAt: Date.now() + namespaceIndexCacheTtlMs,
        value: value,
    });

    return value;
};

const resolveFirstLocaleCandidates = (
    localeSearchOrder: TSupportedLocale[],
    namespaceIndex: INamespaceIndex,
    namespace: string,
    documentPath: string,
): ILocaleCandidate[] => {
    for (const locale of localeSearchOrder) {
        const localeCandidates = buildCandidates(namespaceIndex, namespace, locale, documentPath);
        if (localeCandidates.length > 0) {
            return localeCandidates;
        }
    }

    return [];
};

const resolveTiedCandidatePath = async (
    candidates: ILocaleCandidate[],
    fallbackToQuickPick: boolean,
): Promise<string | null> => {
    const topScore = candidates[0]?.score;
    if (topScore === undefined) {
        return null;
    }

    const ties = candidates.filter(candidate => candidate.score === topScore);
    if (ties.length <= 1 || !fallbackToQuickPick) {
        return candidates[0].filePath;
    }

    const picked = await pickCandidate(ties);
    return picked ? picked.filePath : null;
};

interface ITranslationValidationContext {
    sourceFilePath: string;
    namespaceIndex: INamespaceIndex;
    projectConfig: IProjectI18nConfig;
    preferredLocale: TSupportedLocale;
}

const hasTranslationInAnyLocale = async (
    detected: IDetectedTranslation,
    context: ITranslationValidationContext,
): Promise<boolean> => {
    const namespacesToCheck = detected.namespaces ?? [detected.namespace];
    const localeSearchOrder = buildLocaleSearchOrder(context.preferredLocale, context.projectConfig.supportedLocales);

    for (const ns of namespacesToCheck) {
        for (const locale of localeSearchOrder) {
            const localeResolution = await resolveTranslationLocation(
                context.namespaceIndex,
                ns,
                detected.key,
                locale,
                context.sourceFilePath,
                async (filePath: string) => workspaceGateway.readFile(filePath),
            );

            if (localeResolution.best) {
                return true;
            }
        }
    }

    return false;
};

export const validateTranslationReference = async (
    detected: IDetectedTranslation,
    context: ITranslationValidationContext,
): Promise<TTranslationValidationResult> => {
    const found = await hasTranslationInAnyLocale(detected, context);
    if (found) {
        return { found: true };
    }

    return {
        found: false,
        namespace: detected.namespace,
        key: detected.key,
        keyRangeStart: detected.keyRangeStart,
        keyRangeEnd: detected.keyRangeEnd,
    };
};

export const loadI18nValidationContext = async (
    workspaceRoot: string,
    sourceFilePath: string,
): Promise<ITranslationValidationContext> => {
    const settings = getExtensionSettings();
    const projectConfig = await readProjectConfig(workspaceRoot, settings);
    const namespaceIndex = await getCachedNamespaceIndex(workspaceRoot, projectConfig);

    return {
        sourceFilePath: sourceFilePath,
        namespaceIndex: namespaceIndex,
        projectConfig: projectConfig,
        preferredLocale: settings.preferredLocale,
    };
};

export class I18nDefinitionProvider implements DefinitionProvider {
    async provideDefinition(
        document: TextDocument,
        position: Position,
        _token: CancellationToken,
    ): Promise<Definition | null> {
        try {
            const workspaceFolder = workspace.getWorkspaceFolder(document.uri);
            if (!workspaceFolder) {
                return null;
            }

            const workspaceRoot = workspaceFolder.uri.fsPath;
            const sourceText = document.getText();
            const offset = document.offsetAt(position);
            const settings = getExtensionSettings();
            const projectConfig = await readProjectConfig(workspaceRoot, settings);
            const detected = detectI18nReferenceAtPosition(sourceText, offset, projectConfig.defaultNamespace);
            if (!detected) {
                return null;
            }

            const namespaceIndex = await getCachedNamespaceIndex(workspaceRoot, projectConfig);
            const localeSearchOrder = buildLocaleSearchOrder(settings.preferredLocale, projectConfig.supportedLocales);
            if (detected.kind === 'namespace') {
                const candidates = resolveFirstLocaleCandidates(localeSearchOrder, namespaceIndex, detected.namespace, document.uri.fsPath);

                if (!candidates.length) {
                    const configPath = path.join(workspaceRoot, settings.configFile);
                    showExtensionWarning(
                        `não foi possível resolver o namespace "${detected.namespace}" nesta extensão. Verifique o arquivo ${configPath}.`,
                    );
                    return null;
                }

                const targetPath = await resolveTiedCandidatePath(candidates, settings.fallbackToQuickPick);
                if (!targetPath) {
                    return null;
                }

                return new Location(Uri.file(targetPath), new Position(0, 0));
            }

            let resolution = null;
            for (const locale of localeSearchOrder) {
                const localeResolution = await resolveTranslationLocation(
                    namespaceIndex,
                    detected.namespace,
                    detected.key,
                    locale,
                    document.uri.fsPath,
                    async (filePath: string) => workspaceGateway.readFile(filePath),
                );
                if (localeResolution.best) {
                    resolution = localeResolution;
                    break;
                }
            }

            if (resolution && resolution.best) {
                const topScore = resolution.candidates[0] ? resolution.candidates[0].score : -1;
                const ties = resolution.candidates.filter(candidate => candidate.score === topScore);

                if (ties.length > 1 && settings.fallbackToQuickPick) {
                    const picked = await pickCandidate(ties);
                    if (!picked) {
                        return null;
                    }
                    const content = await workspaceGateway.readFile(picked.filePath);
                    const fallbackMatch = content.indexOf(detected.key);
                    if (fallbackMatch < 0) {
                        return null;
                    }
                    const textBefore = content.slice(0, fallbackMatch);
                    const lines = textBefore.split('\n');
                    const line = lines.length - 1;
                    const column = lines[lines.length - 1].length;
                    return new Location(Uri.file(picked.filePath), new Position(line, column));
                }

                return new Location(Uri.file(resolution.best.filePath), new Position(resolution.best.line, resolution.best.column));
            }

            const configPath = path.join(workspaceRoot, settings.configFile);
            showExtensionWarning(
                `não foi possível resolver "${detected.namespace}:${detected.key}" nesta extensão. Verifique o arquivo ${configPath}.`,
            );
            return null;
        } catch (error) {
            showExtensionError('erro ao resolver definição', error);
            return null;
        }
    }
}
