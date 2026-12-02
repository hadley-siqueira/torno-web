# Limitações conhecidas

Lista do que o simulador **ainda não faz** ou faz de forma **aproximada**, com o motivo e um caminho
sugerido para resolver. Atualize este arquivo quando resolver um item ou descobrir uma limitação nova.
O planejamento geral está em [PLANO.md](PLANO.md).

Última revisão: 2026-11-11.

## Interpretador de G-code (`shared/gcode.js`)

| Limitação | Efeito para o aluno | Caminho sugerido |
|---|---|---|
| **Ciclos que faltam** (CYCLE94/96/98, CYCLE81–83; G71/G70/G72/G75/G76/G92 Fanuc). Já existem CYCLE93, CYCLE95 e CYCLE97 | O bloco é ignorado com aviso | Expandir cada ciclo em movimentos no interpretador (`shared/cycles.js`) |
| **Detalhes dos ciclos sem confirmação** (ver PLANO > Decisões e Suposições; o resto foi conferido nos manuais da Siemens): no CYCLE95, uma profundidade única para o contorno todo e `DT`/`DAM` sem efeito; o CYCLE93 já está todo confirmado | A peça sai com as cotas certas; o caminho da ferramenta pode diferir do da máquina | Conferir com o manual do 802D sl e com programas do professor |
| **CYCLE93 na face** (VARI 2/4/6/8) | Alarme: o modelo da peça é um perfil r(z), não guarda um canal na face | Modelo com face própria |
| **CYCLE95**: DT/DAM (quebra-cavaco) ignorados; contorno precisa ser uma "função" (sem voltar sobre si mesmo) | — | — |
| **Sem subprogramas, parâmetros `R`, `GOTOF`/`GOTOB`, `IF`, `REPEAT`** | Bloco ignorado com aviso | Necessário para os ciclos (contorno em subprograma). Implementar avaliador de expressões e pilha de chamadas |
| **G41/G42**: compensação só no plano do torno, com aproximação e afastamento em reta (sem `NORM`/`KONT`, `DISC`, `G450`/`G451`); onde o contorno é mais apertado que o raio, a ponta simplesmente não entra (sem alarme de gargalo) | Programas comuns de curso funcionam | Alarmes do comando para contorno impossível |
| **G54–G57 sem deslocamento real** | O zero da peça é sempre a face; esquecer o G54 não causa erro | Coordenadas de máquina + tabela de origens; ver Etapa 0 do PLANO |
| **Sem corretores de ferramenta** (`D` só escolhe o corte do bedame: D1 esquerdo, D2 direito) | Não dá para treinar preset nem correção de desgaste | Tabela de ferramentas com geometria/desgaste X/Z por posição |
| **Chanfro/arredondamento** (`CHF=`, `CHR=`, `RND=`, `RNDM=`) só entre duas retas G1 (junto de arco o canto fica vivo); `FRC=`/`FRCM=` ignorados; `ANG=` só numa reta com um eixo (X ou Z) | Esses casos rodam sem o chanfro/raio, **com aviso** | Canto entre reta e arco; avanço próprio do chanfro |
| **Um zero peça só** (`G54`…`G59` não têm deslocamentos próprios; o zero na face esquerda dos exercícios com `G58` vem da posição da face do bruto, ZA = comprimento + sobremetal) | Trocar de zero no meio do programa não muda nada; com `G58` e ZA ≤ 10 o simulador avisa | Tabela de origens (PLANO, Etapa 6) |
| **Rosca G33 só reta** (sem cônica, sem múltiplas entradas, sem `SF=`) | Roscas simples funcionam; as demais não | Acrescentar parâmetros conforme o 802D sl |
| **Fanuc só o básico** (G0–G3, U/W, T0101, G28, G50 S, G96/G97, G98/G99) | Programas Fanuc com ciclos não rodam | Decisão do projeto: Fanuc é secundário (PLANO, decisão 4) |
| **Unidades só em mm** (G20/G70 polegada dão alarme) | — | Raro em curso técnico; baixa prioridade |
| Valores de máquina fixos: rápido 8000 mm/min, rotação máxima 4000 rpm, troca de ferramenta 1,5 s, sem aceleração | O tempo estimado é aproximado | Levar para uma configuração de máquina (perfil da LVK-175) |

## Simulação de remoção de material (`public/js/stock.js`)

| Limitação | Efeito | Caminho sugerido |
|---|---|---|
| **Hélice da rosca só na imagem** | O filete aparece na malha 3D e no corte da vista lateral, mas medidas e réguas usam o fundo do filete (Ø do núcleo); a peça que cai no corte aparece lisa até parar (a "Peça pronta" mostra o filete) | Modelo de remoção por ângulo |
| **Um único raio interno por posição Z** | Canal interno "atrás" de um ressalto, ou um anel fino que sobra sob a pastilha, não é representado; até 1 mm sob a pastilha interna vira cavaco | Trocar o perfil por uma lista de intervalos [rᵢ, rₑ] por posição Z |
| **Raio de ponta fixo por ferramenta** (0,8 nos desbastes, 0,4 nos acabamentos e na barra; bedames, roscas e brocas com ponta viva) | Não dá para trocar o raio na tela | Tabela de ferramentas editável (PLANO, Etapa 6) |
| **Furação só em X0** | Broca fora do centro gera alarme (correto para torno sem ferramenta acionada) | — |
| **Peça é sólido de revolução** | Sem fresamento, eixo C ou ferramentas acionadas | Fora do escopo atual |
| Resolução do perfil: passo de 0,05 mm (até 2000 amostras) | Detalhes menores que isso somem; uma face fica entre duas amostras (as réguas arredondam a posição a 0,05 mm). Diâmetros saem exatos (a ponta é varrida de forma exata entre os passos) | Aumentar amostras se for preciso (custo de desempenho) |

## Colisões (`public/js/main.js`, `stock.js`)

| Detectado | **Não** detectado |
|---|---|
| G0 dentro do material | Suporte/porta-ferramenta e torre batendo na peça ou na placa |
| Ferramenta na peça com fuso parado | Contraponto (não existe na cena) |
| Ponta na região das castanhas (aproximado) | Ferramentas vizinhas na torre batendo na peça |
| Corpo da barra interna no material | Avanço/profundidade de corte excessivos (quebra de ferramenta) |
| Broca fora do centro | |

## Cena 3D (`public/js/scene.js`)

- Vistas existentes: 3D, Lateral (2D em corte), Face, Meio corte e Peça pronta. Faltam, em relação ao
  SINUMERIK Operate: duas janelas lado a lado, espaço de máquina, registro simultâneo com a máquina,
  ampliação por região. A medição na vista é feita pelas réguas da vista Lateral (Z, Ø externo/interno
  e distância entre dois pontos); ainda não há tabela de cotas nem medição de ângulos e raios.
- **Desenho técnico** (`shared/drawing.js`, `shared/dimensions.js`): o contorno e as **cotas
  automáticas** vêm da peça simulada (amostras a cada ~0,05 mm), não do programa: as cotas saem ao
  décimo de milímetro e mostram a peça como ficou (sem G41/G42 um chanfro pode sair 0,7×45° em vez de
  1×45°; o desbaste que corta dentro de um raio aparece no desenho). Estilo fixo: diâmetros dentro da
  vista, comprimentos embaixo (em cadeia com total, ou em paralelo a partir da face direita),
  profundidades do furo em cima e chamadas para chanfros, raios e ângulos de cone; sem tolerâncias,
  rugosidade nem escolha manual da posição das cotas; em peças pequenas e cheias de detalhes o texto
  pode encostar nas arestas. A rosca sai na representação convencional (crista larga, fundo estreito,
  limite e arco de 3/4 na lateral) com a designação (M20, M20×1,5, M24×Ph4P2); rosca interna só aparece
  na metade em corte. A escolha da vista lateral é fixa (direita, à esquerda da frontal). Linhas
  ocultas não aparecem na vista frontal (convenção do meio corte); na peça maciça, só o contorno externo.
- A torre, por padrão, é um bloco que acompanha a ferramenta ativa. Com "Torre completa" (só na vista 3D) aparece o disco com todas as ferramentas e o giro na troca, mas é só aparência: as outras ferramentas não cortam nem colidem com a peça ou a placa, e a montagem é simplificada (externas na borda do disco, brocas e barras axiais na face).
- A posição da torre (atrás, em cima, na frente) e o material do tarugo são só aparência: o corte, os tempos e as cotas não mudam com o material.
- `CUTTER_8` (fresa do SinuTrain) só trabalha no centro, como broca de fundo plano: não há eixo C nem ferramenta acionada.
- `FINISHING_T35_R` e `PLUNGE_CUTTER_3P` foram interpretados (acabamento invertido e bedame de lâmina longa); um bedame frontal (canal na face) não é representável no modelo de perfil.
- Ferramentas são silhuetas extrudadas (brocas e barras aparecem "achatadas").
- Contraponto, porta, refrigeração e luzes da máquina não existem.
- M8/M9 não têm efeito visível: não aparece o jato de fluido de corte (pedido registrado no PLANO, Etapa 1).
- A rotação da placa é limitada visualmente (para não "piscar"), não é a rotação real.

## Desempenho

- **Sem aceleração gráfica** (WebGL por software: SwiftShader, llvmpipe, "Microsoft Basic Render Driver"),
  o 3D roda na CPU. O simulador detecta, avisa nas mensagens, mostra a etiqueta laranja
  "Software (CPU)" no canto da vista e entra em modo econômico (sem suavização de bordas, menos pixels,
  32 divisões na peça, no máximo ~24 quadros/s). Mesmo assim fica lento (~6 quadros/s usinando).
- Medido em 2026-11-11 (WebGL por software): parado ~3% de CPU (antes ~10%, redesenhava sempre);
  usinando, o envio da malha para a placa de vídeo deixou de existir no perfil (antes ~51% do tempo,
  ~10 MB por quadro; agora só o trecho alterado).
- A peça é desenhada com até ~2000 anéis × 72 divisões; peças muito longas pesam mais.

## Operação da máquina (ainda não existe)

- Modos JOG, MDA, manivela, referenciamento, overrides de avanço e rotação.
- Preset de ferramenta e de origem.
- Perfil de interface "Máquina" (emulação do 802D sl da LVK-175). Ver estudo de viabilidade no PLANO.

## Contas, turmas e servidor (`server/`)

| Limitação | Caminho sugerido |
|---|---|
| **Sem recuperação de senha** (o e-mail é coletado, mas nada é enviado) | Serviço de envio de e-mail no VPS + link com token de uso único |
| Limites de login e de cadastro ficam **em memória**: zeram ao reiniciar e não são compartilhados entre processos | Guardar no SQLite se houver mais de uma instância |
| Entregas sem nota, comentário ou correção; o professor só lê o código | Abrir a entrega direto no simulador; campo de nota/comentário |
| Sem configuração de implantação (HTTPS, proxy reverso, backup do banco) | Ver Etapa 0 do PLANO |
| Exclusão de conta pelo próprio usuário não existe | Rota de exclusão com confirmação de senha |

## Interface e idiomas

- Os comentários dentro dos programas de exemplo estão só em português.
- O editor não tem destaque de sintaxe nem checagem enquanto digita (só ao rodar).
- Exige navegador com WebGL.

## Testes

- A cena 3D é testada só de forma grosseira (o canvas desenha algo); a aparência não tem teste de
  regressão visual (comparação de imagens).
- Os testes de ponta a ponta usam WebGL por software e são lentos (~3 min); por isso rodam com 2 processos.
- A geometria é conferida em pontos escolhidos (cotas do desenho), não no perfil inteiro.
