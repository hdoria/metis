#!/usr/bin/env bash
# scripts/check.sh: parte rápida do DoD do Métis, abaixo de uns 2 minutos.
# Modelo em PopcodeMobile/coding-standards, ai/react-web/check.sh. Roda tudo, lista o que falhou e sai 1 se algo falhou.
# O hook de Stop do Claude Code (.claude/hooks/on-stop.sh) roda este script antes de o agente parar.
# Só no CI (mais lento que o hook): pnpm build; vitest run e pnpm test:server (passam de 2 minutos; pnpm test roda tudo).
# Por área, fora do hook e do CI: cargo test em src-tauri e pnpm mobile:lint, mobile:typecheck, mobile:test.

cd "$(dirname "$0")/.." || exit 1
failed=""
run() {
  name=$1
  shift
  echo "==> $name: $*"
  "$@" || failed="$failed $name"
}

[ -d node_modules ] || run dependencias pnpm install --frozen-lockfile
run lint pnpm run lint
run traducoes pnpm run l10n:validate
run tipos pnpm exec tsc -b
run testes-scripts node --test scripts/appimage-launcher-tools.test.mjs scripts/web-local.test.mjs scripts/macos-release.test.mjs scripts/macos-release-keychain.test.mjs
run testes-web-config pnpm run test:web-config
run testes-dev-mock pnpm run test:dev-mock
run testes-mcp pnpm run test:mcp-vault-policy
run testes-mcp-auth pnpm run test:mcp-bridge-auth
# Testes de aceite: a suíte do Vitest fica no CI, então a pasta roda aqui, com o nome.
[ -d tests/acceptance ] && run aceite pnpm exec vitest run tests/acceptance

if [ -n "$failed" ]; then
  echo
  echo "check.sh falhou em:$failed"
  exit 1
fi
echo
echo "check.sh: tudo passou"
