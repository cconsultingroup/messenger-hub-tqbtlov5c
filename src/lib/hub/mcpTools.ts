/** Contratos do servidor MCP extraídos de pocketbase/hooks/mcp_endpoint.js. */

export const MCP_URL = 'https://messenger-hub-54348.shrd01.internal.goskip.dev/backend/v1/api/mcp'

export interface ScopeOption {
  id: string
  label: string
}

/** Escopos agrupados por módulo, na ordem usada no endpoint de criação de chaves. */
export const SCOPE_GROUPS: { module: string; scopes: ScopeOption[] }[] = [
  {
    module: 'Contatos',
    scopes: [
      { id: 'read:contacts', label: 'Ler contatos e etiquetas' },
      { id: 'write:contacts', label: 'Criar e editar contatos' },
    ],
  },
  {
    module: 'Listas',
    scopes: [
      { id: 'read:lists', label: 'Ler listas' },
      { id: 'write:lists', label: 'Adicionar/remover contatos em listas' },
    ],
  },
  {
    module: 'Mensagens',
    scopes: [
      { id: 'read:messages', label: 'Ler conversas e estatísticas' },
      { id: 'write:messages', label: 'Enviar e agendar mensagens' },
    ],
  },
  {
    module: 'Campanhas',
    scopes: [
      { id: 'read:campaigns', label: 'Ler campanhas' },
      { id: 'write:campaigns', label: 'Criar campanhas (rascunho)' },
    ],
  },
  {
    module: 'Admin',
    scopes: [{ id: 'admin', label: 'Acesso total (ignora escopos)' }],
  },
]

export function scopeLabel(id: string): string {
  for (const g of SCOPE_GROUPS) {
    const found = g.scopes.find((s) => s.id === id)
    if (found) return found.label
  }
  return id
}

/** Tools expostas pelo servidor MCP (fiel ao hook mcp_endpoint.js). */
export const MCP_TOOLS: { name: string; description: string; scopes: string[] }[] = [
  {
    name: 'listar_contatos',
    description:
      'Lista contatos do workspace com busca textual, filtro por etiqueta, lista, status e período de criação. Paginada por cursor.',
    scopes: ['read:contacts'],
  },
  {
    name: 'obter_contato',
    description:
      'Retorna um contato completo (etiquetas, listas e últimos registros) por contato_id ou telefone E.164.',
    scopes: ['read:contacts'],
  },
  {
    name: 'listar_etiquetas',
    description: 'Todas as etiquetas com cor e contagem de contatos.',
    scopes: ['read:contacts'],
  },
  {
    name: 'listar_listas',
    description:
      'Listas estáticas e dinâmicas, com contagem de membros e critério quando dinâmica.',
    scopes: ['read:lists'],
  },
  {
    name: 'listar_conversas',
    description: 'Conversas da inbox com filtro por instância, status, não lidas e período.',
    scopes: ['read:messages'],
  },
  {
    name: 'obter_conversa',
    description: 'Histórico de mensagens de uma conversa, mais recente primeiro, paginado.',
    scopes: ['read:messages'],
  },
  {
    name: 'listar_instancias',
    description: 'Instâncias de WhatsApp com provedor (Cloud API/Evolution), status e número.',
    scopes: ['read:messages'],
  },
  {
    name: 'listar_campanhas',
    description:
      'Campanhas com status, agendamento e métricas (enviadas, entregues, lidas, falhas).',
    scopes: ['read:campaigns'],
  },
  {
    name: 'estatisticas_mensagens',
    description:
      'Série temporal de mensagens por período: volume enviado/recebido, taxa de entrega e taxa de resposta.',
    scopes: ['read:messages'],
  },
  {
    name: 'criar_contato',
    description:
      'Cria um contato (nome, telefone E.164, e-mail, etiquetas). Se o telefone já existir, retorna o contato existente.',
    scopes: ['write:contacts'],
  },
  {
    name: 'atualizar_contato',
    description: 'Atualização parcial de um contato: só altera os campos enviados.',
    scopes: ['write:contacts'],
  },
  {
    name: 'arquivar_contato',
    description: 'Arquivamento lógico (reversível) do contato — não há exclusão via MCP.',
    scopes: ['write:contacts'],
  },
  {
    name: 'etiquetar_contatos',
    description: 'Aplica ou remove etiquetas em lote (máx. 500 contatos por chamada).',
    scopes: ['write:contacts'],
  },
  {
    name: 'criar_etiqueta',
    description: 'Cria uma etiqueta com nome e cor hexadecimal.',
    scopes: ['write:contacts'],
  },
  {
    name: 'adicionar_contatos_a_lista',
    description: 'Adiciona contatos a uma lista (máx. 500 por chamada).',
    scopes: ['write:lists'],
  },
  {
    name: 'remover_contatos_da_lista',
    description: 'Remove contatos de uma lista (máx. 500 por chamada).',
    scopes: ['write:lists'],
  },
  {
    name: 'enviar_mensagem',
    description: 'Envia mensagem WhatsApp (texto). Use dry_run: true para validar sem enviar.',
    scopes: ['write:messages'],
  },
  {
    name: 'agendar_mensagem',
    description: 'Agenda uma mensagem única para data/hora futura.',
    scopes: ['write:messages'],
  },
  {
    name: 'criar_campanha',
    description: 'Cria campanha sempre em RASCUNHO (disparo só pela interface, por ação humana).',
    scopes: ['write:messages', 'write:campaigns'],
  },
]
