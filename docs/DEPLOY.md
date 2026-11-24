# Deploy no VPS

O simulador roda num VPS atrás de um **proxy reverso com HTTPS** (Caddy), num subdomínio próprio. O app
escuta só num endereço interno que o proxy alcança e a internet não (variável `BIND`, abaixo).

## Como publicar

```bash
scripts/deploy.sh
```

Publica a **última versão commitada** (`git HEAD`), via `git archive`. Mudanças não commitadas na
pasta local não vão para o VPS. Assim dá para publicar enquanto alguém edita o código. Para usar
outro host ou porta: `HOST=outro PORT=8080 scripts/deploy.sh`.

O servidor real fica num arquivo local **`.deploy.env`** na raiz do projeto, que não vai para o git:

```sh
HOST=meu-vps      # alias do ~/.ssh/config (lá ficam IP, porta SSH e usuário)
PORT=9000
BIND=172.18.0.1   # opcional: endereço em que o app escuta; vazio = todas as interfaces
```

## Proxy reverso (HTTPS)

- O proxy encaminha `https://<subdomínio>` para `BIND:PORT`, por exemplo, no Caddy:
  `<subdomínio> { reverse_proxy 172.18.0.1:9000 }`. `172.18.0.1` é o gateway da rede Docker em que o
  Caddy roda: ele alcança esse endereço e a internet não.
- O app confia em `X-Forwarded-For`/`X-Forwarded-Proto` vindos de loopback e das redes do Docker
  (`TRUST_PROXY`, padrão `loopback, 172.16.0.0/12`). Assim, limites de login/cadastro por IP veem o
  cliente real, e o cookie de sessão sai com `Secure` quando o acesso é por HTTPS.
- Ordem para migrar sem ficar fora do ar: com o app ainda escutando em todas as interfaces, configure o
  proxy e confira o domínio. Só depois ponha `BIND` no `.deploy.env` e rode o deploy de novo, o que fecha
  o acesso direto pela porta.

## Onde fica no VPS

| Item | Valor |
|---|---|
| Acesso SSH | alias `meu-vps` no `~/.ssh/config` (IP, porta e usuário ficam só na configuração local, fora do repositório) |
| Pasta | `~/torno-cnc` |
| Processo | sessão tmux `torno-cnc`, executando `~/torno-cnc/iniciar.sh` (`PORT` e `HOST=$BIND`; reinicia o Node se ele cair) |
| Reboot | linha `@reboot … # torno-reboot` no crontab, que o deploy acrescenta uma vez |
| Log | `~/torno-cnc/server.log` |
| Banco | `~/torno-cnc/data/cnc.db`. O deploy o move para a versão nova, então contas e programas são mantidos |
| Versão anterior | `~/torno-cnc.antigo` (só a última; para voltar, troque as pastas e reinicie o tmux) |

## Comandos úteis

```bash
ssh meu-vps 'tail -f ~/torno-cnc/server.log'                         # ver log
ssh meu-vps 'tmux kill-session -t torno-cnc'                          # parar
ssh meu-vps 'tmux new-session -d -s torno-cnc ~/torno-cnc/iniciar.sh' # iniciar
```

## Limitações atuais

- Sem backup automático do banco.
