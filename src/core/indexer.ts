import * as path from 'path';
import ts from 'typescript';
import type { IProjectI18nConfig, IWorkspaceFileGateway, TSupportedLocale } from '../types/interfaces';

interface INamespaceImportMap {
    [importAlias: string]: string;
}

export interface INamespaceIndex {
    [namespace: string]: {
        'pt-BR': string[];
        'en-US': string[];
    };
}

const getNormalizedImportPath = (workspaceRoot: string, localesIndexFile: string, importPath: string): string => {
    const localesIndexAbsolute = path.join(workspaceRoot, localesIndexFile);
    const baseDir = path.dirname(localesIndexAbsolute);
    return path.resolve(baseDir, `${importPath}.ts`);
};

const parseImportMap = (sourceFile: ts.SourceFile): INamespaceImportMap => {
    const importMap: INamespaceImportMap = {};
    sourceFile.statements.forEach(statement => {
        if (ts.isImportDeclaration(statement) && statement.importClause && statement.moduleSpecifier) {
            if (statement.importClause.namedBindings && ts.isNamedImports(statement.importClause.namedBindings)) {
                const importPath = ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : '';
                statement.importClause.namedBindings.elements.forEach(element => {
                    const alias = element.name.text;
                    importMap[alias] = importPath;
                });
            }
        }
    });
    return importMap;
};

const parseResourcesObject = (sourceFile: ts.SourceFile): ts.ObjectLiteralExpression | null => {
    for (const statement of sourceFile.statements) {
        if (ts.isVariableStatement(statement)) {
            for (const declaration of statement.declarationList.declarations) {
                if (ts.isIdentifier(declaration.name) && declaration.name.text === 'resources' && declaration.initializer) {
                    if (ts.isObjectLiteralExpression(declaration.initializer)) {
                        return declaration.initializer;
                    }
                }
            }
        }
    }
    return null;
};

const getLocaleBucket = (locale: TSupportedLocale): 'pt-BR' | 'en-US' => (locale === 'pt-BR' ? 'pt-BR' : 'en-US');

const isSupportedLocale = (value: string): value is TSupportedLocale => value === 'pt-BR' || value === 'en-US';

const addNamespaceEntry = (namespaceIndex: INamespaceIndex, namespace: string, locale: TSupportedLocale, filePath: string): void => {
    if (!namespace) {
        return;
    }

    if (!namespaceIndex[namespace]) {
        namespaceIndex[namespace] = {
            'pt-BR': [],
            'en-US': [],
        };
    }

    const localeBucket = getLocaleBucket(locale);
    if (!namespaceIndex[namespace][localeBucket].includes(filePath)) {
        namespaceIndex[namespace][localeBucket].push(filePath);
    }
};

export const buildNamespaceIndex = async (
    workspaceRoot: string,
    projectConfig: IProjectI18nConfig,
    gateway: IWorkspaceFileGateway,
): Promise<INamespaceIndex> => {
    const namespaceIndex: INamespaceIndex = {};
    const localesIndexAbsolute = path.join(workspaceRoot, projectConfig.localesIndexFile);
    const localesIndexExists = await gateway.fileExists(localesIndexAbsolute);

    if (localesIndexExists) {
        const localesIndexText = await gateway.readFile(localesIndexAbsolute);
        const sourceFile = ts.createSourceFile('locales-index.ts', localesIndexText, ts.ScriptTarget.Latest, true);
        const importMap = parseImportMap(sourceFile);
        const resourcesObject = parseResourcesObject(sourceFile);

        if (resourcesObject) {
            resourcesObject.properties.forEach(property => {
                if (!ts.isPropertyAssignment(property)) {
                    return;
                }
                const localeName =
                    ts.isStringLiteral(property.name) || ts.isIdentifier(property.name) ? property.name.text : '';
                if (localeName !== 'pt-BR' && localeName !== 'en-US') {
                    return;
                }
                if (!ts.isObjectLiteralExpression(property.initializer)) {
                    return;
                }
                property.initializer.properties.forEach(nsProperty => {
                    if (!ts.isPropertyAssignment(nsProperty)) {
                        return;
                    }
                    const namespace =
                        ts.isStringLiteral(nsProperty.name) || ts.isIdentifier(nsProperty.name) ? nsProperty.name.text : '';
                    if (!namespace) {
                        return;
                    }
                    if (ts.isIdentifier(nsProperty.initializer)) {
                        const alias = nsProperty.initializer.text;
                        const importPath = importMap[alias];
                        if (!importPath) {
                            return;
                        }
                        if (!namespaceIndex[namespace]) {
                            namespaceIndex[namespace] = {
                                'pt-BR': [],
                                'en-US': [],
                            };
                        }
                        const absolute = getNormalizedImportPath(workspaceRoot, projectConfig.localesIndexFile, importPath);
                        const localeBucket = getLocaleBucket(localeName);
                        namespaceIndex[namespace][localeBucket].push(absolute);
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
        const localeIndex = segments.findIndex(segment => isSupportedLocale(segment));

        let locale: TSupportedLocale | null = null;
        const namespaceCandidates: string[] = [];

        if (isSupportedLocale(fileName)) {
            locale = fileName;
            namespaceCandidates.push(parentDir);
            if (segments.length > 2) {
                namespaceCandidates.push(segments[0]);
            }
        } else if (isSupportedLocale(parentDir)) {
            locale = parentDir;
            namespaceCandidates.push(fileName);
            if (segments.length > 2) {
                namespaceCandidates.push(segments[0]);
            }
        } else if (localeIndex >= 0) {
            locale = segments[localeIndex] as TSupportedLocale;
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
            addNamespaceEntry(namespaceIndex, namespace, locale as TSupportedLocale, file);
        });
    });

    return namespaceIndex;
};
