#!/bin/sh
# Publica no VPS a última versão COMMITADA (git HEAD) do simulador.
# Mudanças não commitadas na pasta local NÃO vão para o VPS.
# O banco (data/) e o log do VPS são preservados. Detalhes em docs/DEPLOY.md.
#
# Uso: scripts/deploy.sh            (lê HOST e PORT de .deploy.env, se existir)
#      HOST=outro PORT=8080 scripts/deploy.sh
#
# .deploy.env fica fora do git (ver .gitignore). Exemplo:
#   HOST=meu-vps   # alias do ~/.ssh/config
#   PORT=9000
#   BIND=172.18.0.1   # opcional: endereço em que o app escuta (vazio = todas as interfaces).
#                     # Atrás de um proxy reverso, use um endereço que só o proxy alcança.
set -eu

cd "$(dirname "$0")/.."
# HOST/PORT passados na linha de comando têm prioridade sobre o .deploy.env
CLI_HOST="${HOST:-}"; CLI_PORT="${PORT:-}"
if [ -f .deploy.env ]; then . ./.deploy.env; fi
HOST="${CLI_HOST:-${HOST:-meu-vps}}"   # alias do ~/.ssh/config
PORT="${CLI_PORT:-${PORT:-9000}}"
BIND="${BIND:-}"
DIR=torno-cnc                  # pasta em ~ no VPS
SESSION=torno-cnc              # sessão tmux

if [ -n "$(git status --porcelain)" ]; then
  echo "Aviso: há mudanças não commitadas; elas NÃO serão publicadas."
fi
echo "Publicando $(git log --oneline -1) em $HOST:~/$DIR (${BIND:-*}:$PORT)"

ssh "$HOST" "rm -rf ~/$DIR.novo && mkdir ~/$DIR.novo"
git archive --format=tar HEAD | ssh "$HOST" "set -e
cd ~/$DIR.novo
tar -x
npm ci --omit=dev 2>&1 | tail -1
cat > iniciar.sh <<'EOF'
#!/bin/sh
# Reinicia o Node se ele cair (ou se, logo após um reboot, o endereço BIND ainda não existir)
cd \"\$(dirname \"\$0\")\"
export PORT=$PORT HOST=$BIND
while true; do
  node server.js 2>&1 | tee -a server.log
  echo \"server.js saiu; tentando de novo em 5s...\" | tee -a server.log
  sleep 5
done
EOF
chmod +x iniciar.sh
[ -f ~/$DIR/server.log ] && cp ~/$DIR/server.log . || true
tmux kill-session -t $SESSION 2>/dev/null || true
sleep 1
[ -d ~/$DIR/data ] && mv ~/$DIR/data . || true
rm -rf ~/$DIR.antigo
[ -d ~/$DIR ] && mv ~/$DIR ~/$DIR.antigo || true
mv ~/$DIR.novo ~/$DIR
tmux new-session -d -s $SESSION ~/$DIR/iniciar.sh
# Sobe sozinho após reboot do VPS (acrescenta a linha uma vez; não mexe nas outras)
line=\"@reboot tmux new-session -d -s $SESSION \\\$HOME/$DIR/iniciar.sh # torno-reboot\"
crontab -l 2>/dev/null | grep -q '# torno-reboot' || (crontab -l 2>/dev/null; echo \"\$line\") | crontab -
sleep 2
code=\$(curl -s -o /dev/null -w '%{http_code}' http://${BIND:-localhost}:$PORT/)
echo \"Resposta local no VPS: \$code\"
[ \"\$code\" = 200 ]"

echo "Pronto. Versão anterior guardada em ~/$DIR.antigo no VPS."
