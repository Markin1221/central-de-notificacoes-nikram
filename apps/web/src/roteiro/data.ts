/** Roteiro do Rolê (dez/2026 a abr/2027). Datas em YYYY-MM-DD, no fuso local. */

export type Phase = 'blender' | 'validacao' | 'chefao1' | 'chefao2' | 'chefao3' | 'blender30' | 'rotina' | 'pausa';

export const PHASES: Record<Phase, { label: string; color: string }> = {
  blender: { label: 'Blender', color: '#B48CFF' },
  validacao: { label: 'Validação', color: '#3DD9C1' },
  chefao1: { label: 'Chefão 1 · GIF do Frevo', color: '#FFA24C' },
  chefao2: { label: 'Chefão 2 · Build v0.1', color: '#5AA9FF' },
  chefao3: { label: 'Chefão 3 · Build v0.2', color: '#7BE07B' },
  blender30: { label: 'Blender 30 min/dia', color: '#FF6FCF' },
  rotina: { label: 'Rotina', color: '#8FA39A' },
  pausa: { label: 'Pausa', color: '#FFD54A' },
};

export interface Task {
  id: string;
  phase: Phase;
  title: string;
  start: string;
  due: string;
  /** Último dia aceitável (prazo + folga). */
  slack: string;
  how: string;
  done?: string;
  hours: number;
}

export const TASKS: Task[] = [
  { id: 'b1', phase: 'blender', title: 'Instalar e aprender a navegar', start: '2026-12-09', due: '2026-12-11', slack: '2026-12-13', hours: 3,
    how: 'Instale o Blender (versão LTS mais recente) e o Unity Hub. Siga as primeiras aulas de um curso de iniciante (ex.: o tutorial do donut do Blender Guru). Treine girar a câmera, selecionar, mover (G), girar (R), escalar (S) e trocar entre modo objeto e modo edição (Tab).',
    done: 'Você monta uma cena com 3 objetos sem olhar o vídeo.' },
  { id: 'v1', phase: 'validacao', title: 'Preparar a pesquisa', start: '2026-12-09', due: '2026-12-13', slack: '2026-12-15', hours: 1,
    how: 'Escreva o pitch em 1 frase (ex.: "Primos fantasiados de heróis resolvem os perrengues de um bairro do Recife antes de mainha chegar"). Monte um mood board com 3 imagens e crie o servidor no Discord. Separe as 7 perguntas da validação num lugar onde você anote as respostas.',
    done: 'Pitch, mood board, Discord e roteiro de perguntas prontos.' },
  { id: 'b2', phase: 'blender', title: 'Modelagem low-poly básica', start: '2026-12-12', due: '2026-12-16', slack: '2026-12-18', hours: 3,
    how: 'Aprenda 5 ferramentas: extrude (E), loop cut (Ctrl+R), bevel (Ctrl+B), inset (I) e o modificador Mirror. Tutoriais de "low poly" ajudam (ex.: Grant Abbitt). Modele 3 objetos do bairro: caixa de feira, poste e banco. Formas simples e poucos polígonos.',
    done: '3 objetos prontos, cada um com menos de 500 triângulos (Overlays > Statistics).' },
  { id: 'v2', phase: 'validacao', title: '10 primeiras conversas', start: '2026-12-14', due: '2026-12-23', slack: '2026-12-30', hours: 1,
    how: 'Procure pessoas no Reddit, TikTok, Discords, comunidades de jogos do Recife e por indicação de amigos. Chame para 15 min por chamada ou áudio. Não venda a ideia: pergunte e anote as frases exatas. Prioridade: quem joga indie no PC e gente de periferias de PE.',
    done: '10 conversas anotadas.' },
  { id: 'b3', phase: 'blender', title: 'Pintar com paleta de cores', start: '2026-12-17', due: '2026-12-20', slack: '2026-12-22', hours: 3,
    how: 'Crie uma imagem pequena de paleta (ex.: 16 quadrados: tijolo, reboco, azul de varal, verde de porta...). Abra o UV de cada objeto e arraste as faces para cima da cor certa. Assim o jogo todo usa uma textura só: fica leve e com visual coerente.',
    done: 'Os 3 objetos pintados com a mesma paleta.' },
  { id: 'b4', phase: 'blender', title: 'Exportar para o Unity', start: '2026-12-21', due: '2026-12-23', slack: '2026-12-27', hours: 3,
    how: 'Antes de exportar: ponha a origem no pé do objeto, aplique escala e rotação (Ctrl+A) e use 1 unidade = 1 metro. Exporte em FBX. No Unity, crie um projeto 3D (URP), importe os objetos e ponha ao lado de uma cápsula de 1,5 m (altura de uma criança) para conferir o tamanho.',
    done: 'Os 3 objetos aparecem no Unity no tamanho e nas cores certas.' },
  { id: 'p1', phase: 'pausa', title: 'Natal', start: '2026-12-24', due: '2026-12-26', slack: '2026-12-26', hours: 0,
    how: 'Descanso. Se der vontade, só junte fotos de referência: casas, varais, fiação e cores do bairro.' },
  { id: 'b5', phase: 'blender', title: 'Casa sem reboco', start: '2026-12-27', due: '2026-12-30', slack: '2027-01-02', hours: 3,
    how: "Modele uma casa típica do bairro: tijolo aparente, laje, janela com grade, porta de ferro, caixa d'água, varal e fiação embolada. Use as 5 ferramentas e a paleta. Trabalhe olhando fotos de referência.",
    done: '1 casa completa, pintada e importada no Unity.' },
  { id: 'v3', phase: 'validacao', title: 'Mais 10 conversas e post-teste', start: '2026-12-27', due: '2027-01-05', slack: '2027-01-07', hours: 1,
    how: 'Faça mais 10 conversas, incluindo 3 a 5 devs indie brasileiros que já lançaram no Steam. Publique a mesma imagem com 3 legendas diferentes (humor / identidade PE / troca de heróis) e compare comentários, salvamentos e entradas no Discord.',
    done: '20 conversas no total e os números dos 3 posts anotados.' },
  { id: 'p2', phase: 'pausa', title: 'Réveillon', start: '2026-12-31', due: '2027-01-01', slack: '2027-01-01', hours: 0, how: 'Descanso.' },
  { id: 'b6', phase: 'blender', title: 'Personagem de treino com animação', start: '2027-01-02', due: '2027-01-06', slack: '2027-01-07', hours: 3,
    how: 'Desenhe um boneco de frente e de lado (cabeçudo, corpo curto, jeito de criança) e modele em low-poly. É treino, não o Capitão Frevo final. Envie para o Mixamo (site gratuito da Adobe), que cria o esqueleto sozinho, baixe uma animação de corrida e importe no Unity.',
    done: 'O boneco corre no Unity com a animação do Mixamo.' },
  { id: 'b7', phase: 'blender', title: 'Devlog #0', start: '2027-01-07', due: '2027-01-07', slack: '2027-01-07', hours: 1,
    how: 'Junte prints de tudo o que você modelou e poste no Discord e numa rede social ("primeiras peças do Rolê"). Organize a pasta de modelos em props, casas e personagens.',
    done: 'Post publicado e pasta organizada.' },
  { id: 'p3', phase: 'pausa', title: 'Viagem', start: '2027-01-08', due: '2027-01-15', slack: '2027-01-15', hours: 0,
    how: 'Sem tarefas. Opcional: responder o Discord pelo celular e ir pensando na decisão da validação.' },
  { id: 'v4', phase: 'validacao', title: 'Decidir com os dados', start: '2027-01-16', due: '2027-01-17', slack: '2027-01-18', hours: 1,
    how: 'Conte quantos colocariam na wishlist sem você insistir, quantos entraram no Discord e qual legenda venceu. Verde (12 ou mais de 20): siga o plano. Amarelo: troque o pitch pelo gancho que venceu. Vermelho (menos de 6): reduza o escopo antes de construir.',
    done: 'Decisão escrita no doc Rolê 2027 e anunciada no Discord.' },
  { id: 'c1', phase: 'chefao1', title: 'C# básico e projeto do jogo', start: '2027-01-16', due: '2027-01-20', slack: '2027-01-22', hours: 2.5,
    how: 'Aprenda o mínimo de C#: variáveis, if, funções, classes e o que fazem Start e Update num script do Unity. Crie o projeto oficial do Rolê e uma cena greybox (cubos cinza) com rua, calçada e canal. Pode usar a casa que você modelou.',
    done: 'A cena greybox abre e um cubo se move com um script seu.' },
  { id: 'r1', phase: 'rotina', title: 'Devlog semanal, Discord e revisão de domingo', start: '2027-01-16', due: '2027-04-11', slack: '2027-04-11', hours: 0.75,
    how: 'Uma vez por semana, poste 1 progresso (GIF, print ou build). Responda o Discord e os testers todo dia. Nunca passe mais de 5 dias sem mostrar algo. No domingo, faça a revisão semanal.',
    done: '1 post por semana, sem falhar.' },
  { id: 'c2', phase: 'chefao1', title: 'Frevo andando com câmera', start: '2027-01-21', due: '2027-01-26', slack: '2027-01-28', hours: 2.5,
    how: 'Use o Input System (teclado e controle) e um Character Controller para a cápsula do Frevo andar e pular. Adicione o Cinemachine para a câmera seguir suave. Busque "Unity third person controller Cinemachine".',
    done: 'Você anda e pula pela rua greybox e a câmera segue sem tremer.' },
  { id: 'c3', phase: 'chefao1', title: 'Planar com a sombrinha e esquivar', start: '2027-01-27', due: '2027-02-01', slack: '2027-02-03', hours: 2.5,
    how: 'Planar: no ar, segurando o pulo, a gravidade diminui e o Frevo cai devagar. Esquiva de frevo: um passo rápido para o lado, com um instante de invencibilidade. Ajuste os números até ficar gostoso de jogar.',
    done: 'Planar e esquiva funcionam e dá vontade de repetir.' },
  { id: 'c4', phase: 'chefao1', title: 'GIF de 10 s e post no Carnaval', start: '2027-02-02', due: '2027-02-05', slack: '2027-02-13', hours: 2.5,
    how: 'Pare de programar. Arrume câmera e cenário no melhor ângulo, grave 10 s (OBS ou o Recorder do Unity) e converta em GIF. Poste durante o Carnaval (06 a 09/02), quando o frevo está em alta, no TikTok, no Instagram e no Reddit.',
    done: 'GIF postado em 3 redes.' },
  { id: 'p4', phase: 'pausa', title: 'Carnaval', start: '2027-02-06', due: '2027-02-10', slack: '2027-02-10', hours: 0,
    how: 'Só postar o GIF e responder comentários. Se quiser, grave sons de frevo e da rua como referência (não use músicas gravadas no jogo).' },
  { id: 'd1', phase: 'chefao2', title: 'Tubarão: mordida, investida e nado', start: '2027-02-11', due: '2027-02-17', slack: '2027-02-19', hours: 2.5,
    how: 'Duplique o controle do Frevo e crie o Tubarão (cápsula de outra cor). Mordida: destrói objetos marcados como quebráveis à frente dele. Investida: avanço rápido. Nado: na área do canal ele nada rápido, e os outros heróis só boiam devagar.',
    done: 'O Tubarão quebra uma caixa e atravessa o canal nadando.' },
  { id: 'k1', phase: 'blender30', title: 'Kit modular do bairro', start: '2027-02-11', due: '2027-03-31', slack: '2027-04-07', hours: 0.5,
    how: 'Nos 30 min diários de arte, modele peças que encaixam num grid de 1 m: parede lisa, parede com janela, quina, laje, degrau de ladeira, poste, fiação, varal e muro. Com elas você monta casas diferentes no Unity. Só entra no jogo a partir de abril.',
    done: '15 peças ou mais, testadas montando 3 casas no Unity.' },
  { id: 'd2', phase: 'chefao2', title: 'Troca de herói e assobio', start: '2027-02-18', due: '2027-02-23', slack: '2027-02-25', hours: 2.5,
    how: 'Faça um gerenciador que passa o controle e a câmera para o herói escolhido (tecla 1/2 ou Tab). Guarde os dados de cada herói (velocidade, habilidades) em ScriptableObjects. O primo inativo fica parado e o assobio o traz até você.',
    done: 'A troca entre Frevo e Tubarão é instantânea e o assobio chama o outro.' },
  { id: 'd3', phase: 'chefao2', title: 'Missão do zap: cachorro no canal', start: '2027-02-24', due: '2027-03-01', slack: '2027-03-03', hours: 2.5,
    how: 'Faça uma tela simples de celular com a mensagem do grupo do bairro. Missão: o cachorro do vizinho fugiu para o outro lado do canal. O Frevo plana por cima do muro e o Tubarão nada e quebra o portão. No fim, tela de missão cumprida e moral +1.',
    done: 'A missão pode ser jogada do começo ao fim.' },
  { id: 'd4', phase: 'chefao2', title: 'Build no itch.io para 10 testers', start: '2027-03-02', due: '2027-03-06', slack: '2027-03-13', hours: 2.5,
    how: 'Gere a build para Windows e suba no itch.io como página restrita (com link ou senha). Mande para 10 pessoas do Discord. Assista 3 jogando ao vivo por compartilhamento de tela, sem ajudar, e anote onde travam.',
    done: '10 jogaram, 7 terminaram e 3 foram assistidos ao vivo.' },
  { id: 'e1', phase: 'chefao3', title: 'Corrigir os 5 maiores problemas', start: '2027-03-07', due: '2027-03-10', slack: '2027-03-12', hours: 2.5,
    how: 'Liste tudo o que os testers disseram e o que você viu. Corrija só os 5 problemas que mais atrapalharam. O resto vai para a lista "Depois".',
    done: '5 problemas corrigidos e lista "Depois" atualizada.' },
  { id: 'e2', phase: 'chefao3', title: 'Estrela do Sertão', start: '2027-03-11', due: '2027-03-16', slack: '2027-03-18', hours: 2.5,
    how: 'Baladeira: mira e dispara uma pedrinha que derruba objetos e aperta botões de longe. Rastreio: pegadas e pistas brilham no chão por alguns segundos. Use a mesma estrutura de herói do Tubarão.',
    done: 'A Estrela joga junto com os outros dois e a troca funciona.' },
  { id: 'e3', phase: 'chefao3', title: 'Combate cômico', start: '2027-03-17', due: '2027-03-24', slack: '2027-03-27', hours: 2.5,
    how: 'Aprenda NavMesh para os inimigos andarem pelo mapa. O menino da rua de cima persegue você e, depois de 2 golpes, fica tonto (estrelinhas) ou foge correndo. Faça também 1 cachorro que late e corre atrás. Nada de sangue nem dano de verdade.',
    done: '1 rival e 1 cachorro funcionando, com tontura e fuga.' },
  { id: 'e4', phase: 'chefao3', title: 'Furtividade dos adultos', start: '2027-03-25', due: '2027-03-30', slack: '2027-04-01', hours: 2.5,
    how: 'Um adulto anda por um caminho fixo com um cone de visão em leque à frente. Se ele vir um herói aprontando, você volta ao último ponto seguro. Desenhe o cone no chão para o jogador entender.',
    done: 'Dá para passar pelo adulto sem ser visto, e ser pego tem consequência.' },
  { id: 'e5', phase: 'chefao3', title: 'Build v0.2 para 20 testers', start: '2027-03-31', due: '2027-04-03', slack: '2027-04-10', hours: 2.5,
    how: 'Suba a nova build no itch.io e mande para 20 pessoas com um formulário de 5 perguntas: o que mais gostou, onde travou, qual herói preferiu, nota de 1 a 5 para "quero jogar mais" e se colocaria na wishlist.',
    done: '20 respostas e nota média de 4 ou mais.' },
  { id: 'e6', phase: 'chefao3', title: 'Revisão do trimestre', start: '2027-04-04', due: '2027-04-04', slack: '2027-04-11', hours: 2,
    how: 'Releia a missão e os chefões. Decida o que manter, cortar ou mudar para o MVP alpha e atualize as datas de abril em diante no doc Rolê 2027.',
    done: 'Plano de abril revisado.' },
];

export const QUESTS = [
  { id: 'tarefa', label: 'Trabalhar na tarefa do dia', key: true },
  { id: 'pessoa', label: 'Mostrar algo ou falar com 1 pessoa real', key: true },
  { id: 'log', label: 'Log da noite: fiz, travou, quest de amanhã', key: false },
] as const;

export type Status = 'todo' | 'doing' | 'done' | 'aside';
export type Timing = 'pausa' | 'feita' | 'delado' | 'estourou' | 'atrasada' | 'agora' | 'futura';
export type Dates = Pick<Task, 'start' | 'due' | 'slack'>;

/** Soma dias a uma data YYYY-MM-DD. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d + n, 12));
}

/** A tarefa com as datas que você mudou no app. */
export function withDates(t: Task, o?: Partial<Dates>): Task {
  return o ? { ...t, ...o } : t;
}

/** Hoje no fuso do aparelho, como YYYY-MM-DD. */
export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function timing(t: Task, status: Status, today: string): Timing {
  if (t.phase === 'pausa') return 'pausa';
  if (status === 'done') return 'feita';
  if (status === 'aside') return 'delado';
  if (today > t.slack) return 'estourou';
  if (today > t.due) return 'atrasada';
  if (today >= t.start) return 'agora';
  return 'futura';
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  const name = MONTHS[m - 1];
  return `${name[0].toUpperCase()}${name.slice(1)} ${y}`;
}

/** "qua 09/12" */
export function shortDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return `${WEEK[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}
