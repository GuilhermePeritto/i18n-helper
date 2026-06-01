# Estrutura de i18n — NextFit Sistema Academia

## Visão geral

O projeto usa **i18next + react-i18next** com uma instância customizada (`i18nFit`). Há ~51 namespaces, 207 arquivos `pt-BR.ts` e 207 arquivos `en-US.ts`. O idioma padrão é `pt-BR`.

---

## Árvore de diretórios

```
src/i18n/
├── index.ts                    # Configuração principal do i18next (createInstance)
├── helper/
│   └── index.ts               # fitTranslate — usa i18next fora de componentes React
├── interfaces/
│   └── index.ts               # II18CustomDate
├── keys/
│   └── index.ts               # Enum de idiomas disponíveis
├── components/
│   └── FitTrans/
│       └── index.tsx          # Wrapper do <Trans> para interpolação com JSX/HTML
└── locales/
    ├── index.ts               # Registro central: imports + resources + ns[]
    ├── common/
    │   └── index.ts           # ÚNICO namespace sem separação pt-BR/en-US
    ├── global/
    │   ├── pt-BR.ts           # Chaves globais + spread de subnamesapces
    │   ├── en-US.ts
    │   ├── atualizacaoCadastral/
    │   │   ├── pt-BR.ts
    │   │   └── en-US.ts
    │   └── minhaEmpresa/
    │       ├── pt-BR.ts
    │       └── en-US.ts
    ├── relatorios/
    │   ├── pt-BR.ts           # Spread dos subnamesapces de relatórios
    │   ├── en-US.ts
    │   ├── agenda/
    │   │   ├── pt-BR.ts
    │   │   └── en-US.ts
    │   ├── cliente/
    │   ├── crm/
    │   ├── financeiro/
    │   ├── geral/
    │   └── treino/
    │       ├── pt-BR.ts
    │       ├── en-US.ts
    │       ├── clientesSemTreinos/
    │       ├── proximosVencimentos/
    │       ├── treinos/
    │       └── treinosVencidos/
    │           ├── pt-BR.ts
    │           └── en-US.ts
    ├── avaliacaoFisica/        # 9 subnamesapces
    ├── financeiro/             # 13 subnamesapces
    ├── integracoes/            # 15 subnamesapces
    └── ... (51 namespaces raiz no total)
```

---

## Como os namespaces são registrados

O arquivo central é `src/i18n/locales/index.ts`. Ele faz três coisas:

### 1. Importa todos os arquivos de tradução

```ts
import { ptBR as globalPtBR } from './global/pt-BR';
import { enUS as globalEnUS } from './global/en-US';
import { ptBR as treinosVencidosPtBR } from './relatorios/treino/treinosVencidos/pt-BR';
import { enUS as treinosVencidosEnUS } from './relatorios/treino/treinosVencidos/en-US';
// ~176 imports no total
```

### 2. Monta o objeto `resources`

```ts
export const resources = {
    'pt-BR': {
        global: globalPtBR,
        relatorios: relatoriosPtBR,
        treinosVencidos: treinosVencidosPtBR,
        common: common,
        // ... todos os 51 namespaces
    },
    'en-US': {
        global: globalEnUS,
        relatorios: relatoriosEnUS,
        treinosVencidos: treinosVencidosEnUS,
        common: common,
        // ... todos os 51 namespaces
    },
};
```

### 3. Exporta `ns[]` e `defaultNS`

```ts
export const defaultNS = 'global';

export const ns = [
    'common',
    'global',
    'relatorios',
    'treinosVencidos',
    // ... todos os 51 namespaces listados aqui
];
```

---

## Configuração do i18next

```ts
// src/i18n/index.ts
const i18nFit = i18n.createInstance();

i18nFit.use(initReactI18next).init({
    resources,
    ns,
    defaultNS,              // 'global'
    lng: 'pt-BR',
    interpolation: {
        escapeValue: false,
    },
});
```

**Ponto crítico:** É uma `createInstance()` — instância separada, não a instância global do i18next. Isso importa para extensões de IDE que inspecionam a configuração global.

---

## Estrutura dos arquivos de tradução

### Padrão flat (mais comum — 90% dos arquivos)

Todas as chaves estão no mesmo nível, sem aninhamento:

```ts
// src/i18n/locales/componentes/pt-BR.ts
export const ptBR = {
    nome: 'Nome',
    dataNascimento: 'Data de nascimento',
    sexo: 'Sexo',
    email: 'E-mail',
    selecione_uma_cor: 'Selecione uma cor',
    parcelaSimples: '{{parcela}}',
    parcelaDetalhada: '{{parcela}}x de {{valor, currency(BRL)}}',
};
```

Acesso: `t('nome')`, `t('dataNascimento')` — **nunca** `t('grupo.chave')`.

### Padrão com spread (namespaces grandes)

Quando um namespace tem muitas chaves, elas são divididas em arquivos menores e depois "achatadas" via spread:

```ts
// src/i18n/locales/global/pt-BR.ts
import { ptBR as atualizacaoCadastral } from './atualizacaoCadastral/pt-BR';
import { ptBR as minhaEmpresa } from './minhaEmpresa/pt-BR';

export const ptBR = {
    ...atualizacaoCadastral,   // chaves achatadas na raiz
    ...minhaEmpresa,
    sim: 'Sim',
    nao: 'Não',
    salvar: 'Salvar',
    // ... chaves próprias do global
};
```

**Importante:** O spread é apenas organização de código. Na runtime, todas as chaves estão achatadas no namespace `global`. A chave `atualizacaoCadastral.titulo` **não existe** — existe `titulo` (ou qualquer nome dado no arquivo de origem).

### Padrão de subnamesapce independente

Alguns subdiretórios são **registrados como namespace próprio** em `locales/index.ts`, não apenas como arquivo de organização:

```ts
// src/i18n/locales/relatorios/treino/treinosVencidos/pt-BR.ts
export const ptBR = {
    treinosVencidos: 'Treinos vencidos',
    uso: 'Uso',
    vencidos: 'Vencidos',
    total: 'Total',
    nomeArquivoExcelTreinosVencidos: 'Treinos vencidos',
};
```

Esse namespace `treinosVencidos` existe em dois lugares ao mesmo tempo:
- **Como namespace próprio**: `useTranslation('treinosVencidos')`
- **Dentro de `relatorios`** via spread em `relatorios/treino/pt-BR.ts`: `useTranslation('relatorios')`

---

## Padrões de uso nos componentes

### Padrão 1 — Namespace único (mais comum)

```tsx
const { t } = useTranslation('componentes');

t('selecione_uma_cor')  // busca em: src/i18n/locales/componentes/pt-BR.ts
```

### Padrão 2 — Sem namespace (usa `defaultNS = 'global'`)

```tsx
const { t } = useTranslation();

t('salvar')  // busca em: src/i18n/locales/global/pt-BR.ts
```

### Padrão 3 — Array de namespaces (fallback em cadeia)

```tsx
const { t } = useTranslation(['relatorios', 'treinosVencidos']);

t('uso')     // busca 'uso' em 'relatorios' primeiro, depois em 'treinosVencidos'
t('total')   // idem
```

O i18next busca no **primeiro namespace** e, se não achar, vai para o próximo. Não há prefixo na chave.

### Padrão 4 — Múltiplas variáveis `t` no mesmo componente

```tsx
const { t } = useTranslation('estoque');
const { t: tGlobal } = useTranslation();
const { t: tComponentes } = useTranslation('componentes');

t('quantidadeEstoque')          // de 'estoque'
tGlobal('salvar')               // de 'global'
tComponentes('selecione_uma_cor')  // de 'componentes'
```

### Padrão 5 — Sintaxe `namespace:chave` inline

```tsx
// Não precisa declarar o namespace no useTranslation
const { t } = useTranslation();

t('componentes:comparativoMeta')   // força namespace 'componentes'
t('global:salvar')                 // força namespace 'global'
```

Funciona apenas quando a instância i18next tem o namespace carregado em `ns[]`.

### Padrão 6 — `fitTranslate` (fora de componentes React)

```ts
// src/i18n/helper/index.ts
export const fitTranslate = (key: string, NS?: string, opts?: any) =>
    i18nFit.t(key, { ns: NS, ...opts });

// Uso em serviços, enums, hooks puros:
fitTranslate('currency', 'global', { value: 100 })
fitTranslate('percentual', 'common', { value: 0.85, decimalDigits: 2 })
```

---

## Interpolação e formatadores customizados

### Interpolação simples

```ts
// locales/agenda/pt-BR.ts
vagas: '{{qtdeAlunos}}/{{limiteAlunos}} vagas',

// Uso:
t('vagas', { qtdeAlunos: 5, limiteAlunos: 10 })
// → "5/10 vagas"
```

### Formatadores registrados em `src/i18n/index.ts`

| Formatador | Exemplo de chave | Resultado |
|---|---|---|
| `numero` | `{{value, numero}}` | `1.234` |
| `percentual` | `{{value, percentual(decimalDigits: 2)}}` | `85,00%` |
| `data` | `{{value, data}}` | `01/06/2026` |
| `dataHora` | `{{value, dataHora}}` | `01/06/2026 14:30` |
| `hora` | `{{value, hora}}` | `14:30` |
| `telefoneCompleto` | `{{value, telefoneCompleto}}` | `(11) 99999-9999` |
| `currency` | `{{value, currency(BRL)}}` | `R$ 100,00` |
| `diaAbreviado` | `{{value, diaAbreviado}}` | `Seg` |
| `dataDistancia` | `{{value, dataDistancia}}` | `há 3 dias` |
| `ncm` | `{{value, ncm}}` | `1234.56.78` |

### Pluralização automática

```ts
// locales/agenda/pt-BR.ts
quantidadevagas_one: '({{count}} vaga)',
quantidadevagas_other: '({{count}} vagas)',

// Uso (i18next pluraliza via sufixo _one/_other):
t('quantidadevagas', { count: 1 })  // "(1 vaga)"
t('quantidadevagas', { count: 5 })  // "(5 vagas)"
```

---

## Divergências e casos especiais

### 1. Namespace `common` sem separação de idioma

É o **único namespace** que não tem `pt-BR.ts` / `en-US.ts` separados:

```ts
// src/i18n/locales/common/index.ts
export const common = {
    boasVindas: 'Bem-vindo(a) ao sistema!',
    percentual: '{{value, percentual(decimalDigits: 2)}}',
    // chaves em português direto
};

// Em resources, o mesmo objeto é usado para ambos os idiomas:
resources['pt-BR'].common = common
resources['en-US'].common = common
```

### 2. Subnamesapce registrado duplamente (como namespace próprio e via spread no pai)

Exemplo: `treinosVencidos` está registrado como namespace independente **e** suas chaves aparecem achatadas em `relatorios` via spread.

```ts
// locales/index.ts:
resources['pt-BR'].relatorios = relatoriosPtBR        // inclui chaves de treinosVencidos via spread
resources['pt-BR'].treinosVencidos = treinosVencidosPtBR  // também registrado separado

// Resultado: a chave 'uso' existe em AMBOS os namespaces
```

Isso significa que `useTranslation('treinosVencidos')` e `useTranslation('relatorios')` retornam a mesma chave `uso`.

### 3. Inconsistência na nomenclatura dos imports

O arquivo `locales/index.ts` mistura convenções de nomes para as variáveis de import:

```ts
// Exemplos reais encontrados:
import { ptBR as globalPtBR } from './global/pt-BR';     // ptBR + PascalCase
import { ptBR as PtBrComanda } from './comanda/pt-BR';   // PtBr + PascalCase
import { enUS as comandaUs } from './comanda/en-US';     // camelCase
import { enUS as enGlobal } from './global/en-US';       // prefix invertido

// Não há padrão único para o alias da variável
```

Isso não afeta o runtime, mas dificulta a navegação manual e ferramentas de análise estática.

### 4. Chaves que existem no namespace pai via spread mas o arquivo "real" está dois níveis abaixo

```
Namespace registrado: 'global'
Arquivo de registro: src/i18n/locales/global/pt-BR.ts
Arquivo real da chave: src/i18n/locales/global/atualizacaoCadastral/pt-BR.ts

useTranslation('global')
t('tituloAtualizacaoCadastral')   // chave está em atualizacaoCadastral/pt-BR.ts
                                   // mas achatada via spread no global/pt-BR.ts
```

Uma extensão de ctrl+click que aponta para o namespace `global` navegará para `global/pt-BR.ts`, mas a chave só existe em `atualizacaoCadastral/pt-BR.ts`.

### 5. Instância customizada (`createInstance`) vs instância global

O projeto usa `i18n.createInstance()`, não a instância global. Extensões de IDE que inspecionam `window.i18n` ou a instância default do `i18next` não encontram a configuração do projeto.

---

## Por que o ctrl+click falha em alguns casos

| Situação | Motivo da falha |
|---|---|
| `useTranslation(['ns1', 'ns2'])` | A extensão não sabe em qual dos dois namespaces a chave vive |
| `useTranslation()` sem argumento | A extensão pode não inferir o `defaultNS = 'global'` |
| Chave via spread (arquivo filho achatado no pai) | A extensão aponta para o arquivo do namespace registrado, mas a chave está num subarquivo |
| `t('namespace:chave')` inline | Sintaxe de dois-pontos pode não ser suportada pela extensão |
| `fitTranslate('chave', 'namespace')` | Não é uma chamada de `useTranslation` — padrão diferente |
| `const { t: tAlias } = useTranslation('ns')` | Alias da variável `t` pode não ser reconhecido |
| Namespace `common` (arquivo `index.ts` sem sufixo pt-BR) | Extensão busca `pt-BR.ts` ou `en-US.ts`, não `index.ts` |

---

## Mapa de onde cada chave mora

Para encontrar uma chave, use o fluxo:

```
1. Identifique o namespace via useTranslation('NAMESPACE')
   └─ Se array: ['ns1', 'ns2'] → a chave pode estar em qualquer um
   └─ Se sem argumento: namespace é 'global'

2. Localize o arquivo em:
   src/i18n/locales/NAMESPACE/pt-BR.ts

3. Se a chave não estiver nesse arquivo, procure nos spreads:
   - Abra pt-BR.ts e veja os imports com spread (...)
   - A chave pode estar em qualquer um dos arquivos importados

4. Para `t('namespace:chave')` ou fitTranslate('chave', 'namespace'):
   - O namespace é explícito no primeiro fragmento / segundo parâmetro
   - Aplique os passos 2-3 com esse namespace
```

---

## Recomendações para reestruturação (compatibilidade com ctrl+click)

Para que extensões como i18n-ally funcionem em 100% dos casos:

1. **Evitar array de namespaces** → preferir namespace único por componente ou usar `t('namespace:chave')`
2. **Evitar spread entre arquivos** → manter as chaves diretamente no arquivo do namespace registrado, ou registrar subnamespaces separadamente (como já é feito com `treinosVencidos`)
3. **Padronizar `common`** → criar `common/pt-BR.ts` e `common/en-US.ts` seguindo o mesmo padrão dos demais
4. **Usar alias consistente para `t`** → `{ t }` ou `{ t: tNamespace }` de forma que a extensão consiga rastrear
5. **Documentar namespace default** → configurar a extensão explicitamente com `defaultNS: 'global'` e o caminho `src/i18n/locales/{ns}/{lng}.ts`
