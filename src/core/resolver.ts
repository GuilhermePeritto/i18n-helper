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

const scoreByNamespaceFit = (namespace: string, locale: TSupportedLocale, localeFilePath: string): number => {
    const segments = getSegments(localeFilePath);
    if (!segments.length) {
        return 0;
    }

    const fileName = segments[segments.length - 1] || '';
    const fileNameWithoutExt = fileName.replace(/\.[^.]+$/, '');
    const parentDir = segments[segments.length - 2] || '';

    let score = 0;

    if (parentDir === namespace && fileNameWithoutExt === locale) {
        score += 1000;
    }

    if (parentDir === locale && fileNameWithoutExt === namespace) {
        score += 1000;
    }

    if (segments.includes(namespace)) {
        score += 100;
    }

    score -= segments.length;
    return score;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PLURAL_SUFFIXES = ['_one', '_other', '_zero', '_two', '_few', '_many'];

const sortCandidates = (a: ILocaleCandidate, b: ILocaleCandidate): number => {
    if (b.score !== a.score) {
        return b.score - a.score;
    }

    if (a.labelValue.length !== b.labelValue.length) {
        return a.labelValue.length - b.labelValue.length;
    }

    return a.labelValue.localeCompare(b.labelValue);
};

const findKeyPositionExact = (sourceText: string, keyPath: string): { line: number; column: number } | null => {
    const safeKeyPath = escapeRegExp(keyPath);
    const keyPattern = safeKeyPath.split('\\.').join('\\s*[:.]\\s*');
    const regex = new RegExp(`['"]${safeKeyPath}['"]\\s*:|\\b${keyPattern}\\b\\s*:`);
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

const findKeyPosition = (sourceText: string, keyPath: string): { line: number; column: number } | null => {
    const direct = findKeyPositionExact(sourceText, keyPath);
    if (direct) {
        return direct;
    }
    for (const suffix of PLURAL_SUFFIXES) {
        const plural = findKeyPositionExact(sourceText, keyPath + suffix);
        if (plural) {
            return plural;
        }
    }
    return null;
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

    const localeFiles = indexEntry[locale] || [];

    return localeFiles
        .map(filePath => ({
            filePath: filePath,
            locale: locale,
            namespace: namespace,
            score: scoreByContext(activeFilePath, filePath) + scoreByNamespaceFit(namespace, locale, filePath),
            labelValue: path.relative(path.dirname(activeFilePath), filePath),
        }))
        .sort(sortCandidates);
};

export const resolveTranslationLocation = async (
    namespaceIndex: INamespaceIndex,
    namespace: string,
    key: string,
    locale: TSupportedLocale,
    activeFilePath: string,
    readFile: (filePath: string) => Promise<string>,
): Promise<{ best: IResolvedTranslationLocation | null; candidates: ILocaleCandidate[] }> => {
    const rankedCandidates = buildCandidates(namespaceIndex, namespace, locale, activeFilePath);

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
