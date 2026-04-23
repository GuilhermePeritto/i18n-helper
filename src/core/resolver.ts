import * as path from 'path';
import type { INamespaceIndex } from './indexer';
import type { ILocaleCandidate, IResolvedTranslationLocation, TSupportedLocale } from '../types/interfaces';

const getSegments = (value: string): string[] =>
    value
        .split(/[\\/]/)
        .map(item => item.trim())
        .filter(Boolean);

const scoreByContext = (activeFilePath: string, localeFilePath: string): number => {
    const activeSegments = getSegments(activeFilePath);
    const localeSegments = getSegments(localeFilePath);
    let score = 0;

    for (let i = 0; i < activeSegments.length; i += 1) {
        const activeSegment = activeSegments[i];
        const localeIndex = localeSegments.lastIndexOf(activeSegment);
        if (localeIndex >= 0) {
            const activeWeight = i + 1;
            const localeWeight = localeIndex + 1;
            score += activeWeight * localeWeight;
        }
    }

    return score;
};

const findKeyPosition = (sourceText: string, keyPath: string): { line: number; column: number } | null => {
    const keyPattern = keyPath.split('.').join('\\s*[:.]\\s*');
    const regex = new RegExp(`['"]${keyPath}['"]\\s*:|\\b${keyPattern}\\b\\s*:`);
    const match = regex.exec(sourceText);
    if (!match) {
        return null;
    }
    const prefix = sourceText.slice(0, match.index);
    const lines = prefix.split('\n');
    return {
        line: lines.length - 1,
        column: lines[lines.length - 1].length,
    };
};

export const buildCandidates = (
    namespaceIndex: INamespaceIndex,
    namespace: string,
    locale: TSupportedLocale,
    activeFilePath: string,
): ILocaleCandidate[] => {
    const indexEntry = namespaceIndex[namespace];
    if (!indexEntry) {
        return [];
    }

    return indexEntry[locale].map(filePath => ({
        filePath: filePath,
        locale: locale,
        namespace: namespace,
        score: scoreByContext(activeFilePath, filePath),
        labelValue: path.relative(path.dirname(activeFilePath), filePath),
    }));
};

export const resolveTranslationLocation = async (
    namespaceIndex: INamespaceIndex,
    namespace: string,
    key: string,
    locale: TSupportedLocale,
    activeFilePath: string,
    readFile: (filePath: string) => Promise<string>,
): Promise<{ best: IResolvedTranslationLocation | null; candidates: ILocaleCandidate[] }> => {
    const rankedCandidates = buildCandidates(namespaceIndex, namespace, locale, activeFilePath).sort(
        (a, b) => b.score - a.score,
    );

    for (const candidate of rankedCandidates) {
        const content = await readFile(candidate.filePath);
        const position = findKeyPosition(content, key);
        if (position) {
            return {
                best: {
                    filePath: candidate.filePath,
                    line: position.line,
                    column: position.column,
                    locale: locale,
                    namespace: namespace,
                },
                candidates: rankedCandidates,
            };
        }
    }

    return {
        best: null,
        candidates: rankedCandidates,
    };
};
