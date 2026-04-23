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
exports.I18nDefinitionProvider = void 0;
const path = __importStar(require("path"));
const vscode_1 = require("vscode");
const config_1 = require("../core/config");
const indexer_1 = require("../core/indexer");
const parser_1 = require("../core/parser");
const resolver_1 = require("../core/resolver");
const quickPick_1 = require("../ui/quickPick");
const workspaceGateway = {
    readFile: async (absolutePath) => {
        const bytes = await vscode_1.workspace.fs.readFile(vscode_1.Uri.file(absolutePath));
        return Buffer.from(bytes).toString('utf-8');
    },
    fileExists: async (absolutePath) => {
        try {
            await vscode_1.workspace.fs.stat(vscode_1.Uri.file(absolutePath));
            return true;
        }
        catch {
            return false;
        }
    },
    globFiles: async (relativePattern) => {
        const uris = await vscode_1.workspace.findFiles(relativePattern);
        return uris.map(item => item.fsPath);
    },
};
const buildLocaleSearchOrder = (preferredLocale, supportedLocales) => {
    const uniqueSupported = supportedLocales.filter((locale, index) => supportedLocales.indexOf(locale) === index);
    const filtered = uniqueSupported.filter(locale => locale !== preferredLocale);
    return [preferredLocale, ...filtered];
};
const namespaceIndexCache = new Map();
const namespaceIndexCacheTtlMs = 15000;
const getProjectConfigSignature = (projectConfig) => JSON.stringify({
    localesRoot: projectConfig.localesRoot,
    localesIndexFile: projectConfig.localesIndexFile,
    supportedLocales: projectConfig.supportedLocales,
});
const getCachedNamespaceIndex = async (workspaceRoot, projectConfig) => {
    const signature = getProjectConfigSignature(projectConfig);
    const cacheEntry = namespaceIndexCache.get(workspaceRoot);
    if (cacheEntry && cacheEntry.signature === signature && cacheEntry.expiresAt > Date.now()) {
        return cacheEntry.value;
    }
    const value = await (0, indexer_1.buildNamespaceIndex)(workspaceRoot, projectConfig, workspaceGateway);
    namespaceIndexCache.set(workspaceRoot, {
        signature: signature,
        expiresAt: Date.now() + namespaceIndexCacheTtlMs,
        value: value,
    });
    return value;
};
class I18nDefinitionProvider {
    async provideDefinition(document, position, _token) {
        const workspaceFolder = vscode_1.workspace.getWorkspaceFolder(document.uri);
        if (!workspaceFolder) {
            return null;
        }
        const workspaceRoot = workspaceFolder.uri.fsPath;
        const sourceText = document.getText();
        const offset = document.offsetAt(position);
        const settings = (0, config_1.getExtensionSettings)();
        const projectConfig = await (0, config_1.readProjectConfig)(workspaceRoot, settings);
        const detected = (0, parser_1.detectI18nReferenceAtPosition)(sourceText, offset, projectConfig.defaultNamespace);
        if (!detected) {
            return null;
        }
        const namespaceIndex = await getCachedNamespaceIndex(workspaceRoot, projectConfig);
        const localeSearchOrder = buildLocaleSearchOrder(settings.preferredLocale, projectConfig.supportedLocales);
        if (detected.kind === 'namespace') {
            let candidates = [];
            for (const locale of localeSearchOrder) {
                const localeCandidates = (0, resolver_1.buildCandidates)(namespaceIndex, detected.namespace, locale, document.uri.fsPath).sort((a, b) => b.score - a.score);
                if (localeCandidates.length > 0) {
                    candidates = localeCandidates;
                    break;
                }
            }
            if (!candidates.length) {
                const configPath = path.join(workspaceRoot, settings.configFile);
                void vscode_1.window.showWarningMessage(`i18n Helper: não foi possível resolver namespace "${detected.namespace}". Verifique ${configPath}.`);
                return null;
            }
            const topScore = candidates[0].score;
            const ties = candidates.filter(candidate => candidate.score === topScore);
            let targetPath = candidates[0].filePath;
            if (ties.length > 1 && settings.fallbackToQuickPick) {
                const picked = await (0, quickPick_1.pickCandidate)(ties);
                if (!picked) {
                    return null;
                }
                targetPath = picked.filePath;
            }
            return new vscode_1.Location(vscode_1.Uri.file(targetPath), new vscode_1.Position(0, 0));
        }
        let resolution = null;
        for (const locale of localeSearchOrder) {
            const localeResolution = await (0, resolver_1.resolveTranslationLocation)(namespaceIndex, detected.namespace, detected.key, locale, document.uri.fsPath, async (filePath) => workspaceGateway.readFile(filePath));
            if (localeResolution.best) {
                resolution = localeResolution;
                break;
            }
        }
        if (resolution && resolution.best) {
            const topScore = resolution.candidates[0] ? resolution.candidates[0].score : -1;
            const ties = resolution.candidates.filter(candidate => candidate.score === topScore);
            if (ties.length > 1 && settings.fallbackToQuickPick) {
                const picked = await (0, quickPick_1.pickCandidate)(ties);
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
                return new vscode_1.Location(vscode_1.Uri.file(picked.filePath), new vscode_1.Position(line, column));
            }
            return new vscode_1.Location(vscode_1.Uri.file(resolution.best.filePath), new vscode_1.Position(resolution.best.line, resolution.best.column));
        }
        const configPath = path.join(workspaceRoot, settings.configFile);
        void vscode_1.window.showWarningMessage(`i18n Helper: não foi possível resolver "${detected.namespace}:${detected.key}". Verifique ${configPath}.`);
        return null;
    }
}
exports.I18nDefinitionProvider = I18nDefinitionProvider;
