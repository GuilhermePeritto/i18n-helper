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
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveTranslationLocation = exports.buildCandidates = void 0;
const path = __importStar(require("path"));
const getSegments = (value) => value
    .split(/[\\/]/)
    .map(item => item.trim())
    .filter(Boolean);
const scoreByContext = (activeFilePath, localeFilePath) => {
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
const scoreByNamespaceFit = (namespace, locale, localeFilePath) => {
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
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PLURAL_SUFFIXES = ['_one', '_other', '_zero', '_two', '_few', '_many'];
const sortCandidates = (a, b) => {
    if (b.score !== a.score) {
        return b.score - a.score;
    }
    if (a.labelValue.length !== b.labelValue.length) {
        return a.labelValue.length - b.labelValue.length;
    }
    return a.labelValue.localeCompare(b.labelValue);
};
const findKeyPositionExact = (sourceText, keyPath) => {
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
const findKeyPosition = (sourceText, keyPath) => {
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
const buildCandidates = (namespaceIndex, namespace, locale, activeFilePath) => {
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
exports.buildCandidates = buildCandidates;
const resolveTranslationLocation = async (namespaceIndex, namespace, key, locale, activeFilePath, readFile) => {
    const rankedCandidates = (0, exports.buildCandidates)(namespaceIndex, namespace, locale, activeFilePath);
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
exports.resolveTranslationLocation = resolveTranslationLocation;
