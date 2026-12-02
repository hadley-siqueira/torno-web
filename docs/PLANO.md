# Plano do TornoWeb (simulador de torno CNC)

Limitações conhecidas da versão atual: [LIMITACOES.md](LIMITACOES.md).

## Contexto

- **Público:** alunos de ensino técnico.
- **Máquina da escola:** torno **Veker LVK-175** com comando **Siemens SINUMERIK 802D sl**
  (bem simulado pelo SinuTrain). Fotos e observações em [Referência da máquina](#referência-da-máquina).
- **Cenário de uso:**
  Os alunos primeiro **aprendem a programar** e depois **aprendem a operar** a máquina.
- **Objetivo do simulador:** cobrir as duas etapas no navegador, sem instalação, de modo que o que
  o aluno aprende aqui se transfira direto para a máquina real.

### Como o professor da disciplina usa o SinuTrain nas aulas (relato de 2026-11-11)

Fonte: áudio de ~3 min e mensagem escrita do professor da disciplina, transcritos e filtrados.

1. **Peça bruta primeiro:** o aluno informa o diâmetro máximo do bruto (normalmente um cilindro maciço,
   mas pode ser um **tubo**, para usinagem interna), o **zero peça** (referência das medidas), o
   **comprimento total** e o **comprimento fixado nas castanhas**, e com isso o comprimento útil de usinagem.
2. **Escolha das ferramentas** pela operação: desbaste, acabamento, corte (bedame), usinagem interna…
3. **Programa passo a passo:** escreve e simula aos poucos, corrigindo o que errou. O simulador é
   para **praticar**; o professor **não avalia o que é feito no simulador**.
4. **Conferência das medidas:** depois de rodar, o aluno usa as **réguas/escalas dos eixos** do
   simulador (Z ao longo da peça, X no diâmetro) para medir o comprimento total e os trechos usinados
   e verificar se batem com as medidas programadas.
5. **Avaliação no papel:** o professor fornece os dados tecnológicos (material, diâmetro a usinar,
   avanço, velocidade de corte e **quantidade de passes** em cada trecho onde a seção muda), para que
   exista um **gabarito padronizado**. Cada bloco com erro é eliminado; a nota é proporcional à
   quantidade de blocos certos em relação ao gabarito.

### O que os alunos fazem no SinuTrain (vídeos gravados em aula, 2026-11-11)

Fonte: dois vídeos de tela (sem áudio) de alunos simulando no SinuTrain. Os vídeos não foram guardados.

- **Máquina no SinuTrain:** "TORNO CNC", **840D sl 4.95 SP3 HF2**, interface **SINUMERIK Operate**
  (não a do 802D sl da máquina real). Responde às perguntas 13 e 15.
- **Organização:** em "Peças de trabalho", cada aluno tem uma pasta (WPD) com os programas (MPF):
  "ATIVIDADE AVALIATIVA 00/01", "ATIVIDADE ORIENTADA", "EXERCICIO 02/03/06"…
- **Cabeçalho real de um programa de aluno:**
  ```
  N10 WORKPIECE(,,,"CYLINDER",0,2,120,100,82.55)
  N20 G18 G54 G71 G90 G96
  N30 G0 X200 Z200
  N40 T1 D1
  N50 S200 M4
  N60 X84.55 Z1
  N70 G1 X-1 F0.02
  ```
  - **Campos confirmados por alunos:** XA = Ø da peça, ZA = zero peça (face do bruto), ZI = comprimento
    total, ZB = comprimento de trabalho (fora das castanhas). A tela do TornoWeb usa os mesmos campos.
  - **A peça bruta vem de uma linha do programa:** `WORKPIECE(...)` (pergunta 19). Pelo manual do
    840D sl: `"CYLINDER"`/`"PIPE"`, ZA = início (face), ZI = fim, ZB = limite de usinagem, XA = Ø externo,
    XI = Ø interno (tubo). No exemplo: face em Z2, 120 mm de comprimento, 100 mm usináveis, Ø82,55.
  - `G71` = milímetros (Siemens), `G54` sempre presente, `G96` + `S200 M4` sem `LIMS`, números de bloco `N` de 10 em 10.
- **Estilo das passadas** (igual ao relato do professor): `G0 Z2` → `X…` → `G1 Z-55` → `X…+2` (recua em G1)
  → `G0 Z2`, repetido para cada passe; raios com `G2/G3 … CR=`. Programas longos (90+ blocos), sem ciclos.
- **Simulação:** vistas Lateral (com escalas Z e X), 3D, "Outras vistas" (2 janelas, seção média,
  vista frontal), "Detalhes"; "Controle de progr." com **override** (máx., 100 %, +, −, usado em 5–75 %),
  bloco a bloco e alarmes; barra de estado com X/Z, nome da ferramenta (ROUGHING_T80 A, FINISHING_T35 A,
  DRILL_32), D, F em mm/rot, override e tempo.
- **Erros vistos:** `F0.02` no desbaste deu **1h35 de usinagem** simulada; `T2` chamou uma **broca Ø32**
  (DRILL_32) quando o aluno queria outra ferramenta, e a broca "torneou" o diâmetro externo.

### Apostila do professor (material teórico, analisado em 2026-11-11)

Fonte: apostila em slides "Comando Numérico Computadorizado" (326 páginas) do professor da disciplina.
O arquivo não está no repositório (material do professor); aqui só o que importa para o simulador.

**Conteúdo, na ordem das aulas:** coordenadas cartesianas e pontos zero (máquina, ferramenta, peça;
"sugestões de zero peça" na face direita **ou** na esquerda) → coordenadas absolutas e incrementais
(exercícios de marcar pontos) → estrutura do programa → G0, G1, F/G94/G95, G2/G3 (CR= e I/K),
S/G96/G97, M3/M4/M5, G70/G71, T e D, G54, M2/M30, G90/G91 → **15 exercícios com passes manuais** →
ponto comandado da ferramenta e compensação de raio → **CYCLE95** (desbaste de contorno) → G4 →
**chanfro e arredondamento** (CHF, CHR, RND, RNDM, FRC) e **elementos de contorno** (ANG=) →
exercícios 14–22 com CYCLE95 → **CYCLE97** (rosca) → exercícios 22–25 e recuperação.

**Convenções que o simulador deve aceitar como "o normal":**
- Cabeçalho: `N10 G54 G71 G90 G96` (ou `G18 G54 …`), `N20 G0 X200 Z200`, `N30 T1 D1`
  (às vezes `T1` e `D1` em blocos separados, ou `T01 D01`), `N40 S70 M4`. **Sem G95 explícito**
  (F em mm/rot por padrão), **M4** e **Vc em S** com G96, sem LIMS. Fim com **M2**.
- Numeração de blocos de 10 em 10; nomes de programa: começa com 2 letras, só letras/números/_,
  até 27 caracteres (ex.: PECA536).
- Brutos em **polegadas** convertidos: 1" (25,4), 1 1/8" (31,75), 2" (50,8), 2 3/4" (60,33),
  3 1/4" (82,55 — o mesmo do vídeo), 3 5/8" (92,08). Aço 1020. Vc 65–200 m/min.
- Avanços: desbaste/facear F0.2 (0.1–0.15), bedame F0.02–0.05. Profundidade dada no enunciado
  (ex.: 1 mm em X, 0,5 mm em Z) e **número de passes definido** (gabarito único, ver Contexto).
- **Ferramentas da apostila:** T1 desbaste, **T2 bedame** (3 mm; **D1 = canto esquerdo, D2 = canto
  direito**, "D2; face direita do bedame"), T6 rosca externa, T8 desbaste/acabamento de perfil (com
  CYCLE95). Corte da peça: `G0 X52 Z-133` para peça de 130 (comprimento + 3 mm do bedame, referência no
  canto esquerdo — igual ao TornoWeb).
- **Zero peça** na face direita (G54, Z negativo) nos primeiros exercícios e na **face esquerda**
  (`G58`, Z positivo: contorno de `Z54` até `Z0`) nos exercícios 19–22.
- **Cotagem dos desenhos (pergunta 18): mista.** Cotas em paralelo a partir da face (ex. 4: 12, 36,
  38, 42, 65), em cadeia com total (ex. 14: 25 + 15, total 80) e por coordenadas a partir da face
  esquerda (ex. 19/20: 0; 7,6; 17,6; 20,6; 28,6; 38; 40; 50). Chanfros como `1x45°`, `1.5 x 45°`, `10x45°`.
- **CYCLE95** no formato do 802D sl, com o contorno no próprio programa entre rótulos:
  `CYCLE95("INICIO:FIM", 1.5, 0.1, 0.8, , 0.2, 0.05, 0.1, 9, , , )` (MID, FALZ, FALX, FAL, FF1, FF2, FF3,
  VARI=9 = desbaste+acabamento externo longitudinal). Contorno começa em `G1 X0 Z4` (2 mm de
  sobremetal + 2 mm de folga). Valores orientativos: FALZ 0,05–0,1; FALX 0,8–1,0; FF1 0,2; FF2 0,05; FF3 0,1.
- **CYCLE97** (rosca): fórmulas da apostila: TDEP = 0,65 × passo; NRC = TDEP / 0,1 (arredondar
  para cima); NID 2–3 com refrigeração, 4–5 sem; APP = 3 × passo; IANG = metade do ângulo do inserto.
  O exercício 22 está marcado como "dando erro no simulador".

**Teste no TornoWeb (2026-11-11):**
- Exercício 1 (passes manuais) roda e dá a peça certa (130 mm, Ø48) **só com T2 = bedame**; com a torre
  padrão do TornoWeb (T2 = acabamento) dá alarme.
- Exercícios com CYCLE95 não usinam nada (ciclo ignorado com aviso).
- `RND=`, `CHR=`, `CHF=`, `ANG=` são **ignorados sem aviso** (a peça sai sem o chanfro/raio).

## Princípios

1. **Fidelidade ao fluxo da máquina, não à aparência de outro software.** SinuTrain e SSCNC
   imitam o comando e o painel das máquinas para que o treino se transfira para o chão de fábrica.
   Nosso alvo é o mesmo: imitar **a máquina da escola** (o comando e o painel de operação),
   não copiar o SinuTrain nem o SSCNC.
2. **Sem marcas de terceiros.** Não usar logos, nomes comerciais nem ícones copiados. Layout, fluxo
   de telas, modos e teclas podem seguir a lógica da máquina com arte própria.
3. **Núcleo separado da interface.** Interpretador, estado da máquina e simulação não dependem da UI.
   Assim, a mesma simulação pode ser vista em mais de um "perfil de interface".
4. **Siemens 802D sl primeiro.** O dialeto, os ciclos e as telas seguem o 802D sl. Fanuc continua
   suportado, mas como secundário.

## Etapa 0: base técnica (pré-requisito das demais)

Feito em 2026-11-11:

- [x] **Cadastro aberto e login** (senha com scrypt, sessão por cookie, limite de tentativas e de cadastros por IP).
- [x] **Banco SQLite** (módulo nativo do Node), com migrações.
- [x] **Programas salvos por aluno** (criar, salvar, salvar como, excluir) e rascunho automático no navegador.
- [x] **Configurações por usuário** (idioma, dialeto, peça bruta, velocidade, vistas).
- [x] **Turmas:** qualquer usuário cria as suas e convida alunos por link/código; alunos **entregam** programas
      e o professor vê só as entregas. Administração do sistema por `ADMIN_USERNAMES`.
- [x] **Idioma PT/EN** em toda a interface e nas mensagens do interpretador.
- [x] **Interpretador rodando no navegador**; `/api/parse` fica como apoio no servidor.
- [x] **Seleção de dialeto** (Sinumerik / Fanuc) para resolver G70/G71.
- [x] **Torre padrão de 8 ferramentas** (T1–T4 externas simuladas; T5–T8 se movem, mas ainda não removem material).

Falta:

- [ ] Separar o **estado da máquina** (posição, modos, corretores, origens, overrides) em um módulo próprio.
      Melhor fazer junto com os modos JOG/MDA da Etapa 2.
- [ ] **Tabela de ferramentas editável** (raio de ponta, corretores de geometria e desgaste).
- [ ] **Origens** G54–G57 com deslocamento real (hoje o zero da peça é sempre a face).
- [ ] **Implantação no VPS:** HTTPS (proxy reverso), `NODE_ENV=production`, backup do banco.
- [ ] **Recuperação de senha por e-mail** (o e-mail já é coletado, opcional; precisa de um serviço de envio no VPS).

## Etapa 1: programação (foco SinuTrain)

- [ ] **Programação manual por passes (aulas iniciais):** cabeçalho (rotação, avanço, ferramenta),
      `G0` até perto da peça já na profundidade do passe e `G1` até a coordenada. Já funciona;
      melhorar mensagens de erro e exemplos nesse estilo, que é o que o professor ensina primeiro.
- [ ] **Calculadora de corte** (rpm = Vc·318/Ø, igual ao adesivo da máquina) para o aluno conferir o `S`.

Ciclos do **802D sl** (são estes que os alunos usam na máquina):

- [ ] **CYCLE95:** desbaste de contorno (longitudinal/transversal, desbaste e acabamento), com
      contorno em subprograma. Prioridade alta, mas depois de garantir que G0/G1 manual (como se ensina
      nas aulas iniciais) está impecável.
- [x] **CYCLE95** (2026-11-17): desbaste, acabamento e completo (VARI 1–12: longitudinal/faceamento,
      externo/interno), contorno entre rótulos (`"INICIO:FIM"`) ou em outro programa salvo (`"CONT1"`),
      rebaixos, sobremetal em Z/X/paralelo, CHR/CHF/RND e ANG= dentro do contorno.
- [x] **CYCLE93** (2026-11-17): canal longitudinal externo e interno, largura maior que a ferramenta,
      flancos inclinados, raios/chanfros nos cantos, mergulhos com quebra-cavaco, sobremetal e espera.
      Falta canal na face (VARI 2/4/6/8).
- [ ] **CYCLE94 / CYCLE96:** alívios (forma E/F e de rosca).
- [x] **Rosca** (2026-11-17): G33 e **CYCLE97** com **hélice visível** na peça (externa e interna, várias
      entradas, `SF=`/NSP), passes de penetração constante ou de seção constante, passes em vazio.
      Falta CYCLE98 (rosca encadeada).
- [ ] **Furação no centro:** CYCLE81–CYCLE83, com broca de centro e broca helicoidal.
- [x] **Usinagem interna** (2026-11-11): perfil externo e interno; furação em X0, mandrilamento e rosca
      interna; colisão do corpo da barra e broca fora do centro.
- [x] **Torre configurável** (2026-11-11): catálogo de ferramentas, cada posição escolhida numa lista.
- [x] **Exemplos de curso técnico** (2026-11-11): pino roscado M20, bucha, peça completa com as 8 ferramentas.
- [ ] Fanuc (secundário): G71/G70, G75, G76/G92, G83, só se a pergunta 4 confirmar.
- [x] **Compensação de raio da ponta** G41/G42 (perfil correto em cones e raios). Feito 2026-12-01:
      pastilhas com raio de ponta (0,8 desbaste, 0,4 acabamento e barra), ponto programado na ponta
      teórica (tangentes em Z e X); G41/G42/G40 com aproximação e afastamento; o CYCLE95 compensa
      sozinho (apostila: "a compensação do raio é ativada e desativada automaticamente pelo ciclo");
      exemplos 02–07 com G42/G40 no acabamento (o 01 fica sem, como contraexemplo).
- [ ] **Subprogramas e variáveis básicas:** subprogramas (`.SPF`, chamada por nome/`L`), parâmetros `R`.
      Rótulos e `GOTOF`/`GOTOB` já existem (2026-11-17), e o CYCLE95 já lê contorno de outro programa.
- [x] **Vistas** (2026-11-11): 3D, Lateral (2D em corte), Face, Meio corte e Peça pronta, como no SINUMERIK Operate.
- [x] **Torre completa** (2026-12-01, pedido de usuário): opção da vista 3D com o disco (eixo paralelo ao Z,
      como a torre de 8 posições da escola) e todas as ferramentas; gira durante a troca (1,5 s do
      programa). Só visual; colisão das outras ferramentas fica para depois.
- [ ] **Vistas que faltam:** duas janelas, medição na vista e ampliação por região.
- [ ] **Editor melhor:** destaque de sintaxe, erros marcados enquanto digita e ajuda ao passar o mouse sobre G/M.
- [x] **Formulários de ciclo** (2026-11-18, pedido do professor: "não consegui ver como parametriza os
      ciclos"): botão **Ciclos** abaixo do editor; CYCLE95/93/97 com cada parâmetro explicado, obrigatórios
      marcados, prévia da linha, contorno sugerido pelos rótulos do programa e "calcular pelo passo" na
      rosca. Com o cursor numa linha de ciclo, abre preenchido e atualiza a linha (mantém N e comentário).
      Falta: figura de cada ciclo (como na tela do comando).
- [ ] *(Mais tarde, a avaliar)* Programação conversacional por etapas, no estilo ShopTurn.

### Pedidos de funcionalidade (2026-11-11)

Ideias tiradas da apostila do professor (ver Contexto):

- [x] **Avisar** (feito em 2026-11-11) quando `RND=`, `CHR=`, `CHF=`, `ANG=`, `RNDM=` forem ignorados; depois
      **implementar** (feito 2026-12-01: `CHF/CHR/RND/RNDM` entre retas G1 em qualquer parte do programa) chanfro/arredondamento entre dois movimentos e a reta por ângulo.
- [x] **Torre "da apostila"** (2026-11-11) como opção pronta: T1 desbaste, T2 bedame, T6 rosca externa, T8 acabamento
      (as posições da torre do TornoWeb não batem com as dos exercícios).
- [x] **Bedame com dois cortes** (2026-11-11): D1 = canto esquerdo, D2 = canto direito. Igual na máquina da escola e no SinuTrain (conferido pelo professor, 2026-11-18; a divisão por torre feita antes no mesmo dia foi desfeita).
- [x] **Zero peça na face esquerda** (`G58`/`G54` com Z positivo): peça de Z0 (lado da placa) até Z+comprimento.
      Feito 2026-12-01: ZA (face do bruto) vai até 300, então o bruto fica do lado positivo (ZA = comprimento
      + sobremetal, também pelo `WORKPIECE`); `G58` com ZA ≤ 10 dá aviso; exemplo 14. Deslocamentos reais
      G54–G59 continuam na Etapa 6.
- [x] **CYCLE95 com rótulos** (`"INICIO:FIM"`, contorno depois do M2) e **CYCLE97** (2026-11-17). Conferir
      com os exercícios da apostila quando houver autorização.
- [x] **Brutos em polegadas** (2026-11-11) na lista da peça bruta (1", 1 1/8", 2", 2 3/4", 3 1/4", 3 5/8"). Obs.: a apostila chama 60,33 mm de 2 3/4", mas 60,33 mm = **2 3/8"** (2 3/4" = 69,85 mm); vale avisar o professor.
- [ ] **Exercícios da apostila** como exemplos/testes automáticos (pedir autorização ao professor).

Ideias tiradas dos vídeos dos alunos (ver Contexto):

- [x] **`WORKPIECE(...)` no programa** (2026-11-11) (prioridade alta): hoje o programa real do aluno **para na 1ª linha**
      com "palavra desconhecida". Ler `"CYLINDER"`/`"PIPE"` e ajustar a peça bruta (Ø, tubo, comprimento,
      face, limite de usinagem → comprimento nas castanhas). Confirmar os sinais de ZI/ZB com um programa
      completo (incremental × absoluto).
- [x] **Aviso de avanço fora da faixa** (2026-11-11) da ferramenta (ex.: desbaste com `F0.02` → tempo enorme) e de
      **ferramenta errada para o movimento** (broca chamada e movida fora do centro, mesmo sem encostar).
- [ ] **Override da simulação em %** (como o "Controle de progr."), além da velocidade atual.
- [x] **Nomes de ferramenta como no Operate** (2026-11-17): o magazine padrão segue o do SinuTrain
      (T1 ROUGHING_T80 A … T13 PLUNGE_CUTTER_3P), os nomes aparecem no painel da torre e o programa
      aceita `T="ROUGHING_T80 A"`.
- [ ] **Pastas por atividade** (Exercícios, Atividades avaliativas) nos programas do aluno.

- [x] **Peça bruta como no SinuTrain** (2026-11-11): Ø externo, **Ø interno (tubo)**, **comprimento
      total**, **comprimento preso nas castanhas** e face bruta (sobremetal; zero peça na face acabada).
      Mostra o comprimento em balanço (útil); passar dele dá alarme de colisão com a placa. O cabeçalho
      do programa aceita `tubo Ø20` e `castanhas 30`.
- [ ] **Zero peça em outra posição** (ex.: na placa) e leitura do bruto de uma linha do programa
      (`WORKPIECE(...)`?): depende da pergunta 19 (como o aluno informa o bruto no SinuTrain).
- [ ] **Escolha de ferramentas pela operação:** a torre configurável já existe; nos exercícios, deixar
      o professor definir quais ferramentas estão disponíveis e o aluno montar a torre.

- [x] **Roscas** (2026-11-17): hélice visível (só na malha 3D e no corte da vista lateral; as medidas
      usam o fundo do filete), passes aprofundando, várias entradas, CYCLE97. Faltam os avisos
      didáticos abaixo e o CYCLE98. Pedido original:
      - hélice visível na peça (externa e interna), com passo, profundidade e sentido corretos;
      - passes múltiplos de rosca visíveis (o filete aprofundando a cada passe);
      - G33 cônica, várias entradas e ângulo de início `SF=`, conforme o 802D sl;
      - **CYCLE97** (e depois CYCLE98) e, no Fanuc básico, G76/G92 se a pergunta 4 confirmar;
      - avisos didáticos: passo incompatível com a ferramenta, rotação alta demais para o passo,
        falta de entrada/saída (aproximação antes do início da rosca).
      Caminho técnico: a hélice é só visual (deslocar os vértices da malha conforme o ângulo); o modelo
      de remoção continua por perfil. Ver também LIMITACOES.md.
- [ ] **Fluidos (refrigeração):** hoje M8/M9 são lidos e ignorados. Pedido:
      - jato de fluido de corte saindo do bico em direção à ponta da ferramenta com M8, parando com M9;
      - indicação do estado da refrigeração no painel (como a lâmpada/tecla da máquina);
      - aviso didático (opcional, configurável) ao usinar sem refrigeração;
      - respeitar o modo econômico (sem aceleração gráfica, efeito simplificado ou desligado).
      Caminho técnico: partículas/linhas no Three.js, desenhadas só enquanto a refrigeração está ligada.

## Etapa 2: operação (foco SSCNC / máquina real)

- [ ] **Modos de operação:** JOG, manivela (incrementos 0,001 / 0,01 / 0,1), MDA e AUTO.
- [ ] **Referenciamento da máquina** ao "ligar" (ir ao ponto de referência), se a máquina exigir.
- [ ] **Overrides** de avanço, rápido e rotação, e parada de emergência.
- [ ] **Preset de ferramenta:** encostar a ferramenta na peça em JOG/manivela, informar o
      diâmetro/face medido e gravar o corretor, como na máquina.
- [ ] **Origem da peça:** tocar a face e gravar o G54.
- [ ] **Corretores de desgaste:** ajustar após medir a peça (ciclo real de correção dimensional).
- [ ] **Alarmes** com o comportamento do comando: reset, confirmação, bloqueio de start.
- [x] Peça bruta configurável e fixação na placa, com comprimento em balanço (2026-11-11).

## Etapa 3: recursos didáticos

A conferência de medidas foi **confirmada** pelo professor da disciplina em 2026-11-11 (ver Contexto): os
alunos medem o comprimento total e os trechos usinados com as réguas dos eixos. Detalhes em
[Plano de medição e conferência da peça](#plano-de-medição-e-conferência-da-peça).

- [x] **Réguas graduadas nos eixos Z e X** (2026-11-11) na vista Lateral (também com a Peça pronta):
      régua Z embaixo da peça e régua X (em Ø) ao lado da face; passando o mouse, linhas de chamada com
      Z, Ø externo e Ø interno, grudando nas faces; clique fixa uma referência e mostra a distância (ΔZ).
      Junto veio a **varredura exata da ponta** no modelo: as medidas batem com o programado
      (Ø46,000 em vez de Ø46,05).

- [ ] **Fase 1 – Medir na peça:** modo "Medir" nas vistas Lateral e Peça pronta; Ø externo e do furo,
      comprimento entre faces, valor no formato do instrumento.
- [ ] **Fase 2 – Tabela de cotas** automática da peça pronta.
- [ ] **Fase 3 – Comparar com o desenho:** cotas esperadas e tolerâncias no exercício; correção automática.
- [ ] **Fase 4 (opcional) – Desenho em diedro** da peça pronta (1º diedro, ABNT), com cotas.
      Detalhado em [Desenho técnico a partir da peça](#desenho-técnico-a-partir-da-peça-caminho-inverso)
      (fases A–E).
- [ ] **Exercícios e avaliação:** enunciado, peça bruta, ferramentas disponíveis e nota automática.
- [ ] **Correção por blocos contra o gabarito** (pedido do professor da disciplina, 2026-11-11): o professor
      cadastra o programa-gabarito e os dados tecnológicos (material, diâmetro, avanço, Vc, passes por
      trecho); o programa do aluno é comparado **bloco a bloco**; cada bloco com erro é eliminado e a
      nota é `blocos certos ÷ blocos do gabarito`. Notas técnicas:
      - alinhar os dois programas como um `diff` (um bloco a mais ou a menos no aluno não pode
        "deslocar" todos os seguintes e zerar o resto);
      - comparar o **significado** do bloco, não o texto: ordem das palavras, `X30` = `X30.0`, espaços,
        comentários e números de bloco `N` não contam como erro (critério a confirmar, pergunta 20);
      - mostrar ao professor a lista de blocos certos/errados lado a lado, com a nota sugerida, e
        deixá-lo ajustar antes de publicar;
      - complementar com a simulação: além do texto, conferir se a peça do aluno tem as cotas do
        gabarito (usa o plano de medição).
      Como hoje a avaliação é no papel, o uso inicial pode ser o professor **digitar** a resposta do aluno
      ou o aluno entregar pela turma em atividade de treino.
- [x] Contas e entrega de programas pelo servidor (turmas e entregas, 2026-11-11).

## Plano de medição e conferência da peça

Registrado em 2026-11-11. **Status: conferência confirmada** pelo professor da disciplina (2026-11-11): os alunos
medem com as réguas dos eixos do simulador. Instrumentos reais (paquímetro, micrômetro) não foram
citados; a fase 1 pode começar pelas réguas e pela leitura direta do valor.

### Contexto (pesquisa)

- Um professor de mecânica (não de CNC) relatou que, depois da simulação, costuma-se **conferir as
  medidas da peça**, principalmente os comprimentos entre faces, além dos diâmetros. Isso corresponde
  à inspeção da primeira peça na indústria (paquímetro/micrômetro contra o desenho).
- **SSCNC:** tem menu de **medição** da peça simulada: clica-se sobre um diâmetro e lê-se o valor;
  o instrumento muda sozinho (micrômetro para diâmetros pequenos, súbito para furos); também mede
  pelo teclado ou digitando a posição. Fonte: tutoriais do SSCNC (Scribd).
- **SinuTrain / SINUMERIK Operate:** não foi encontrado paquímetro virtual na simulação. O que existe
  é **"Medir peça"** com apalpador e ciclos de medição (preset e controle de processo), outro conceito.
- **Vistas de diedro:** nem o SinuTrain nem o SSCNC geram desenho técnico em diedro; têm vistas de
  simulação (lateral, face, meio corte, 3D, duas janelas). Lateral, Face, Meio corte e 3D já existem aqui.

### Fases

| Fase | Entrega | Motivo | Depende de |
|---|---|---|---|
| 1. Medir na peça | Modo "Medir" nas vistas Lateral e Peça pronta. Clique num trecho mostra Ø externo e Ø do furo; clique em duas faces mostra o comprimento; o clique "gruda" em faces e cantos. Valor no formato do instrumento (paquímetro 0,02/0,05 mm, micrômetro 0,01 mm, súbito para furos) | É o que o professor descreveu e o que o SSCNC faz | Pergunta 16 (resoluções) |
| 2. Tabela de cotas | Lista automática da peça pronta: cada diâmetro (Ø, Z inicial, Z final, comprimento), faces, cones, furos | Conferência rápida sem clicar ponto a ponto | — |
| 3. Comparar com o desenho | No exercício, o professor cadastra cotas esperadas e tolerâncias (ex.: Ø30 ±0,05; 55 ±0,1); o sistema mede a peça entregue e marca verde/vermelho | Correção automática; usa turmas e entregas que já existem | Definir o formato dos exercícios |
| 4. Desenho em diedro (opcional) | Desenho técnico da peça pronta em 1º diedro: vista frontal com meio corte, vista lateral, cotas automáticas; exportar PDF/SVG. Detalhado nas fases A–E da seção seguinte | Ensina leitura de desenho; mais trabalhoso | Pergunta 18 (estilo de cotagem) |

### Notas para a implementação

- O perfil da peça pronta já existe no modelo (`shared/stock-model.js`: `r`, `ri`, `diameterAt`,
  `boreAt`; peça separada em `Simulator.parts`). A medição e a tabela de cotas podem ser funções puras
  em `shared/`, testadas no Node como as cotas dos exemplos (`test/unit/examples.test.js`).
- Ao mostrar valores, considerar a resolução da simulação (~0,035 mm; até ~0,1 mm em perfis muito
  inclinados – ver LIMITACOES.md) para não exibir casas decimais enganosas.

## Desenho técnico a partir da peça (caminho inverso)

Registrado em 2026-11-11. **Status: proposta.** Amplia as fases 2 e 4 do plano de medição.

Na prática o mecânico parte do desenho 2D cotado e escreve o código G. A ideia aqui é o caminho
inverso: a partir da peça torneada pronta, gerar o desenho 2D com cotas, ângulos e raios, e usá-lo
para o aluno ver no papel o que o programa dele produziu.

### Viabilidade

- **Viável, e mais fácil que no caso geral**, porque a peça de torno é um **sólido de revolução**:
  ela é inteira definida por um contorno 2D girado em torno do eixo. O modelo já guarda exatamente
  isso (raio externo `r` e raio do furo `ri` a cada 0,05 mm em Z); o 3D é só esse contorno girado.
- Duas fontes de informação, usadas juntas:
  - **peça simulada:** diz o que realmente ficou (o que foi cortado e o que sobrou);
  - **programa (eventos do interpretador):** dá os valores exatos (`G1 X30` → Ø30, `CR=5` → R5),
    evitando cotas aproximadas como 29,98.

| Parte | Dificuldade | Motivo |
|---|---|---|
| Contorno 2D (meio corte com hachura) | Baixa | O perfil já existe; a vista Lateral quase faz isso |
| Converter pontos em retas e arcos | Média | Agrupar as amostras e casar com os movimentos do programa |
| Reconhecer elementos (degrau, chanfro, cone, raio, canal, furo, rosca) | Média | Regras geométricas simples num contorno de torno |
| **Cotagem automática** (quais cotas, onde pôr, sem sobrepor) | **Alta** | Exige critério de desenhista; dá para automatizar um estilo, não todos |
| Tolerâncias, rugosidade, material | Não sai da peça | Vêm do desenho original (cadastro do exercício) |

### Fases

- [x] **Fase A – Contorno técnico 2D** (2026-12-01, pedido de usuário: "vistas cotadas e PDF"; `shared/drawing.js`).
      Feito: meio corte com hachura (peça maciça em vista completa), linha de centro, arestas; contorno
      simplificado em retas a partir da peça simulada; roscas na representação convencional da
      NBR 8404 / ISO 6410 (crista larga, fundo estreito, limite, arco de 3/4 na vista lateral). **Falta:** casar com retas e arcos do programa
      (cotas exatas, raios). Texto original:
- **Fase A – Contorno técnico 2D:** vista frontal com **meio corte** (metade de cima em vista,
      metade de baixo cortada e hachurada, mostrando o furo), linha de centro (traço-ponto), arestas
      visíveis e ocultas; contorno convertido em retas e arcos e ajustado às coordenadas do programa.
- [x] **Fase B** (2026-12-01, `shared/dimensions.js`): cilindros, faces, chanfros (também de canto
      de dentro), cones (ângulo com o eixo), raios (ajuste por mínimos quadrados, com dois raios
      tangentes separados no ponto certo), furos, fundo de furo cego e roscas com a designação; o
      raio da ponta da ferramenta e a rebarba do corte não viram cota. Medidas ao décimo, da peça
      simulada (não do programa). Texto original:
- **Fase B – Reconhecimento dos elementos:** diâmetros de cada degrau, comprimentos e faces;
      chanfro (`1×45°`), cone com ângulo, raio (`R5`), canal (largura × profundidade), furo e rebaixo
      interno, profundidade da broca; rosca a partir do G33 (`M20×1,5`), desenhada pela convenção da
      norma (linha fina no fundo do filete).
- [x] **Fase C** (2026-12-01): diâmetros dentro da vista (cada um no ponto do cilindro mais longe
      das outras cotas; texto troca de lado ou desliza na linha para não sobrepor), meio diâmetro nos
      furos, comprimentos embaixo **em cadeia + total** ou **em paralelo** a partir da face direita
      (escolha na janela do Desenho), profundidades do furo em cima, chamadas para chanfros, raios e
      cones; a escala reserva o espaço das cotas. Falta: tolerâncias e a fase E. Texto original:
- **Fase C – Cotagem automática:** diâmetros com `Ø`, comprimentos a partir de uma face de
      referência; opção do professor entre **cotas em paralelo** (todas da mesma face) e **em cadeia**;
      ângulos, raios e roscas; cotas distribuídas em "andares" para não se sobreporem. Começar com um
      estilo simples e fixo e refinar.
- [x] **Fase D – Folha de desenho** (2026-12-01): A4 deitada, vista frontal + vista lateral direita
      (à esquerda, 1º diedro), escala normalizada automática (10:1 a 1:20), carimbo com aluno e turma
      digitados na janela, PDF pela impressão do navegador e download do SVG. Texto original:
- **Fase D – Folha de desenho:** vista frontal + vista lateral (círculos) no **1º diedro (ABNT)**,
      carimbo/legenda (aluno, turma, programa, escala, data), exportar **PDF/SVG** e imprimir.
- [ ] **Fase E – Uso didático** (= fase 3 do plano de medição): o professor cadastra o desenho
      esperado; o simulador gera o desenho da peça do aluno e **destaca as cotas diferentes**
      (ex.: "Ø30 esperado, saiu Ø32").

Ordem sugerida: A e B primeiro (resultado visível rápido, pouco risco); C em seguida (a mais
trabalhosa); D e E depois da resposta à pergunta 16.

### Limitações a aceitar

- Com raio de ponta, os cantos internos saem com o raio da ferramenta no desenho, como na peça real.
- Cotas de perfis muito inclinados podem ter erro de ~0,1 mm; usar os valores do programa corrige a
  maior parte.
- A cotagem automática segue um padrão e não vai coincidir sempre com o jeito de cada professor cotar.

### Notas para a implementação

- Funções puras em `shared/` (extrair contorno, ajustar retas/arcos, reconhecer elementos, gerar cotas),
  testadas no Node com os exemplos de `programs/` (as cotas dos desenhos já são conferidas em
  `test/unit/examples.test.js`).
- Desenho em **SVG** no navegador (escala exata, fácil de imprimir e exportar); PDF pela impressão do navegador.
- O contorno do programa vem dos eventos com `pts`; os arcos (G2/G3) precisam guardar centro e raio
  no evento para virar cota `R` exata.

## Possibilidade futura: fresadora

Registrado em 2026-11-11. **Status: ideia para depois que o torno estiver maduro.** Surgiu da pergunta
se o desenho técnico gerado da peça (seção anterior) funcionaria também numa fresadora.

- **Na prática é um segundo simulador.** O modelo atual da peça (um raio por posição Z) só serve para
  sólidos de revolução. Muda o modelo da peça, as ferramentas (fresas), o plano de trabalho (G17),
  os ciclos (bolsão, rasgo, furação em padrão) e a cena 3D.
- **Reaproveitável:** servidor (contas, turmas, entregas), editor, base do interpretador de código G,
  interface, idiomas e estrutura de testes.
- **Modelo da peça:** fresadora 3 eixos (ferramenta vindo de cima) → **mapa de alturas** (grade XY com
  a altura do material em cada ponto). Rebaixos laterais e rasgos em T exigem voxels ou tri-dexel (mais pesados).

| Máquina | Simular a peça | Extrair vistas | Cotar automaticamente |
|---|---|---|---|
| Torno (atual) | Fácil (contorno 2D) | Fácil | Média/alta |
| Fresadora 3 eixos | Média (mapa de alturas) | Média: vista de cima e silhuetas fáceis; linhas ocultas e cortes dão trabalho | Alta: exige reconhecer feições (bolsão, rasgo, furação); melhor partir dos ciclos do programa |
| Fresadora 5 eixos / torno com ferramenta acionada | Alta | Alta | Muito alta |

- **Precisão:** a grade tem resolução limitada (0,1–0,5 mm) e as bordas saem serrilhadas; os valores
  exatos das cotas devem vir do programa (ex.: ciclo de furação → posição, diâmetro e profundidade).

## Estudo de viabilidade: perfis de interface

**Pergunta:** dá para oferecer, por configuração, a interface atual ("Simples") **ou** uma
interface que emula o comando e o painel da máquina da escola ("Máquina")?

**Por que fazer:** os simuladores comerciais emulam a interface porque o objetivo é que o aluno
treine os mesmos passos, teclas e telas que vai encontrar na máquina. Então emulamos a **máquina**:
o comando Sinumerik do torno da escola e o painel de comando da máquina.

**Abordagem proposta:**

1. **Levantamento:** fotos em close da tela, do teclado e do painel da máquina, e o manual do operador
   do 802D sl (torneamento). Mapear as áreas de operação (Posição/Máquina, Parâmetros/Corretores,
   Programa, Gerenciador de programas, Sistema, Alarmes), as softkeys horizontais e verticais de cada
   tela e as teclas do painel (modos, start/stop, reset, overrides, manivelas).
2. **Modelo de navegação como dados:** descrever telas, softkeys e transições em configuração
   (JSON), interpretadas por um motor de UI genérico. Ajustar para outra máquina ou versão de comando
   passa a ser editar configuração, não reescrever código.
3. **Protótipo vertical:** uma única tela completa (Máquina → AUTO, com posição, bloco atual,
   softkeys e painel de comando) ligada ao núcleo existente. Avaliar com professores e alunos.
4. **Decisão:** se o protótipo for útil, expandir tela a tela, seguindo a ordem em que os alunos
   aprendem (programa → simulação → JOG/preset → AUTO).

**Riscos e pontos de atenção:**

- A fidelidade depende de material de referência da máquina real.
- Marcas e direitos: arte e textos próprios; nada copiado do software original.
- Tamanho de tela: o comando real é pensado para uma tela fixa. A emulação precisa caber no notebook do aluno.
- Esforço: o perfil "Máquina" é a parte mais trabalhosa do projeto. Por isso entra como protótipo
  antes de compromisso total.

**Critério de sucesso:** um aluno que treinou no perfil "Máquina" consegue executar na máquina real
a mesma sequência (abrir programa, simular, fazer preset, rodar em AUTO) sem precisar reaprender a navegação.

## Ordem sugerida

Revisada em 2026-11-11, depois dos vídeos dos alunos e da apostila. Critério: primeiro fazer os
programas reais do curso rodarem; depois os ciclos, a correção para o professor e, por último, a operação.

1. ~~**Etapa 1 – programas reais dos alunos**~~ **feita (2026-11-11):** WORKPIECE, aviso de CHF/RND/ANG
   ignorados, torre da apostila + bedame D1/D2, bitolas em polegadas, avisos de avanço e broca fora do centro;
   tela da peça bruta com XA/XI/ZI/ZB/ZA.
2. **Etapa 2 – segunda metade do curso** (próxima): chanfro/arredondamento (`CHF/CHR/RND/RNDM`; **feito
   2026-12-01** entre retas G1, também fora de ciclo) e
   reta por ângulo (`ANG=`; **feito 2026-11-17** para reta com um eixo) → zero peça na face esquerda (`G58`, Z positivo;
   **feito 2026-12-01**) → **CYCLE95** com rótulos
   `"INICIO:FIM"` → **CYCLE97** + hélice visível (pedido "Roscas") → G41/G42 (**feito 2026-12-01**: a Etapa 2 está completa).
3. **Etapa 3 – avaliação:** correção por blocos contra o gabarito (pergunta 20), exercícios da apostila
   como exemplos/testes (pedir autorização), exercícios com enunciado, tabela de cotas.
4. **Etapa 4 – infraestrutura** (antes de turmas reais): HTTPS, `NODE_ENV=production`, backup do banco;
   recuperação de senha.
5. **Etapa 5 – conforto/visual:** editor com cores e erros ao digitar, override em %, calculadora de
   corte, **refrigeração visível** (pedido "Fluidos"), duas janelas/zoom, pastas por atividade.
6. **Etapa 6 – operação** (depende da pergunta 14): tabela de ferramentas e corretores, G54–G59 reais,
   JOG/manivela/MDA/overrides, preset, perfil de interface "Máquina".
7. Depois: desenho técnico da peça (fases A–E), CYCLE93/94/96, CYCLE81–83, subprogramas e `R`,
   Fanuc avançado, fresadora.

## Decisões registradas

| # | Tema | Decisão | Data |
|---|---|---|---|
| 1 | Máquina e comando | **Veker LVK-175** com **SINUMERIK 802D sl**. | 2026-11-11 |
| 2 | Forma de programar | **Só código G.** O professor confirmou que não usa ShopTurn; suporte conversacional fica para o futuro. Nas aulas iniciais: cabeçalho com rotação/avanço, `G0` até perto da peça já na profundidade do passe, `G1` até a coordenada (passes manuais, sem ciclos). | 2026-11-11 |
| 3 | Equipamento | **Torre de 8 posições** (disco horizontal, marca Lio Shing) e **contraponto com ponta rotativa**. Barramento plano. Placa de 3 castanhas com protetor. | 2026-11-11 |
| 3b | Posição da ferramenta | **Torre traseira**: a ferramenta fica **atrás** da linha de centro. Na tela, X positivo para cima (como o simulador já desenha); G2/G3 aparecem como hoje. | 2026-11-11 |
| 4 | Fanuc | **Só o suporte básico** que já existe. Nada de ciclos Fanuc por enquanto. | 2026-11-11 |
| 5 | Distribuição | Roda em um **VPS**, alunos acessam pelo **navegador**. Arquitetura cliente-servidor: processamento pesado (interpretador, simulação, 3D) **no cliente**; o VPS cuida de login, sessão, banco de dados e armazenamento. Mover processamento para o VPS só se for necessário. **Login e trabalhos salvos por aluno.** | 2026-11-11 |
| 16 | Contas | **Cadastro aberto**, sem tipo fixo de conta. Quem cria uma turma é o professor dela; convida alunos por **link/código**. O professor vê só as **entregas** (cópia do programa no momento da entrega). E-mail **opcional** (para recuperar senha no futuro). Administrador do sistema definido por configuração (`ADMIN_USERNAMES`). | 2026-11-11 |
| 17 | Torre | **Configurável.** Não há padrão industrial de posição: quem prepara a máquina define e registra na folha de ferramentas. Os exemplos usam uma montagem padrão (T1 desbaste … T8 rosca interna). **Revisto em 2026-11-17:** o padrão passa a ser o **magazine do SinuTrain** (16 posições, ver "Magazine padrão"); a torre de 8 posições antiga continua como montagem pronta. | 2026-11-11 |
| 22 | Configuração por programa | Pedido (2026-11-17): a peça bruta, o material e a torre ficam **salvos com cada programa** (e na entrega); os exemplos declaram a sua no cabeçalho (`; Bruto:`, `; Material:`, `; Torre:`). Abrir um exemplo sempre volta a torre que o código espera. Peça bruta e torre passam a abrir em janelas (modais), com fonte maior. | 2026-11-17 |
| 21 | Aparência | Pedidos dos professores (2026-11-17): **material do tarugo** escolhido na peça bruta (aço carbono, inox, alumínio, latão, cobre, bronze, ferro fundido, nylon, POM, PTFE), **só estética** (cores da peça e dos cavacos); **posição da torre configurável**: atrás da linha de centro (padrão), em cima ou na frente. As vistas 2D olham sempre de frente para o plano da ferramenta, com X+ para cima. | 2026-11-17 |
| 6 | Material de referência | Recebidos: visão geral, closes do painel de comando, da tela e do teclado, torre, contraponto e adesivo de fórmulas. **Fotos da tela ligada não são possíveis**: a máquina está com defeito. | 2026-11-11 |
| 10 | Ferramentas da torre | Usar as ferramentas mais comuns em cursos técnicos (tabela "Torre padrão" abaixo). | 2026-11-11 |
| 13 | SinuTrain | O professor usa o **SinuTrain v4.95**. Ele diz que usa "a 802D sl", mas não está claro se é a máquina criada no SinuTrain ou a máquina real. Ver suposição. **Confirmado por vídeos (2026-11-11): no SinuTrain a máquina é um 840D sl 4.95 com SINUMERIK Operate.** | 2026-11-11 |
| 12 | Lacunas | **Usar os padrões do SinuTrain** (o que os alunos estão usando enquanto a máquina está parada) para preencher o que não se sabe. Cada suposição fica registrada em "Suposições" e pode ser revista. | 2026-11-11 |
| 7 | Idioma | Interface e comando emulado em **português e inglês**, configurável. | 2026-11-11 |
| 14 | Perfil "Máquina" | Imitar a tela do **802D sl da escola** ("se puder ser o da escola, é melhor"). Referência: telas reais em português no PowerPoint de referenciamento (`docs/referencia/manuais/`, fora do git). | 2026-11-18 |
| 20 | Correção por blocos | **Não é erro:** ordem das palavras no bloco, repetir ou omitir códigos modais (`G1` em toda linha), `X30` × `X30.0`. **É erro:** número de bloco `N` diferente. **Bloco a mais:** depende da lógica do programa, nem sempre é erro (marcar para o professor conferir, não como erro automático). | 2026-11-18 |
| 22 | CYCLE95 | Seguir o **802D sl: 12 parâmetros**. O SinuTrain (840D sl) aceita mais; os que sobram geram aviso e são ignorados. | 2026-11-18 |
| 23 | Bedame D1 | **D1 = canto esquerdo, D2 = canto direito**, na máquina do laboratório **e no SinuTrain**. O professor primeiro disse que no SinuTrain era o direito; depois conferiu no SinuTrain instalado e corrigiu: "o corretor está igual ao nosso torno". O bedame do SinuTrain tem **3 mm**; o professor usava um de **2 mm** (ver pergunta pendente). | 2026-11-18 |
| 26 | CYCLE93 `DIAG` | **Raio**: a altura radial do canal, de cima até o fundo (Ø40 com `DIAG` 4 → fundo Ø32). Primeiro foi decidido por intuição; o professor confirmou no mesmo dia ("DIAG do CYCLE93 é a altura radial"). | 2026-11-18 |

### Impactos das decisões no plano

- **Etapa 0 ganha:** autenticação (aluno/professor), banco de dados, programas e
  configurações salvos por aluno, e internacionalização (PT/EN) desde o início.
- O interpretador de G-code passa a rodar **no navegador** (o módulo já é compartilhado). O endpoint
  `/api/parse` pode continuar existindo só como apoio (ex.: correção automática de exercícios).
- A pasta `programs/` deixa de ser o armazenamento principal: exemplos continuam como arquivos,
  e os trabalhos dos alunos vão para o banco.
- Fanuc: manter o que existe (G0–G3, U/W, T0101, G28, G96/G97, G98/G99) e não investir mais.
- Ciclos e sintaxe seguem o **802D sl** (CYCLE93/95/97 etc., não os ciclos do 828D/840D).
- A cena 3D passa a mostrar **torre de 8 posições** (troca de ferramenta girando o disco) e **contraponto**.
  A tabela de ferramentas tem 8 posições (T1–T8).
- Passes manuais G0/G1 vêm antes dos ciclos na ordem de ensino; o simulador já cobre isso.
- O perfil "Máquina" emula o **802D sl da LVK-175**: tela com 8 softkeys verticais à direita e
  8 horizontais embaixo (mais as teclas `^` e `>`), teclado CNC completo e o painel de comando
  descrito abaixo.

## Referência da máquina

Fotos em `docs/referencia/maquina/` **só na cópia local** (a pasta está no `.gitignore` e não vai para o
repositório público; peça as fotos ao mantenedor do projeto):

| Foto | O que mostra |
|---|---|
| `frente-painel.png` | Vista frontal da LVK-175: tela, teclado, painel de comando, torre de sinalização e painel na porta direita com emergência e duas manivelas. |
| `tela-e-teclado.jpeg` | Tela do 802D sl (desligada): 8 softkeys verticais à direita; embaixo `^`, 8 softkeys e `>`. |
| `teclado-cnc.jpeg` | Teclado CNC legível (detalhes abaixo). |
| `painel-comando-mcp.jpeg` | Painel de comando da máquina legível (detalhes abaixo). |
| `torre-8-posicoes.jpeg` | Torre em disco com ferramentas de tornear externas presas radialmente. |
| `contraponto.jpeg`, `interior-placa-torre-contraponto.jpeg` | Contraponto com ponta rotativa; placa, torre e contraponto juntos. |
| `interior-placa.jpeg`, `interior-placa-carro.png` | Placa de 3 castanhas com protetor e barramento plano. |
| `traseira-hidraulica.png` | Armário elétrico e unidade hidráulica. |
| `adesivo-formulas-corte.jpeg` | Adesivo com fórmulas: rpm = Vc·318/Ø, Vc = rpm·Ø/318, avanço. |

### Teclado CNC (802D sl)

- Topo: `ALARM CANCEL`, `CHANNEL`, `HELP`.
- Letras: O N G P / X Y Z C / I J K R / M S T L / F D H B, com segunda função via `SHIFT`
  (ex.: `;` `:` `E` `U` `V` `W` `Q` `A` `"` `*` `[` `]` `+/-`).
- Números 0–9, `-` `.` `/` `=` `+`, também com segunda função (`& ( $ % ! @ # ) > ?`).
- Edição: `SHIFT` `CTRL` `ALT` espaço, `BACKSPACE` `DEL` `INSERT` `TAB` `INPUT` (amarela).
- Navegação: `NEXT WINDOW`, `PAGE UP`, `PAGE DOWN`, setas, `SELECT`, `END`.
- **Áreas de operação:** `POSITION` (M), `PROGRAM`, `OFFSET PARAM`, `PROGRAM MANAGER`,
  `SYSTEM/ALARM`, `CUSTOM`.

### Painel de comando da máquina (fabricante, não o padrão Siemens)

- `EMERGENCY STOP` (cogumelo) e, embaixo, `RESET`, `STOP` (parada de ciclo) e `START` (cycle start).
- `STATUS`: 3 LEDs verdes (X, ?, Z), provavelmente "eixo referenciado". `ALARM`: 3 LEDs vermelhos.
- Chave de 3 posições (0/1/2), provavelmente proteção de programa.
- `MODE`: `VAR` (incremento variável), `JOG`, `REF.P` (referenciar), `AUTO`, `SBK` (bloco a bloco), `MDA`;
  fuso `CCW` / `STOP` / `CW`; mais duas teclas de fuso na última linha (provável ajuste/jog do fuso).
- `AXIS DIRECTION`: `+X` `-X` `+Z` `-Z`, `RAPID` no centro, `+C` `-C`, e `IN` / `OUT`
  (provável avanço/recuo do mangote do contraponto ou aperto da placa).
- `AUXILIARY FUNCTION`: 12 teclas com ícones (troca de torre, refrigeração, luz, placa, contraponto…),
  pouco legíveis na foto.
- Manivela: seleção de eixo `X` `Z` `C` e incremento `×1` `×10` `×100`.
- Dois seletores giratórios: override do fuso (50–120 %) e override de avanço (0–120 %).

### Observações a confirmar

- O mangote do contraponto parece ser acionado pelo painel (`IN`/`OUT`) e pela unidade hidráulica.
- O eixo C aparece no painel, mas provavelmente não é usado (torno sem ferramenta acionada).

## Magazine padrão (SinuTrain, desde 2026-11-17)

Igual à tela "Seleção de ferramentas" (MAGAZIN1) do SinuTrain, nas mesmas posições. T14–T16 completam
o que os exemplos usam e o SinuTrain não traz. Nomes valem no programa: `T="ROUGHING_T80 A"`.

| T | Nome no SinuTrain | Ferramenta no simulador |
|---|---|---|
| T1 | ROUGHING_T80 A | Desbaste externo 80° |
| T2 | DRILL_32 | Broca Ø32 |
| T3 | FINISHING_T35 A | Acabamento externo 35° |
| T4 | ROUGHING_T80 I | Desbaste interno 80° (furo mínimo Ø16) |
| T5 | PLUNGE_CUTTER_3 A | Bedame 3 mm (D1 canto esquerdo, D2 direito, como no SinuTrain e na máquina) |
| T6 | PLUNGE_CUTTER_3 I | Bedame interno 3 mm |
| T7 | FINISHING_T35 I | Acabamento interno 35° (furo mínimo Ø20) |
| T8 | THREADING_1.5 | Rosca externa 60° |
| T9 | CUTTER_8 | Fresa Ø8, usada só no centro como broca de fundo plano (sem eixo C) |
| T10 | DRILL_5 | Broca Ø5 |
| T11 | BUTTON_TOOL_8 | Pastilha redonda Ø8 |
| T12 | FINISHING_T35_R | Acabamento 35° invertido (corta no sentido +Z) — **suposição** |
| T13 | PLUNGE_CUTTER_3P | Bedame de corte 3 mm com lâmina longa — **suposição** |
| T14 | — | Broca de centro |
| T15 | — | Broca Ø16 |
| T16 | — | Rosca interna 60° |

Raios de ponta e comprimentos (Compr. X/Z) do SinuTrain não são usados: a ponta programada é a
referência e não há compensação de raio. O significado de "_R" e "3P" não está claro nas telas
recebidas; confirmar com o professor.

## Torre de 8 posições (padrão até 2026-11-16, hoje montagem pronta)

Ferramentas mais comuns em cursos técnicos de torneamento CNC (decisão 10):

| T | Ferramenta | Uso nas aulas |
|---|---|---|
| T1 | Desbaste externo 80° (pastilha CNMG, suporte 95°) | Faceamento e desbaste |
| T2 | Acabamento externo 35° (VNMG, suporte 93°) | Perfil final, raios e chanfros |
| T3 | Bedame 3 mm | Canais e corte (sangramento) |
| T4 | Rosca externa 60° (métrica) | Roscas externas (G33 / CYCLE97) |
| T5 | Broca de centro | Furo de centro (para contraponto ou antes da broca) |
| T6 | Broca helicoidal Ø10 | Furação |
| T7 | Barra de mandrilar (desbaste/acabamento interno) | Furos e perfis internos |
| T8 | Rosca interna 60° | Roscas internas |

T1–T3 já existem no simulador. T4–T8 dependem da usinagem interna e da rosca com hélice (Etapa 1).

## Suposições (padrões do SinuTrain até haver confirmação)

| Tema | Suposição adotada | Confirmar com |
|---|---|---|
| Interface que os alunos veem hoje | **Confirmado** (vídeos de alunos, 2026-11-11): a máquina criada no SinuTrain é **"TORNO CNC – 840D sl 4.95 SP3 HF2"**, com a interface **SINUMERIK Operate**, não a do 802D sl. O código G básico é o mesmo. | — |
| CYCLE95 | **Confirmado no manual do 802D sl (2026-11-17):** VARI 1–12, rótulos `INICIO:FIM` ou subprograma, ponto inicial = contorno + sobremetal + `_VRT`, passes iguais ≤ MID, degrau tirado seguindo o contorno, afastamento `_VRT` (1 mm), acabamento entrando no início do contorno com G0, contorno com ≥ 3 blocos. **Confirmado pelo professor (2026-11-17):** `MID` (penetração em X) e `FALX` em **diâmetro** (o manual do 840D diz que depende de um dado de máquina, `_ZSD[0]`); por isso `FALX` 0,8–1,0 da apostila = 0,4–0,5 mm por lado. **Ainda suposição:** profundidade única para o contorno todo (o manual recalcula para cada rebaixo, o que muda só o caminho); `DT`/`DAM` não mudam a peça. | professor (respondido: diâmetro) |
| CYCLE93 | **Confirmado no manual do 840D (2026-11-17):** VARI 1 longitudinal externo com início à esquerda, 5 externo à direita, 3/7 interno, pares = face; 1–8 chanfro como CHF, 11–18 como CHR; recuo `_VRT` (1 mm) para quebrar o cavaco. **Confirmado pela figura 10-37 do manual do 802D sl em português (enviada pelo professor, 2026-11-18):** `WIDG` = largura no **fundo**, entre os cantos vivos (sem os raios `RCI`); `SPL`/`SPD` = canto de cima do lado do ponto inicial (onde fica `RCO1`); `DIAG` medido do ponto inicial até o fundo; `ANG1`/`ANG2` a partir da vertical. **Confirmado pelo professor (2026-11-18):** com `STA1` ≠ 0 o fundo fica **reto** (paralelo a Z); só a superfície de entrada inclina. **Confirmado pelo professor (2026-11-18):** `DIAG` é a altura **radial** (decisão 26); | professor |
| CYCLE97 | **Confirmado no manual do 802D sl (2026-11-17):** VARI 1/2 penetração constante (externa/interna), 3/4 seção constante; `TDEP` em raio (exemplo M42×2 com 1,23); na rosca **interna**, DM1/DM2 = Ø do furo; início 1 mm acima do Ø; FAL num passe só, depois os passes em vazio; IANG + por um flanco, − alternado; NSP/NUMT. Sentido da rosca pelo sentido do fuso. **Confirmado pelo professor (2026-11-18):** penetração constante = cada passe tira a mesma profundidade; seção constante = a área cortada é a mesma em cada passe e a profundidade diminui passe a passe (o simulador usa `TDEP·k/NRC` e `TDEP·√(k/NRC)`). **Ainda suposição:** saída `ROP` inclinada até a crista; rosca à direita com M4 avançando para a placa (M3 = à esquerda). Obs.: o exemplo do manual usa MPIT=42 dizendo "M42x2", mas MPIT é a rosca grossa (M42 = passo 4,5); o simulador segue a tabela. | professor |
| Preset e zero da peça | Ferramentas já vêm medidas (corretores preenchidos), como no SinuTrain; o professor disse que não é preciso simular o preset (2026-11-18). **Como é na máquina** (PowerPoint do professor): zero máquina (JOG → REF POINT → CYCLE START); para cada ferramenta, "Medição ferram." → manual: torneia um Ø, mede e digita (Distância a = 0) → "Definir compr. 1"; faceia, mede o comprimento da peça até a placa e digita em Z0 → "Definir compr. 2". Zero da peça: em "Deslocam. origem", G54 com Z = comprimento medido e X = 0. | — |
| Rotação | **Confirmado** (vídeo de aluno, 2026-11-11): `G96` no cabeçalho e `S200 M4` (Vc = 200 m/min, sentido M4), sem `LIMS`. Os exemplos também mostram `G97` pela fórmula do adesivo; os dois funcionam. | — |
| Manivela | Uma manivela eletrônica, selecionada pelo painel (X/Z, ×1/×10/×100). **Confirmado (2026-11-18):** as duas manivelas da porta servem para aproximar a ferramenta nos dois eixos com movimentos finos durante o preset; como o preset não será simulado, ficam fora. | — |
| Contraponto | **Confirmado (2026-11-18): avança na mão.** Mostrado na cena, posicionado pela configuração da peça. | — |
| Modos ao ligar | `G18 G90 DIAMON G95 G97` (plano de torneamento, absoluto, X em diâmetro, avanço por rotação). | Comparar com o SinuTrain |

## Perguntas pendentes

Nenhuma bloqueia o trabalho atual; as suposições acima cobrem as lacunas.

| # | Pergunta | Por que importa |
|---|---|---|
| 6 | Fotos da tela ligada e do painel da porta. **Em parte resolvida (2026-11-18):** o PowerPoint de referenciamento tem telas reais do 802D sl e foto do painel. Reformular para o professor (ele não entendeu): "quando a máquina voltar, fotos das outras telas (programa, simulação, alarmes)" | Fidelidade do perfil "Máquina" |
| 16 | ~~Conferência de medidas~~ **Respondida (2026-11-18):** conferem comprimentos e **diâmetros**; pode mostrar a peça em **desenho técnico (vistas)**. Falta só: quais instrumentos (paquímetro 0,02 ou 0,05 mm, micrômetro 0,01 mm)? | Define as resoluções do [plano de medição](#plano-de-medição-e-conferência-da-peça) |
| 24 | **"Apostila":** o professor perguntou "que apostila? o manual?". Esclarecer que é o material de aula com os exercícios (CYCLE95, CYCLE97…) e de quem é a autoria, para pedir autorização de usar os exercícios | Exercícios como exemplos/testes |
| 25 | **Bedame de 2 mm:** o professor usava um bedame de 2 mm (o do SinuTrain tem 3 mm). É o da máquina da escola? Os exercícios da apostila (ex.: corte em `Z-133` para peça de 130) foram feitos para 3 mm ou 2 mm? | Largura do bedame nas torres da apostila e de 8 posições; cotas Z de canais e cortes |
| 27 | ~~Raio de ponta~~ **Respondida (2026-12-01):** os alunos usam **G41/G42 às vezes e às vezes o CYCLE95**; o raio **geralmente é 0,4**, às vezes 0,8. Mantido: 0,4 nos acabamentos e na barra, 0,8 nos desbastes (como o ROUGHING_T80 do SinuTrain); escolher o raio por ferramenta fica para a tabela de ferramentas editável (Etapa 6). Falta: avisar o pininho ao facear até `X0`? | Cones e raios dos programas manuais; aviso do pininho |
