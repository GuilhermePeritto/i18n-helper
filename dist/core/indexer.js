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
exports.buildNamespaceIndex = void 0;
const path = __importStar(require("path"));
const typescript_1 = __importDefault(require("typescript"));
const getNormalizedImportPath = (workspaceRoot, localesIndexFile, importPath) => {
    const localesIndexAbsolute = path.join(workspaceRoot, localesIndexFile);
    const baseDir = path.dirname(localesIndexAbsolute);
    return path.resolve(baseDir, `${importPath}.ts`);
};
const parseImportMap = (sourceFile) => {
    const importMap = {};
    sourceFile.statements.forEach(statement => {
        if (typescript_1.default.isImportDeclaration(statement) && statement.importClause && statement.moduleSpecifier) {
            if (statement.importClause.namedBindings && typescript_1.default.isNamedImports(statement.importClause.namedBindings)) {
                const importPath = typescript_1.default.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : '';
                statement.importClause.namedBindings.elements.forEach(element => {
                    const alias = element.name.text;
                    importMap[alias] = importPath;
                });
            }
        }
    });
    return importMap;
};
const parseResourcesObject = (sourceFile) => {
    for (const statement of sourceFile.statements) {
        if (typescript_1.default.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) {
                if (typescript_1.default.isIdentifier(declaration.name) && declaration.name.text === 'resources' && declaration.initializer) {
                    if (typescript_1.default.isObjectLiteralExpression(declaration.initializer)) {
                        return declaration.initializer;
                    }
                }
            }
        }
    }
    return null;
};
const isSupportedLocale = (supportedLocales, value) => supportedLocales.includes(value);
const addNamespaceEntry = (namespaceIndex, namespace, locale, filePath) => {
    if (!namespace) {
        return;
    }
    if (!namespaceIndex[namespace]) {
        namespaceIndex[namespace] = {};
    }
    if (!namespaceIndex[namespace][locale]) {
        namespaceIndex[namespace][locale] = [];
    }
    if (!namespaceIndex[namespace][locale].includes(filePath)) {
        namespaceIndex[namespace][locale].push(filePath);
    }
};
const buildNamespaceIndex = async (workspaceRoot, projectConfig, gateway) => {
    const namespaceIndex = {};
    const localesIndexAbsolute = path.join(workspaceRoot, projectConfig.localesIndexFile);
    const localesIndexExists = await gateway.fileExists(localesIndexAbsolute);
    if (localesIndexExists) {
        const localesIndexText = await gateway.readFile(localesIndexAbsolute);
        const sourceFile = typescript_1.default.createSourceFile('locales-index.ts', localesIndexText, typescript_1.default.ScriptTarget.Latest, true);
        const importMap = parseImportMap(sourceFile);
        const resourcesObject = parseResourcesObject(sourceFile);
        if (resourcesObject) {
            resourcesObject.properties.forEach(property => {
                if (!typescript_1.default.isPropertyAssignment(property)) {
                    return;
                }
                const localeName = typescript_1.default.isStringLiteral(property.name) || typescript_1.default.isIdentifier(property.name) ? property.name.text : '';
                if (!isSupportedLocale(projectConfig.supportedLocales, localeName)) {
                    return;
                }
                if (!typescript_1.default.isObjectLiteralExpression(property.initializer)) {
                    return;
                }
                property.initializer.properties.forEach(nsProperty => {
                    if (!typescript_1.default.isPropertyAssignment(nsProperty)) {
                        return;
                    }
                    const namespace = typescript_1.default.isStringLiteral(nsProperty.name) || typescript_1.default.isIdentifier(nsProperty.name) ? nsProperty.name.text : '';
                    if (!namespace) {
                        return;
                    }
                    if (typescript_1.default.isIdentifier(nsProperty.initializer)) {
                        const alias = nsProperty.initializer.text;
                        const importPath = importMap[alias];
                        if (!importPath) {
                            return;
                        }
                        const absolute = getNormalizedImportPath(workspaceRoot, projectConfig.localesIndexFile, importPath);
                        addNamespaceEntry(namespaceIndex, namespace, localeName, absolute);
                    }
                });
            });
        }
    }
    const files = await gateway.globFiles(`${projectConfig.localesRoot}/**/*.ts`);
    files.forEach(file => {
        const relativePath = path.relative(path.join(workspaceRoot, projectConfig.localesRoot), file);
        const segments = relativePath.split(path.sep);
        if (segments.length < 2) {
            return;
        }
        const fileName = segments[segments.length - 1].replace('.ts', '');
        const parentDir = segments[segments.length - 2];
        const localeIndex = segments.findIndex(segment => isSupportedLocale(projectConfig.supportedLocales, segment));
        let locale = null;
        const namespaceCandidates = [];
        if (isSupportedLocale(projectConfig.supportedLocales, fileName)) {
            locale = fileName;
            namespaceCandidates.push(parentDir);
            if (segments.length > 2) {
                namespaceCandidates.push(segments[0]);
            }
        }
        else if (isSupportedLocale(projectConfig.supportedLocales, parentDir)) {
            locale = parentDir;
            namespaceCandidates.push(fileName);
            if (segments.length > 2) {
                namespaceCandidates.push(segments[0]);
            }
        }
        else if (localeIndex >= 0) {
            locale = segments[localeIndex];
            if (segments[localeIndex + 1]) {
                namespaceCandidates.push(segments[localeIndex + 1]);
            }
            namespaceCandidates.push(parentDir);
            namespaceCandidates.push(fileName);
        }
        if (!locale) {
            return;
        }
        const uniqueNamespaces = namespaceCandidates.filter((namespace, index) => namespaceCandidates.indexOf(namespace) === index);
        uniqueNamespaces.forEach(namespace => {
            addNamespaceEntry(namespaceIndex, namespace, locale, file);
        });
    });
    return namespaceIndex;
};
exports.buildNamespaceIndex = buildNamespaceIndex;
