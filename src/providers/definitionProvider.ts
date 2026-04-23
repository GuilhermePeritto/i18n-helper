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

export class I18nDefinitionProvider implements DefinitionProvider {
    async provideDefinition(
        document: TextDocument,
        position: Position,
        _token: CancellationToken,
    ): Promise<Definition | null> {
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
            let candidates: ILocaleCandidate[] = [];
            for (const locale of localeSearchOrder) {
                const localeCandidates = buildCandidates(namespaceIndex, detected.namespace, locale, document.uri.fsPath).sort(
                    (a, b) => b.score - a.score,
                );
                if (localeCandidates.length > 0) {
                    candidates = localeCandidates;
                    break;
                }
            }

            if (!candidates.length) {
                const configPath = path.join(workspaceRoot, settings.configFile);
                void window.showWarningMessage(
                    `i18n Helper: não foi possível resolver namespace "${detected.namespace}". Verifique ${configPath}.`,
                );
                return null;
            }

            const topScore = candidates[0].score;
            const ties = candidates.filter(candidate => candidate.score === topScore);
            let targetPath = candidates[0].filePath;
            if (ties.length > 1 && settings.fallbackToQuickPick) {
                const picked = await pickCandidate(ties);
                if (!picked) {
                    return null;
                }
                targetPath = picked.filePath;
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
        void window.showWarningMessage(`i18n Helper: não foi possível resolver "${detected.namespace}:${detected.key}". Verifique ${configPath}.`);
        return null;
    }
}
