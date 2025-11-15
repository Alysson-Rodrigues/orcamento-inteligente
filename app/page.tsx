 'use client'
import React, { useMemo, useState } from 'react';

interface Problem {
  id: string;
  title: string;
  description: string;
  severity?: 'low' | 'medium' | 'high';
  category?: string;
}

interface Service {
  id: string;
  category: string;
  name: string;
  description: string;
  hours: number;
  checked: boolean;
  problems?: string[];
  dependencies?: string[];
}

const problems: Problem[] = [
  {
    "id": "legacy_auth",
    "title": "Autenticação Inexistente ou Falha na Aplicação",
    "description": "Não existe um middleware de autenticação (como verificação de token JWT) aplicado à maioria das rotas críticas. Rotas como `POST /entregas-pendentes`, `PUT /clientes/:id`, `POST /tabela-preco-km-cards` e `POST /api/entregas-pendentes/:id/fotos` estão publicamente acessíveis. Qualquer usuário pode criar, modificar e até mesmo fazer upload de arquivos para qualquer entrega sem estar logado. Embora a API mobile (`entregador_app/src/services/api.ts`) prepare um `setAuthToken`, o backend não o valida, tornando a autenticação ineficaz.",
    "severity": "high",
    "category": "Autenticação"
  },
  {
    "id": "plaintext_pass_login",
    "title": "Autenticação de Motoboy Permite Senhas em Texto Puro",
    "description": "A rota `POST /api/motoboy/login` (linha 2180) possui uma vulnerabilidade que permite o login com senhas em texto puro. Se o hash da senha no banco de dados não for um hash bcrypt válido (não começar com `$2[aby]$`), o sistema compara a senha enviada diretamente com o valor armazenado no banco (`ok = senha === dbPass`). Isso permite que um atacante, sabendo o número de celular (que pode ser validado publicamente via `check-phone`), logue com senhas antigas ou fracas que possam estar armazenadas em texto puro.",
    "severity": "high",
    "category": "Autenticação"
  },
  {
    "id": "config_mismatch_and_leak",
    "title": "Configuração Inconsistente e Vazamento de Credenciais",
    "description": "Há uma grave discrepância entre as dependências e o código. O `package.json` lista `sqlite3`, mas o `server.js` usa `pg` (Postgres). Pior: o `server.js` (linha 281) ignora completamente a variável `DATABASE_URL` do `.env.example` e usa credenciais de banco de dados fixas (hardcoded) no código, incluindo a senha '123456'. Isso vaza a senha de desenvolvimento, torna o `.env` inútil para o banco e quebra qualquer implantação em produção ou Docker.",
    "severity": "high",
    "category": "Infra"
  },
  {
    "id": "hardcoded_mobile_url",
    "title": "URL da API Fixa (Hardcoded) no Aplicativo Móvel",
    "description": "Os arquivos do app de entregador (`entregador_app/src/config.ts` e `entregador_app/src/services/api.ts`) definem uma URL de API fixa: `https://deann-grushie-chance.ngrok-free.dev`. Usar uma URL de Ngrok 'free' hardcoded é um risco de produção: a URL é temporária e expirará, quebrando todos os apps. Além disso, expõe o app a riscos de Man-in-the-Middle (MITM). A API deve ser lida exclusivamente da variável de ambiente `process.env.EXPO_PUBLIC_API_BASE`.",
    "severity": "high",
    "category": "Infra"
  },
  {
    "id": "error_leak",
    "title": "Vazamento de Informações Sensíveis em Respostas de Erro",
    "description": "Muitas rotas de API, ao encontrarem um erro (ex: `GET /clientes/:id`, linha 943, e `PUT /tabela-preco-km/:id`, linha 1283), retornam a mensagem de erro original do sistema ou do banco (`res.status(500).json({ error: err.message })`). Isso vaza detalhes de infraestrutura (nomes de tabelas, colunas, tipos de dados) que podem ser usados por atacantes para mapear o banco de dados e facilitar ataques de SQL Injection.",
    "severity": "medium",
    "category": "Segurança"
  },
  {
    "id": "weak_secret_idor",
    "title": "Segredo de Assinatura Fraco e Risco de IDOR nos Tokens de Rastreio",
    "description": "A função `signTrackingToken` (linha 228) usa um `TRACKING_SECRET` que por padrão é `'segredo-maximo'` (linha 76). Se não for alterado, é trivial forjar tokens. Além disso, o ID da entrega no token é apenas codificado em Base64, não criptografado (linha 237). Um atacante pode decodificar um token, ver o ID (ex: 123), e tentar forjar tokens para outros IDs (124, 125) usando o segredo fraco, permitindo o acesso ao rastreio de qualquer entrega.",
    "severity": "medium",
    "category": "Autorização"
  },
  {
    "id": "unauth_file_upload_dos",
    "title": "Risco de DoS via Upload de Arquivos Não Autenticado",
    "description": "A rota `POST /api/entregas-pendentes/:id/fotos` (linha 3538) não é protegida por autenticação. Um atacante pode criar um script para enviar milhares de imagens para qualquer ID de entrega válido, preenchendo o disco do servidor (`uploads/entregas/`) e causando um Denial of Service (DoS) por esgotamento de espaço em disco.",
    "severity": "high",
    "category": "Segurança"
  },
  {
    "id": "missing_rate_limiting",
    "title": "Ausência de Limitação de Requisições (Rate Limiting)",
    "description": "Nenhuma rota, incluindo as de login (`/login`, `/api/motoboy/login`) e as de consulta pública (`/geo/search`), possui 'rate limiting'. Isso torna o servidor vulnerável a ataques de força bruta nas senhas de login e a ataques de Denial of Service (DoS) por exaustão de recursos, além de permitir o abuso das APIs de geolocalização (HERE, Mapbox), estourando a cota e gerando custos.",
    "severity": "medium",
    "category": "Infra"
  },
  {
    "id": "monolithic_file",
    "title": "Arquivo Monolítico (server.js)",
    "description": "O `server.js` é um arquivo com mais de 4500 linhas que mistura todas as responsabilidades da aplicação: definição de rotas, lógica de negócios, consultas de banco de dados, migrações de schema, autenticação, geocodificação e gerenciamento de cache. Isso viola o princípio da Separação de Preocupações (SoC) e torna a manutenção exponencialmente mais difícil.",
    "severity": "high",
    "category": "Manutenibilidade"
  },
  {
    "id": "compounding_ai_errors",
    "title": "Acúmulo de Erros por \"Vibe Coding\"",
    "description": "A arquitetura monolítica e sem estrutura clara é um exemplo de 'vibe coding', onde o código é adicionado sem um design coeso. É impossível para um desenvolvedor (humano ou IA) modificar uma função sem arriscar quebrar uma dependência oculta 1000 linhas abaixo. Com o tempo, manutenções (especialmente por IA, que não compreende o contexto total do arquivo) acumulam pequenas inconsistências, tornando o projeto 'bloated', frágil e quase impossível de manter.",
    "severity": "medium",
    "category": "Manutenibilidade"
  },
  {
    "id": "inconsistent_db_management",
    "title": "Gerenciamento de Banco de Dados Caótico e Desconexo",
    "description": "Migrações de schema (`CREATE TABLE`, `ALTER TABLE`) são executadas na inicialização do servidor (linhas 892, 908, etc.), em vez de scripts versionados. Além disso, toda a lógica de consulta SQL está acoplada diretamente dentro das rotas (ex: `app.post('/clientes')`), impedindo o reuso e tornando as mudanças de schema um pesadelo. A infraestrutura (`docker-compose.yml`) define serviços como Redis, que nem sequer são utilizados no código.",
    "severity": "high",
    "category": "Manutenibilidade"
  },
  {
    "id": "missing_validation_layer",
    "title": "Ausência de Validação e Checagem de Tipos",
    "description": "Não há uma camada unificada de validação de entrada (como Zod ou Joi). A validação é feita manualmente, de forma inconsistente, e muitas vezes está ausente (ex: `PUT /clientes/:id/status`). Funções auxiliares (como `toBool` e `toNumber`) são duplicadas em diferentes partes do código (linhas 1000, 3073, 3082). Isso permite facilmente a inserção de dados malformados (nulos, NaN, strings erradas) no banco de dados, facilitando a adulteração de documentos.",
    "severity": "high",
    "category": "Manutenibilidade"
  },
  {
    "id": "ineffective_caching",
    "title": "Estratégia de Cache Ineficaz",
    "description": "O `geoCache` (linha 469) é um `Map` global na memória. Em um ambiente de produção com mais de uma instância (escalonamento horizontal), esse cache é inútil, pois não é compartilhado. Cada instância terá seu próprio cache, causando inconsistências, degradando a performance e desperdiçando chamadas de API. O `docker-compose.yml` sugere o Redis, mas ele não é usado no código para este fim.",
    "severity": "medium",
    "category": "Infra"
  }
]

const problemsById: Record<string, Problem> = problems.reduce((acc, p) => {
  acc[p.id] = p;
  return acc;
}, {} as Record<string, Problem>);

const initialServices: Service[] = [
  {
    "id": "setup_boilerplate",
    "category": "Fundação & Boilerplate",
    "name": "Setup do Boilerplate Laravel 11",
    "description": "Instalação, configuração de ambiente (.env), Vite, e estrutura de pastas padrão.",
    "hours": 8,
    "checked": false,
    "problems": [
      "config_mismatch_and_leak",
      "hardcoded_mobile_url"
    ],
    "dependencies": []
  },
  {
    "id": "db_migration",
    "category": "Fundação & Boilerplate",
    "name": "Migração de Schema do Banco de Dados",
    "description": "Criação de todas as Migrations e Seeders para refletir o banco de dados legado.",
    "hours": 16,
    "checked": false,
    "problems": ["inconsistent_db_management", "compounding_ai_errors"],
    "dependencies": ["setup_boilerplate"]
  },
  {
    "id": "auth_sanctum",
    "category": "Autenticação & Acesso",
    "name": "Implementação de Autenticação (API)",
    "description": "Autenticação via token (Laravel Sanctum) para SPA/Mobile e rotas de login/register/logout.",
    "hours": 12,
    "checked": false,
    "problems": ["legacy_auth", "plaintext_pass_login", "missing_rate_limiting"],
    "dependencies": ["setup_boilerplate", "db_migration"]
  },
  {
    "id": "refactor_screens_api",
    "category": "Migração do App e features contratadas",
    "name": "Refatoração de Endpoints da API (10 Telas)",
    "description": "Reescrita da lógica de negócio das ~10 telas em Controladores, Serviços e Repositórios.",
    "hours": 40,
    "checked": false,
    "problems": [
      "monolithic_file",
      "compounding_ai_errors",
      "missing_validation_layer",
      "error_leak",
      "unauth_file_upload_dos",
      "weak_secret_idor",
      "ineffective_caching"
    ],
    "dependencies": ["setup_boilerplate", "db_migration", "auth_sanctum"]
  },
  {
    "id": "rbac",
    "category": "Migração do App e features contratadas",
    "name": "Implementação de RBAC",
    "description": "Controle de Acesso Baseado em Papéis (Roles & Permissions) usando Spatie/laravel-permission. Ela contempla todas as solicitações feitas na call a respeito de telas que só são mostradas por cliente, ou por tipo de cliente... Etc, e, sendo implementada, permite que os operadores criem quantos papéis quiserem (permite expansão facilitada, ex: Telas só pra suporte, só pra financeiro, só pra central, etc...)",
    "hours": 14,
    "checked": false,
  "dependencies": ["setup_boilerplate", "db_migration", "auth_sanctum"]
  },
  {
    "id": "integration_ifood",
    "category": "Migração do App e features contratadas",
    "name": "Integração iFood",
    "description": "Implementação e validação da integração com iFood — webhooks e autenticação (tempo de ENTREGA pode variar com os tempos de aprovação de conta do desenvolvedor do ifood, mas as horas contabilizadas não variam)",
    "hours": 8,
    "checked": false    
  },
  {
    "id": "integration_saiphos",
    "category": "Migração do App e features contratadas",
    "name": "Integração Saiphos",
    "description": "Implementação e validação da integração com Saiphos — webhooks e autenticação (tempo de ENTREGA pode variar com os tempos de aprovação de conta do desenvolvedor da Saiphos, mas as horas contabilizadas não variam)",
    "hours": 8,
    "checked": false,    
  }
];

const HOURLY_RATE = 55.0; // Valor por hora em BRL

export default function App() {
  const [services, setServices] = useState<Service[]>(initialServices);

  const handleToggle = (id: string) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, checked: !s.checked } : s));
  };

  const servicesByCategory = useMemo<Record<string, Service[]>>(() => {
    return services.reduce((acc: Record<string, Service[]>, service) => {
      const category = service.category;
      if (!acc[category]) acc[category] = [];
      acc[category].push(service);
      return acc;
    }, {} as Record<string, Service[]>);
  }, [services]);

  const { totalHours, totalCost } = useMemo(() => {
    const selected = services.filter(s => s.checked);
    const hours = selected.reduce((a, s) => a + s.hours, 0);
    return { totalHours: hours, totalCost: hours * HOURLY_RATE };
  }, [services]);

  const formatCurrency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const exportCSV = () => {
    const selected = services.filter(s => s.checked);
    if (selected.length === 0) {
      console.warn('Nenhum serviço selecionado para exportar.');
      return;
    }
    let csv = 'data:text/csv;charset=utf-8,';
    csv += 'ID;Serviço;Horas Estimadas;Valor Estimado (BRL)\n';
    selected.forEach(s => {
      const cost = s.hours * HOURLY_RATE;
      csv += [s.id, `"${s.name}"`, s.hours, cost.toFixed(2).replace('.', ',')].join(';') + '\n';
    });
    csv += '\n';
    csv += `TOTAL;${selected.length} serviços;${totalHours};${totalCost.toFixed(2).replace('.', ',')}\n`;
    const encoded = encodeURI(csv);
    const a = document.createElement('a');
    a.setAttribute('href', encoded);
    a.setAttribute('download', 'orcamento_migracao_laravel.csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="flex justify-center items-start min-h-screen bg-gray-900 text-gray-200 p-4 sm:p-8 font-sans">
      <div className="w-full max-w-5xl bg-gray-800 rounded-xl shadow-2xl overflow-hidden">

        {/* Problems panel (tons vermelhos) */}
        <section className="p-6 sm:p-8 border-b border-red-700 bg-gradient-to-b from-red-900/30 to-red-900/10">
          <h2 className="text-2xl font-bold text-red-300">PROBLEMAS identificados</h2>
          <p className="text-base text-red-200 mt-1">Lista de pontos de manutenção identificados — clique no botão de marcar serviços relacionados para marcar os serviços que os resolvem.</p>
          {/* Agrupar problemas por categoria e renderizar cada grupo com subtítulo */}
          <div className="mt-4 space-y-6">
            {Object.entries(problems.reduce((acc: Record<string, Problem[]>, p) => {
              const cat = p.category ?? 'Geral';
              if (!acc[cat]) acc[cat] = [];
              acc[cat].push(p);
              return acc;
            }, {} as Record<string, Problem[]>)).map(([category, probs]) => (
              <div key={category}>
                <h3 className="text-base text-red-200 font-semibold mb-2">{category}</h3>
                <div className="space-y-3">
                  {probs.map(p => {
              // serviços que referenciam esse problema
              const related = services.filter(s => s.problems?.includes(p.id));
              const relatedCount = related.length;
              const selectedCount = related.filter(s => s.checked).length;
              const allSelected = relatedCount > 0 && selectedCount === relatedCount;

              const toggleProblem = () => {
                // se todos selecionados -> desmarcar todos
                if (allSelected) {
                  setServices(prev => prev.map(s => s.problems?.includes(p.id) ? { ...s, checked: false } : s));
                  return;
                }

                // marcar: precisamos também marcar as dependências antes
                setServices(prev => {
                  // coletar ids dos serviços alvo (que resolvem o problema)
                  const targetIds = prev.filter(s => s.problems?.includes(p.id)).map(s => s.id);

                  // coletar dependências recursivamente
                  const depsSet = new Set<string>();
                  const visitDeps = (id: string) => {
                    const svc = prev.find(s => s.id === id);
                    if (!svc || !svc.dependencies) return;
                    svc.dependencies.forEach(depId => {
                      if (!depsSet.has(depId)) {
                        depsSet.add(depId);
                        visitDeps(depId);
                      }
                    });
                  };

                  // coletar dependências para todos os alvos
                  targetIds.forEach(id => visitDeps(id));

                  // marcar primeiro apenas as dependências
                  const resultAfterDeps = prev.map(s => depsSet.has(s.id) ? { ...s, checked: true } : s);

                  // em seguida, marcar os serviços alvo (isso garante visualmente que deps aparecem marcados antes)
                  // usamos um pequeno timeout para permitir que React processe a primeira atualização de estado
                  window.setTimeout(() => {
                    setServices(curr => curr.map(s => targetIds.includes(s.id) ? { ...s, checked: true } : s));
                  }, 40);

                  return resultAfterDeps;
                });
              };

              return (
                <div key={p.id} className={`${allSelected ? 'bg-gradient-to-r from-green-900/80 to-green-800/60 border-green-500' : p.severity === 'medium' ? 'bg-yellow-900/20 border-yellow-600' : 'bg-red-800/30 border-red-700'} flex items-center gap-3 p-3 border rounded`}> 
                  <div className={`w-3 h-3 rounded-full ${allSelected ? 'bg-green-400' : p.severity === 'high' ? 'bg-red-500' : p.severity === 'medium' ? 'bg-yellow-400' : 'bg-red-300'}`} />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-4">
                      <div className={`font-semibold text-lg ${allSelected ? 'text-green-50 line-through' : 'text-red-100'}`}>{p.title} <span className={`text-sm ${allSelected ? 'text-green-100' : 'text-red-200'} font-mono ml-2`}>• {selectedCount}/{relatedCount} serviço(s)</span></div>
                      <div className="flex items-center gap-2">
                        {allSelected && <div className="flex items-center gap-2"><svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 6L9 17L4 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg><span className="text-xs bg-green-600 text-white px-2 py-1 rounded">Resolvido</span></div>}
                        <button onClick={toggleProblem} className={`${allSelected ? 'bg-yellow-700 hover:bg-yellow-600 text-yellow-100' : p.severity === 'medium' ? 'bg-yellow-600 hover:bg-yellow-500 text-yellow-900' : 'bg-red-700 hover:bg-red-600 text-red-100'} text-sm px-3 py-1 rounded`}>{allSelected ? 'Desmarcar' : 'Marcar serviços'}</button>
                      </div>
                    </div>
                    <div className={`${allSelected ? 'text-green-100' : 'text-red-200'} text-base mt-1`}>{p.description}</div>
                  </div>
                </div>
              );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* --- Cabeçalho --- */}
        <header className="p-6 sm:p-8 border-b border-gray-700">
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Calculadora de Orçamento</h1>
          <p className="mt-2 text-base text-gray-400">Estimativa para reestruturação e migração de aplicação para Laravel 12.x.</p>
          
  </header>

  {/* --- Corpo (Tabela de Serviços) --- */}
        <div className="p-6 sm:p-8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="border-b border-gray-700">
                <tr>
                  <th className="p-4 text-left w-10"></th>
                  <th className="p-4 text-left font-semibold text-gray-300 uppercase text-sm tracking-wider">Serviço</th>
                  <th className="p-4 text-right font-semibold text-gray-300 uppercase text-base tracking-wider w-24">Horas</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(servicesByCategory).map(category => (
                  <React.Fragment key={category}>
                    <tr>
                      <td colSpan={3} className="pt-6 pb-2 px-4">
                        <h2 className="text-lg font-semibold text-blue-400">{category}</h2>
                      </td>
                    </tr>

                    {servicesByCategory[category].map(service => {
                      // calcular dependências não satisfeitas
                      const deps = service.dependencies ?? [];
                      const unmet = deps.filter(depId => !services.find(s => s.id === depId)?.checked);
                      const disabled = unmet.length > 0;
                      return (
                        <tr key={service.id} className={`border-b border-gray-700 ${service.checked ? 'bg-gray-700/40' : ''}`}>
                          <td className="p-4 align-top">
                            <input type="checkbox" id={service.id} checked={service.checked} onChange={() => handleToggle(service.id)} disabled={disabled} className={`w-5 h-5 bg-gray-900 border-gray-600 rounded text-blue-500 focus:ring-blue-600 focus:ring-2 cursor-pointer ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`} />
                          </td>
                          <td className="p-4 align-top">
                            <label htmlFor={service.id} className={`font-medium text-white cursor-pointer text-lg ${disabled ? 'opacity-70' : ''}`}>{service.name}</label>
                            <p className="text-base text-gray-400 mt-1">{service.description}</p>
                            <div className="mt-2 flex flex-wrap gap-2 items-center">
                              {service.problems?.map(pid => (
                                <span key={pid} title={problemsById[pid]?.title} className="text-xs bg-red-700 text-red-100 px-2 py-1 rounded-full">{problemsById[pid]?.title}</span>
                              ))}
                              {disabled && (
                                <span className="text-xs bg-yellow-600 text-yellow-900 px-2 py-1 rounded-full">depende de: {unmet.map(id => services.find(s => s.id === id)?.name ?? id).join(', ')}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 align-top text-right font-mono text-gray-300">{service.hours}h</td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* --- Rodapé (Totais e Ação) --- */}
        <footer className="p-6 sm:p-8 bg-gray-800 border-t border-gray-700 mt-4 flex flex-col sm:flex-row justify-between items-center gap-6">
          <div className="text-center sm:text-left">
            <div className="text-base text-gray-400">Valor por Hora: {formatCurrency(HOURLY_RATE)}</div>
            <div className="text-3xl sm:text-4xl font-bold text-white mt-1">{formatCurrency(totalCost)}</div>
            <div className="text-lg text-blue-400 font-mono">Total de Horas: {totalHours}h</div>
          </div>
          <button onClick={exportCSV} disabled={totalHours === 0} className="w-full sm:w-auto px-8 py-4 bg-blue-600 text-white font-bold rounded-lg shadow-lg transition-all duration-200 hover:bg-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-800 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed">Exportar CSV</button>
        </footer>
      </div>
    </div>
  );
}